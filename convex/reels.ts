import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";
import { hasPermission, notifyContentCreator } from "./moderationHelpers";
import { checkUserFeatureAccess } from "./tierPlans";

// Create a new reel
export const createReel = mutation({
  args: {
    video: v.string(), // storage id
    poster: v.optional(v.string()), // storage id
    durationS: v.optional(v.number()),
    caption: v.optional(v.string()),
    tags: v.array(v.string()),
    isSensitive: v.boolean(),
    isPublic: v.boolean(), // New field for content visibility
    isGated: v.boolean(),
    priceToken: v.optional(v.string()),
    priceAmount: v.optional(v.number()),
    // Circle content fields
    circleId: v.optional(v.id("circles")),
    isCircleOnly: v.optional(v.boolean()),
    // Category fields
    categoryIds: v.optional(v.array(v.id("categories"))),
    categories: v.optional(v.array(v.string())),
    category: v.optional(v.string()),
    // Geo-tagging fields
    geoCity: v.optional(v.string()),
    geoRegion: v.optional(v.string()),
    geoCountry: v.optional(v.string()),
    geoLabel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    // Tier-based feature gating
    const pulseAccess = await checkUserFeatureAccess(ctx, userId, "create_pulses");
    if (!pulseAccess.allowed) {
      throw new Error(
        `Your current plan (${pulseAccess.tierName}) does not include creating pulses. Please upgrade your tier plan.`
      );
    }
    if (args.isGated) {
      const gatedAccess = await checkUserFeatureAccess(ctx, userId, "gated_content");
      if (!gatedAccess.allowed) {
        throw new Error(
          `Your current plan (${gatedAccess.tierName}) does not include monetized gated content. Please upgrade your tier plan.`
        );
      }
    }

    // Validate circle content permissions
    let resolvedCircleId = args.circleId;
    let resolvedIsCircleOnly = args.isCircleOnly ?? false;
    if (args.circleId) {
      const circle = await ctx.db.get(args.circleId);
      if (!circle) throw new Error("Circle not found");

      let circleToCheck = args.circleId;
      if (circle.subCircleType === "ANNOUNCEMENT" && circle.parentCircleId) {
        circleToCheck = circle.parentCircleId;
      }

      const membership = await ctx.db
        .query("circleMembers")
        .withIndex("by_circle_user", (q) =>
          q.eq("circleId", circleToCheck).eq("userId", userId)
        )
        .first();

      if (
        !membership ||
        !membership.isActive ||
        (membership.role !== "CREATOR" && membership.role !== "ADMIN")
      ) {
        throw new Error("Only circle CREATOR or ADMIN can create circle content");
      }

      if (circle.subCircleType === "ANNOUNCEMENT") {
        resolvedIsCircleOnly = false;
      }
    }

    // Duplicate submission guard: prevent identical pulse submissions within 30 seconds
    const recentReel = await ctx.db
      .query("reels")
      .withIndex("by_author", (q) => q.eq("authorId", userId))
      .order("desc")
      .first();

    if (
      recentReel &&
      recentReel.video === args.video &&
      Date.now() - recentReel.createdAt < 30_000
    ) {
      console.log("Duplicate reel creation prevented for user:", userId);
      return {
        reelId: recentReel._id,
        requiresApproval: recentReel.approvalStatus === "PENDING",
      };
    }

    // Check if reels require approval
    const settings = await ctx.db.query("moderationSettings").first();
    let requiresApproval = settings?.reelsRequireApproval ?? true;
    if (resolvedCircleId && settings?.circleContentRequiresApproval) {
      requiresApproval = true;
    }

    const now = Date.now();

    const reelId = await ctx.db.insert("reels", {
      authorId: userId,
      video: args.video,
      poster: args.poster,
      durationS: args.durationS,
      caption: args.caption,
      tags: args.tags,
      categoryIds: args.categoryIds,
      categories: args.categories,
      category: args.category ?? (args.categories && args.categories.length > 0 ? args.categories[0] : undefined),
      isSensitive: args.isSensitive,
      isPublic: args.isPublic,
      isGated: args.isGated,
      priceToken: args.priceToken,
      priceAmount: args.priceAmount,
      views: 0,
      // Circle content fields
      circleId: resolvedCircleId,
      isCircleOnly: resolvedIsCircleOnly || undefined,
      // Geo-tagging fields
      geoCity: args.geoCity,
      geoRegion: args.geoRegion,
      geoCountry: args.geoCountry,
      geoLabel: args.geoLabel,
      // Moderation fields
      approvalStatus: requiresApproval ? "PENDING" : "NOT_REQUIRED",
      approvalRequestedAt: requiresApproval ? now : undefined,
      createdAt: now,
    });

    // If approval is required, create approval record
    if (requiresApproval) {
      await ctx.db.insert("contentApprovals", {
        contentType: "reels",
        contentId: reelId,
        status: "PENDING",
        submittedBy: userId,
        createdAt: now,
      });

      const pulseTitle = args.caption ? (args.caption.length > 30 ? args.caption.slice(0, 30) + '...' : args.caption) : 'New Pulse';

      // Notify content creator that pulse was submitted and is under review
      await notifyContentCreator(ctx, {
        userId,
        type: "CONTENT_SUBMITTED_FOR_REVIEW",
        title: "Pulse Submitted for Review",
        message: `Your pulse "${pulseTitle}" has been submitted and is currently under review by our moderation team.`,
        contentType: "reel",
        contentId: reelId as string,
      });

      // Notify active moderators about content waiting for review
      try {
        const adminAssignments = await ctx.db
          .query("moderationAssignments")
          .withIndex("by_user_active")
          .filter((q) => q.eq(q.field("isActive"), true))
          .collect();

        for (const assignment of adminAssignments) {
          if (assignment.userId !== userId) {
            await notifyContentCreator(ctx, {
              userId: assignment.userId,
              type: "PENDING_APPROVAL_NOTIFICATION",
              title: "New Pulse Awaiting Approval",
              message: `A new pulse was submitted for moderation review.`,
              contentType: "reel",
              contentId: reelId as string,
              actorUserId: userId,
            });
          }
        }
      } catch (e) {
        console.error("Failed to notify moderators:", e);
      }
    } else {
      // Notify content creator that pulse is live
      await notifyContentCreator(ctx, {
        userId,
        type: "CONTENT_PUBLISHED",
        title: "Pulse Published",
        message: `Your pulse has been published and is now live!`,
        contentType: "reel",
        contentId: reelId as string,
      });
      // Only notify followers if reel is published immediately
      const followers = await ctx.db
        .query("follows")
        .withIndex("by_following", (q) => q.eq("followingId", userId))
        .collect();

      // Create notifications for all followers
      for (const follow of followers) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'NEW_CONTENT',
          recipientUserId: follow.followerId,
          actorUserId: userId,
          relatedContentType: 'reel',
          relatedContentId: reelId,
        });
      }
    }

    // Auto-post announcement to the circle's Announcements sub-circle
    if (resolvedCircleId && !requiresApproval) {
      try {
        const circle = await ctx.db.get(resolvedCircleId);
        if (circle) {
          let announcementsCircleId: typeof resolvedCircleId | null = null;

          if (circle.subCircleType === "ANNOUNCEMENT") {
            announcementsCircleId = resolvedCircleId;
          } else if (circle.parentCircleId) {
            const parentAnnouncements = await ctx.db
              .query("circles")
              .withIndex("by_parent", (q) => q.eq("parentCircleId", circle.parentCircleId!))
              .filter((q) => q.eq(q.field("subCircleType"), "ANNOUNCEMENT"))
              .first();
            if (parentAnnouncements) announcementsCircleId = parentAnnouncements._id;
          } else {
            const ownAnnouncements = await ctx.db
              .query("circles")
              .withIndex("by_parent", (q) => q.eq("parentCircleId", resolvedCircleId!))
              .filter((q) => q.eq(q.field("subCircleType"), "ANNOUNCEMENT"))
              .first();
            if (ownAnnouncements) announcementsCircleId = ownAnnouncements._id;
          }

          if (announcementsCircleId) {
            await ctx.db.insert("circleMessages", {
              circleId: announcementsCircleId,
              senderId: userId,
              messageType: "content_link",
              content: JSON.stringify({
                contentType: "reel",
                contentId: reelId,
                title: args.caption || "New Pulse",
                coverImage: args.poster,
              }),
              isEdited: false,
              isPinned: false,
              createdAt: now,
            });

            // Notify all circle members about the new content
            const parentCircleId = circle.parentCircleId ?? resolvedCircleId!;
            const circleMembers = await ctx.db
              .query("circleMembers")
              .withIndex("by_circle", (q) => q.eq("circleId", parentCircleId))
              .filter((q) => q.eq(q.field("isActive"), true))
              .collect();

            for (const member of circleMembers) {
              if (member.userId !== userId) {
                try {
                  await ctx.scheduler.runAfter(0, internal.notifications.processNotificationEvent, {
                    type: "NEW_CONTENT",
                    recipientUserId: member.userId,
                    actorUserId: userId,
                    relatedContentType: "reel",
                    relatedContentId: reelId as string,
                    metadata: { circleName: circle.parentCircleId ? undefined : circle.name },
                  });
                } catch (_) {}
              }
            }
          }
        }
      } catch (e) {
        console.error("Failed to auto-post announcement:", e);
      }
    }

    return { reelId, requiresApproval };
  },
});

