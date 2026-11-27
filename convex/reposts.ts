import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { ensureNotBanned } from "./moderationHelpers";
import type { Id } from "./_generated/dataModel";

/**
 * Verify that the given user is an active, approved provider.
 * Matches the approval logic in hooks/useIsApprovedProvider.ts.
 */
async function ensureApprovedProvider(ctx: any, userId: Id<"users">) {
  const subscriber = await ctx.db
    .query("bookingSubscribers")
    .withIndex("by_user", (q: any) => q.eq("userId", userId))
    .first();

  const isApproved =
    !!subscriber &&
    subscriber.isActive === true &&
    (subscriber.approvalStatus === "APPROVED" ||
      subscriber.approvalStatus === "NOT_REQUIRED" ||
      subscriber.approvalStatus === undefined);

  if (!isApproved) {
    throw new Error("Only approved providers can repost content");
  }
}

async function resolveStorageUrl(
  ctx: any,
  storageId: string | undefined | null
): Promise<string | undefined> {
  if (!storageId) return undefined;
  if (storageId.startsWith("http://") || storageId.startsWith("https://")) {
    return storageId;
  }
  const url = await ctx.storage.getUrl(storageId);
  return url ?? undefined;
}

/**
 * Toggle a repost on an article or reel.
 * Only approved providers can repost, and they cannot repost their own content.
 * Reposting does not duplicate the content — engagement stats and comments remain
 * on the original article/reel.
 */
export const toggleRepost = mutation({
  args: {
    contentType: v.union(v.literal("article"), v.literal("reel")),
    contentId: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);
    await ensureApprovedProvider(ctx, userId);

    if (args.contentType === "article") {
      const articleId = args.contentId as Id<"articles">;
      const article = await ctx.db.get(articleId);
      if (!article || article.status !== "PUBLISHED") {
        throw new Error("Article not found");
      }
      if (article.authorId === userId) {
        throw new Error("You cannot repost your own content");
      }

      const existing = await ctx.db
        .query("reposts")
        .withIndex("by_reposter_article", (q) =>
          q.eq("reposterId", userId).eq("articleId", articleId)
        )
        .first();

      if (existing) {
        await ctx.db.delete(existing._id);
        return { reposted: false };
      }

      await ctx.db.insert("reposts", {
        reposterId: userId,
        contentType: "article",
        articleId,
        createdAt: Date.now(),
      });
      return { reposted: true };
    }

    const reelId = args.contentId as Id<"reels">;
    const reel = await ctx.db.get(reelId);
    if (!reel || reel.isPublic === false) {
      throw new Error("Pulse not found");
    }
    if (reel.authorId === userId) {
      throw new Error("You cannot repost your own content");
    }

    const existing = await ctx.db
      .query("reposts")
      .withIndex("by_reposter_reel", (q) =>
        q.eq("reposterId", userId).eq("reelId", reelId)
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
      return { reposted: false };
    }

    await ctx.db.insert("reposts", {
      reposterId: userId,
      contentType: "reel",
      reelId,
      createdAt: Date.now(),
    });
    return { reposted: true };
  },
});

/**
 * Get whether the current user has reposted a piece of content and its total repost count.
 */
export const getRepostStatus = query({
  args: {
    contentType: v.union(v.literal("article"), v.literal("reel")),
    contentId: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (args.contentType === "article") {
      const articleId = args.contentId as Id<"articles">;
      const allReposts = await ctx.db
        .query("reposts")
        .withIndex("by_article", (q) => q.eq("articleId", articleId))
        .collect();

      const reposted = userId
        ? allReposts.some((r) => r.reposterId === userId)
        : false;

      return {
        reposted,
        repostCount: allReposts.length,
      };
    }

    const reelId = args.contentId as Id<"reels">;
    const allReposts = await ctx.db
      .query("reposts")
      .withIndex("by_reel", (q) => q.eq("reelId", reelId))
      .collect();

    const reposted = userId
      ? allReposts.some((r) => r.reposterId === userId)
      : false;

    return {
      reposted,
      repostCount: allReposts.length,
    };
  },
});

