import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";

// Helper: check if caller has active membership
async function requireCircleMember(ctx: any, circleId: Id<"circles">, userId: Id<"users">) {
  const circle = await ctx.db.get(circleId);
  if (circle && circle.creatorId === userId) {
    return { role: "CREATOR", isActive: true, isBanned: false };
  }

  const membership = await ctx.db
    .query("circleMembers")
    .withIndex("by_circle_user", (q: any) =>
      q.eq("circleId", circleId).eq("userId", userId)
    )
    .first();

  if (!membership || !membership.isActive || membership.isBanned) {
    throw new Error("Must be an active member of this circle");
  }
  return membership;
}

// ── Query resources for a circle ──────────────────────────────────────────────
export const getCircleResources = query({
  args: {
    circleId: v.id("circles"),
    resourceType: v.optional(v.union(v.literal("link"), v.literal("file"), v.literal("document"))),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    // Verify circle existence
    const circle = await ctx.db.get(args.circleId);
    if (!circle) throw new Error("Circle not found");

    // Verify private circle membership access
    if (circle.type === "PRIVATE") {
      if (!userId) return [];
      if (circle.creatorId !== userId) {
        const membership = await ctx.db
          .query("circleMembers")
          .withIndex("by_circle_user", (q) =>
            q.eq("circleId", args.circleId).eq("userId", userId)
          )
          .first();
        if (!membership || !membership.isActive || membership.isBanned) return [];
      }
    }

    const resources = await ctx.db
      .query("circleResources")
      .withIndex("by_circle_active", (q) =>
        q.eq("circleId", args.circleId).eq("isActive", true)
      )
      .collect();

    // Enrich with download URLs and uploader info
    const enriched = await Promise.all(
      resources.map(async (res) => {
        const uploaderProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", res.uploaderId))
          .first();

        const fileUrl = res.storageId ? await ctx.storage.getUrl(res.storageId as any) : res.url;

        return {
          ...res,
          downloadUrl: fileUrl,
          uploader: {
            id: res.uploaderId,
            name: uploaderProfile?.name || uploaderProfile?.username || "Member",
          },
        };
      })
    );

    // Filter by type if requested
    let result = enriched;
    if (args.resourceType) {
      result = result.filter((r) => r.resourceType === args.resourceType);
    }

    // Sort newest first
    return result.sort((a, b) => b.createdAt - a.createdAt);
  },
});

// ── Add a new resource ────────────────────────────────────────────────────────
export const addCircleResource = mutation({
  args: {
    circleId: v.id("circles"),
    title: v.string(),
    description: v.optional(v.string()),
    resourceType: v.union(v.literal("link"), v.literal("file"), v.literal("document")),
    url: v.optional(v.string()),
    storageId: v.optional(v.string()),
    fileName: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    mimeType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const membership = await requireCircleMember(ctx, args.circleId, userId);
    const circle = await ctx.db.get(args.circleId);
    if (!circle) throw new Error("Circle not found");

    // Check posting permission
    if (
      circle.postingPermission === "ADMINS_ONLY" &&
      membership.role !== "CREATOR" &&
      membership.role !== "ADMIN"
    ) {
      throw new Error("Only admins can add resources to this circle");
    }

    if (!args.title.trim()) throw new Error("Resource title is required");
    if (args.resourceType === "link" && !args.url?.trim()) {
      throw new Error("URL is required for link resources");
    }
    if ((args.resourceType === "file" || args.resourceType === "document") && !args.storageId) {
      throw new Error("Storage ID is required for uploaded file resources");
    }

    const now = Date.now();
    const resourceId = await ctx.db.insert("circleResources", {
      circleId: args.circleId,
      uploaderId: userId,
      title: args.title.trim(),
      description: args.description?.trim(),
      resourceType: args.resourceType,
      url: args.url?.trim(),
      storageId: args.storageId,
      fileName: args.fileName?.trim(),
      fileSize: args.fileSize,
      mimeType: args.mimeType,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    return resourceId;
  },
});

// ── Soft-delete a resource ───────────────────────────────────────────────────
export const removeCircleResource = mutation({
  args: {
    resourceId: v.id("circleResources"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const resource = await ctx.db.get(args.resourceId);
    if (!resource) throw new Error("Resource not found");

    const circle = await ctx.db.get(resource.circleId);
    const isCircleCreator = circle && circle.creatorId === userId;

    const membership = await ctx.db
      .query("circleMembers")
      .withIndex("by_circle_user", (q) =>
        q.eq("circleId", resource.circleId).eq("userId", userId)
      )
      .first();

    const isUploader = resource.uploaderId === userId;
    const isAdmin = isCircleCreator || (membership && (membership.role === "CREATOR" || membership.role === "ADMIN"));

    if (!isUploader && !isAdmin) {
      throw new Error("Not authorized to delete this resource");
    }

    await ctx.db.patch(args.resourceId, {
      isActive: false,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});