// Get reel by ID
export const getReel = query({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const reel = await ctx.db.get(args.reelId);
    if (!reel) return null;

    // Get author info
    const author = await ctx.db.get(reel.authorId);
    const profile = await ctx.db
      .query("profiles")
      .filter((q) => q.eq(q.field("userId"), reel.authorId))
      .first();

    return {
      ...reel,
      author: {
        id: author?._id,
        name: author?.name || profile?.name,
        username: profile?.username,
        avatar: profile?.avatar,
      },
    };
  },
});

// Get reel by ID (alias for consistency)
export const getReelById = query({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const reel = await ctx.db.get(args.reelId);
    if (!reel) return null;

    // Get author info
    const author = await ctx.db.get(reel.authorId);
    const profile = await ctx.db
      .query("profiles")
      .filter((q) => q.eq(q.field("userId"), reel.authorId))
      .first();

    return {
      ...reel,
      author: {
        id: author?._id,
        name: author?.name || profile?.name,
        username: profile?.username,
        avatar: profile?.avatar,
      },
    };
  },
});

// List reels for feed (only public reels)
export const listReels = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit || 20;

    const reels = await ctx.db
      .query("reels")
      .withIndex("by_created", (q) => q)
      .order("desc")
      .filter((q) => q.and(
        q.or(
          q.eq(q.field("isPublic"), true),
          q.eq(q.field("isPublic"), undefined)
        ),
        // STRICT: Only show APPROVED or NOT_REQUIRED content
        q.or(
          q.eq(q.field("approvalStatus"), "APPROVED"),
          q.eq(q.field("approvalStatus"), "NOT_REQUIRED")
        ),
        // Exclude circle-only content (private to their circle)
        q.or(
          q.eq(q.field("isCircleOnly"), undefined),
          q.eq(q.field("isCircleOnly"), false)
        )
      ))
      .take(limit);

    // Get author info for each reel
    const reelsWithAuthors = await Promise.all(
      reels.map(async (reel) => {
        const author = await ctx.db.get(reel.authorId);
        const profile = await ctx.db
          .query("profiles")
          .filter((q) => q.eq(q.field("userId"), reel.authorId))
          .first();

        const videoUrl = reel.video
          ? (reel.video.startsWith("http")
              ? reel.video
              : await ctx.storage.getUrl(reel.video).catch(() => null))
          : null;
        const posterUrl = reel.poster
          ? (reel.poster.startsWith("http")
              ? reel.poster
              : await ctx.storage.getUrl(reel.poster).catch(() => null))
          : null;
        const avatarUrl = profile?.avatar
          ? (profile.avatar.startsWith("http")
              ? profile.avatar
              : await ctx.storage.getUrl(profile.avatar).catch(() => null))
          : null;

        return {
          ...reel,
          videoUrl,
          posterUrl,
          author: {
            id: author?._id,
            name: author?.name || profile?.name,
            username: profile?.username,
            avatar: avatarUrl,
          },
        };
      })
    );

    return reelsWithAuthors;
  },
});