/**
 * Get reposted content from providers that the current user follows.
 * Returns original articles/reels enriched with `repostedBy` metadata so followers
 * see promoted content in their feed while engagement & comments stay on the original.
 */
export const getFollowingRepostsFeed = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const limit = args.limit ?? 20;

    // 1. Find everyone the current user follows, plus the user themselves
    // so providers can immediately see and verify their own reposts in their feed.
    const follows = await ctx.db
      .query("follows")
      .withIndex("by_follower", (q) => q.eq("followerId", userId))
      .collect();

    const reposterIds = [
      ...new Set([userId, ...follows.map((f) => f.followingId)]),
    ];

    // 2. Fetch reposts by the user and those followed providers
    const repostArrays = await Promise.all(
      reposterIds.map((reposterId) =>
        ctx.db
          .query("reposts")
          .withIndex("by_reposter", (q) => q.eq("reposterId", reposterId))
          .order("desc")
          .take(10)
      )
    );

    const allReposts = repostArrays
      .flat()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);

    if (allReposts.length === 0) return [];

    // 3. Resolve original content, original author, and reposter metadata
    const enriched = await Promise.all(
      allReposts.map(async (repost) => {
        const [reposterUser, reposterProfile] = await Promise.all([
          ctx.db.get(repost.reposterId),
          ctx.db
            .query("profiles")
            .withIndex("by_userId", (q) => q.eq("userId", repost.reposterId))
            .first(),
        ]);

        const reposterAvatarUrl = await resolveStorageUrl(
          ctx,
          reposterProfile?.avatar
        );

        const repostedBy = {
          id: repost.reposterId,
          name: reposterProfile?.name || reposterUser?.name || "Provider",
          username: reposterProfile?.username,
          avatar: reposterAvatarUrl,
        };

        if (repost.contentType === "article" && repost.articleId) {
          const article = await ctx.db.get(repost.articleId);
          if (!article || article.status !== "PUBLISHED") return null;

          const [author, authorProfile, coverImageUrl] = await Promise.all([
            ctx.db.get(article.authorId),
            ctx.db
              .query("profiles")
              .withIndex("by_userId", (q) => q.eq("userId", article.authorId))
              .first(),
            resolveStorageUrl(ctx, article.coverImage),
          ]);
          const authorAvatarUrl = await resolveStorageUrl(
            ctx,
            authorProfile?.avatar
          );

          return {
            ...article,
            contentType: "article" as const,
            coverImageUrl,
            author: {
              id: author?._id ?? article.authorId,
              name: author?.name ?? authorProfile?.name,
              username: authorProfile?.username,
              avatar: authorAvatarUrl ?? authorProfile?.avatar,
            },
            repostedBy,
            repostedAt: repost.createdAt,
            repostRecordId: repost._id,
          };
        }

        if (repost.contentType === "reel" && repost.reelId) {
          const reel = await ctx.db.get(repost.reelId);
          if (!reel || reel.isPublic === false) return null;

          const [author, authorProfile, posterUrl, videoUrl] = await Promise.all([
            ctx.db.get(reel.authorId),
            ctx.db
              .query("profiles")
              .withIndex("by_userId", (q) => q.eq("userId", reel.authorId))
              .first(),
            resolveStorageUrl(ctx, reel.poster),
            resolveStorageUrl(ctx, reel.video),
          ]);
          const authorAvatarUrl = await resolveStorageUrl(
            ctx,
            authorProfile?.avatar
          );

          return {
            ...reel,
            contentType: "reel" as const,
            posterUrl,
            videoUrl,
            author: {
              id: author?._id ?? reel.authorId,
              name: author?.name ?? authorProfile?.name,
              username: authorProfile?.username,
              avatar: authorAvatarUrl ?? authorProfile?.avatar,
            },
            repostedBy,
            repostedAt: repost.createdAt,
            repostRecordId: repost._id,
          };
        }

        return null;
      })
    );

    return enriched.filter((item): item is NonNullable<typeof item> => item !== null);
  },
});