// Get reels by author
export const getReelsByAuthor = query({
  args: { authorId: v.id("users") },
  handler: async (ctx, args) => {
    const reels = await ctx.db
      .query("reels")
      .withIndex("by_author", (q) => q.eq("authorId", args.authorId))
      .order("desc")
      .collect();

    return reels;
  },
});

// Set gating for a reel
export const setGating = mutation({
  args: {
    reelId: v.id("reels"),
    isGated: v.boolean(),
    priceToken: v.optional(v.string()),
    priceAmount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const reel = await ctx.db.get(args.reelId);
    if (!reel) throw new Error("Reel not found");
    if (reel.authorId !== userId) throw new Error("Not authorized");

    await ctx.db.patch(args.reelId, {
      isGated: args.isGated,
      priceToken: args.priceToken,
      priceAmount: args.priceAmount,
    });

    return args.reelId;
  },
});

// Search reels
export const searchReels = query({
  args: { query: v.string() },
  handler: async (ctx, args) => {
    const reels = await ctx.db
      .query("reels")
      .filter((q) =>
        q.eq(q.field("caption"), args.query)
      )
      .take(20);

    // Get author info for each reel
    const reelsWithAuthors = await Promise.all(
      reels.map(async (reel) => {
        const author = await ctx.db.get(reel.authorId);
        const profile = await ctx.db
          .query("profiles")
          .filter((q) => q.eq(q.field("userId"), reel.authorId))
          .first();

        return {
          ...reel,
          author: {
            id: author?._id,
            name: author?.name || profile?.name,
            username: profile?.username,
            avatar: profile?.avatar,
          },
        };
      })
    );

    return reelsWithAuthors;
  },
});

// Delete reel (permanently remove from database)
export const deleteReel = mutation({
  args: {
    reelId: v.id("reels")
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const reel = await ctx.db.get(args.reelId);
    if (!reel) {
      throw new Error("Reel not found");
    }

    // Only the reel author OR a user with delete_content permission can delete
    const canDelete =
      reel.authorId === userId ||
      (await hasPermission(ctx, userId, "delete_content"));
    if (!canDelete) {
      throw new Error("Not authorized to delete this reel");
    }

    // Get all related data that needs to be cleaned up
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_reel", (q) => q.eq("reelId", args.reelId))
      .collect();

    const likes = await ctx.db
      .query("likes")
      .filter((q) => q.eq(q.field("reelId"), args.reelId))
      .collect();

    const bookmarks = await ctx.db
      .query("bookmarks")
      .filter((q) => q.eq(q.field("reelId"), args.reelId))
      .collect();

    const payments = await ctx.db
      .query("payments")
      .withIndex("by_content", (q) => q.eq("contentType", "reel").eq("contentId", args.reelId))
      .collect();

    // Delete all related data
    for (const comment of comments) {
      await ctx.db.delete(comment._id);
    }

    for (const like of likes) {
      await ctx.db.delete(like._id);
    }

    for (const bookmark of bookmarks) {
      await ctx.db.delete(bookmark._id);
    }

    for (const payment of payments) {
      await ctx.db.delete(payment._id);
    }

    // Delete the reel itself
    await ctx.db.delete(args.reelId);

    return { 
      success: true, 
      deletedComments: comments.length,
      deletedLikes: likes.length,
      deletedBookmarks: bookmarks.length,
      deletedPayments: payments.length
    };
  }
});

// List reels created by current user
export const listMyReels = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const limit = args.limit || 20;

    const reels = await ctx.db
      .query("reels")
      .withIndex("by_author", (q) => q.eq("authorId", userId))
      .order("desc")
      .take(limit);

    // Get author info for each reel
    const reelsWithAuthors = await Promise.all(
      reels.map(async (reel) => {
        const author = await ctx.db.get(reel.authorId);
        const profile = await ctx.db
          .query("profiles")
          .filter((q) => q.eq(q.field("userId"), reel.authorId))
          .first();

        return {
          ...reel,
          author: {
            id: author?._id,
            name: author?.name || profile?.name,
            username: profile?.username,
            avatar: profile?.avatar,
          },
        };
      })
    );

    return reelsWithAuthors;
  },
});

// Get pending reels for current user
export const getMyPendingReels = query({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const reels = await ctx.db
      .query("reels")
      .withIndex("by_author", (q) => q.eq("authorId", userId))
      .filter((q) => q.eq(q.field("approvalStatus"), "PENDING"))
      .order("desc")
      .collect();

    return reels;
  },
});

// Update reel
export const updateReel = mutation({
  args: {
    reelId: v.id("reels"),
    caption: v.optional(v.string()),
    poster: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    categoryIds: v.optional(v.array(v.id("categories"))),
    categories: v.optional(v.array(v.string())),
    category: v.optional(v.string()),
    isSensitive: v.optional(v.boolean()),
    isPublic: v.optional(v.boolean()),
    isGated: v.optional(v.boolean()),
    priceToken: v.optional(v.string()),
    priceAmount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const reel = await ctx.db.get(args.reelId);
    if (!reel) throw new Error("Reel not found");
    if (reel.authorId !== userId) throw new Error("Not authorized");

    const patchData: any = { updatedAt: Date.now() };
    if (args.caption !== undefined) patchData.caption = args.caption?.trim();
    if (args.poster !== undefined) patchData.poster = args.poster;
    if (args.tags !== undefined) patchData.tags = args.tags;
    if (args.categoryIds !== undefined) patchData.categoryIds = args.categoryIds;
    if (args.categories !== undefined) {
      patchData.categories = args.categories;
      if (!args.category && args.categories.length > 0) {
        patchData.category = args.categories[0];
      }
    }
    if (args.category !== undefined) patchData.category = args.category;
    if (args.isSensitive !== undefined) patchData.isSensitive = args.isSensitive;
    if (args.isPublic !== undefined) patchData.isPublic = args.isPublic;
    if (args.isGated !== undefined) patchData.isGated = args.isGated;
    if (args.priceToken !== undefined) patchData.priceToken = args.priceToken;
    if (args.priceAmount !== undefined) patchData.priceAmount = args.priceAmount;

    await ctx.db.patch(args.reelId, patchData);
    return args.reelId;
  },
});
