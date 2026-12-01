import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";
import { ensureNotBanned } from "./moderationHelpers";
import type { Id } from "./_generated/dataModel";

// Helper function to extract mentions from comment content
async function extractMentions(ctx: any, content: string) {
  const mentionRegex = /@(\w+)/g;
  const mentions = [];
  let match;

  while ((match = mentionRegex.exec(content)) !== null) {
    const username = match[1];
    // Find user by username
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_username", (q: any) => q.eq("username", username))
      .first();

    if (profile) {
      mentions.push(profile.userId);
    }
  }

  return [...new Set(mentions)]; // Remove duplicates
}

// Like/Unlike Article
export const likeArticle = mutation({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Check if already liked
    const existingLike = await ctx.db
      .query("likes")
      .withIndex("by_user_article", (q) =>
        q.eq("userId", userId).eq("articleId", args.articleId)
      )
      .first();

    if (existingLike) {
      // Unlike
      await ctx.db.delete(existingLike._id);
      return { liked: false };
    } else {
      // Like
      await ctx.db.insert("likes", {
        userId,
        articleId: args.articleId,
        createdAt: Date.now(),
      });

      // Track engagement and update interests
      await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
        userId,
        contentType: "article",
        contentId: args.articleId,
        engagementType: "like",
      });

      // Trigger notification for content owner
      const article = await ctx.db.get(args.articleId);
      if (article && article.authorId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'CONTENT_LIKED',
          recipientUserId: article.authorId,
          actorUserId: userId,
          relatedContentType: 'article',
          relatedContentId: args.articleId,
        });
      }

      return { liked: true };
    }
  },
});

// Like/Unlike Reel
export const likeReel = mutation({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Check if already liked
    const existingLike = await ctx.db
      .query("likes")
      .withIndex("by_user_reel", (q) =>
        q.eq("userId", userId).eq("reelId", args.reelId)
      )
      .first();

    if (existingLike) {
      // Unlike
      await ctx.db.delete(existingLike._id);
      return { liked: false };
    } else {
      // Like
      await ctx.db.insert("likes", {
        userId,
        reelId: args.reelId,
        createdAt: Date.now(),
      });

      // Track engagement and update interests
      await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
        userId,
        contentType: "reel",
        contentId: args.reelId,
        engagementType: "like",
      });

      // Trigger notification for content owner
      const reel = await ctx.db.get(args.reelId);
      if (reel && reel.authorId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'CONTENT_LIKED',
          recipientUserId: reel.authorId,
          actorUserId: userId,
          relatedContentType: 'reel',
          relatedContentId: args.reelId,
        });
      }

      return { liked: true };
    }
  },
});

// Bookmark/Unbookmark Article
export const bookmarkArticle = mutation({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Check if already bookmarked
    const existingBookmark = await ctx.db
      .query("bookmarks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("articleId"), args.articleId))
      .first();

    if (existingBookmark) {
      // Remove bookmark
      await ctx.db.delete(existingBookmark._id);
      return { bookmarked: false };
    } else {
      // Add bookmark
      await ctx.db.insert("bookmarks", {
        userId,
        articleId: args.articleId,
        createdAt: Date.now(),
      });
      
      // Track engagement and update interests
      await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
        userId,
        contentType: "article",
        contentId: args.articleId,
        engagementType: "bookmark",
      });
      
      return { bookmarked: true };
    }
  },
});

// Bookmark/Unbookmark Reel
export const bookmarkReel = mutation({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Check if already bookmarked
    const existingBookmark = await ctx.db
      .query("bookmarks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("reelId"), args.reelId))
      .first();

    if (existingBookmark) {
      // Remove bookmark
      await ctx.db.delete(existingBookmark._id);
      return { bookmarked: false };
    } else {
      // Add bookmark
      await ctx.db.insert("bookmarks", {
        userId,
        reelId: args.reelId,
        createdAt: Date.now(),
      });
      
      // Track engagement and update interests
      await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
        userId,
        contentType: "reel",
        contentId: args.reelId,
        engagementType: "bookmark",
      });
      
      return { bookmarked: true };
    }
  },
});

// Helper to attach author metadata to comments
async function attachAuthorsToComments(ctx: any, comments: any[]) {
  return Promise.all(
    comments.map(async (comment) => {
      const [author, profile] = await Promise.all([
        ctx.db.get(comment.authorId),
        ctx.db
          .query("profiles")
          .withIndex("by_userId", (q: any) => q.eq("userId", comment.authorId))
          .first(),
      ]);

      return {
        ...comment,
        author: {
          id: author?._id,
          name: author?.name || profile?.name,
          username: profile?.username,
          avatar: profile?.avatar,
        },
      };
    })
  );
}

// Comment on Article
export const commentArticle = mutation({
  args: {
    articleId: v.id("articles"),
    content: v.string(),
    parentId: v.optional(v.id("comments")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    const trimmedContent = args.content.trim();
    if (!trimmedContent) {
      throw new Error("Comment cannot be empty");
    }

    let parentComment = null;
    if (args.parentId) {
      parentComment = await ctx.db.get(args.parentId);
      if (!parentComment) {
        throw new Error("Parent comment not found");
      }
      if (parentComment.articleId !== args.articleId) {
        throw new Error("Parent comment does not belong to this article");
      }
    }

    const commentId = await ctx.db.insert("comments", {
      articleId: args.articleId,
      authorId: userId,
      parentId: args.parentId,
      content: trimmedContent,
      createdAt: Date.now(),
    });

    // Track engagement and update interests
    await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
      userId,
      contentType: "article",
      contentId: args.articleId,
      engagementType: "comment",
    });

    // Trigger notifications
    const article = await ctx.db.get(args.articleId);

    if (parentComment) {
      // Reply to comment - notify the parent comment author
      if (parentComment.authorId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'COMMENT_REPLY',
          recipientUserId: parentComment.authorId,
          actorUserId: userId,
          relatedContentType: 'article',
          relatedContentId: args.articleId,
          metadata: { commentId: commentId.toString() },
        });
      }
    } else if (article && article.authorId !== userId) {
      // New comment on article - notify the article author
      await ctx.runMutation(internal.notifications.createNotificationEvent, {
        type: 'CONTENT_COMMENTED',
        recipientUserId: article.authorId,
        actorUserId: userId,
        relatedContentType: 'article',
        relatedContentId: args.articleId,
        metadata: { commentId: commentId.toString() },
      });
    }

    // Check for user mentions in the comment
    const mentionedUsers = await extractMentions(ctx, trimmedContent);
    for (const mentionedUserId of mentionedUsers) {
      if (mentionedUserId !== userId) { // Don't notify self
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'USER_MENTIONED',
          recipientUserId: mentionedUserId,
          actorUserId: userId,
          relatedContentType: 'article',
          relatedContentId: args.articleId,
          metadata: { commentId: commentId.toString() },
        });
      }
    }

    return commentId;
  },
});

// Comment on Reel
export const commentReel = mutation({
  args: {
    reelId: v.id("reels"),
    content: v.string(),
    parentId: v.optional(v.id("comments")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    const trimmedContent = args.content.trim();
    if (!trimmedContent) {
      throw new Error("Comment cannot be empty");
    }

    let parentComment = null;
    if (args.parentId) {
      parentComment = await ctx.db.get(args.parentId);
      if (!parentComment) {
        throw new Error("Parent comment not found");
      }
      if (parentComment.reelId !== args.reelId) {
        throw new Error("Parent comment does not belong to this reel");
      }
    }

    const commentId = await ctx.db.insert("comments", {
      reelId: args.reelId,
      authorId: userId,
      parentId: args.parentId,
      content: trimmedContent,
      createdAt: Date.now(),
    });

    // Track engagement and update interests
    await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
      userId,
      contentType: "reel",
      contentId: args.reelId,
      engagementType: "comment",
    });

    // Trigger notifications
    const reel = await ctx.db.get(args.reelId);

    if (parentComment) {
      // Reply to comment - notify the parent comment author
      if (parentComment.authorId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'COMMENT_REPLY',
          recipientUserId: parentComment.authorId,
          actorUserId: userId,
          relatedContentType: 'reel',
          relatedContentId: args.reelId,
          metadata: { commentId: commentId.toString() },
        });
      }
    } else if (reel && reel.authorId !== userId) {
      // New comment on reel - notify the reel author
      await ctx.runMutation(internal.notifications.createNotificationEvent, {
        type: 'CONTENT_COMMENTED',
        recipientUserId: reel.authorId,
        actorUserId: userId,
        relatedContentType: 'reel',
        relatedContentId: args.reelId,
        metadata: { commentId: commentId.toString() },
      });
    }

    // Check for user mentions in the comment
    const mentionedUsers = await extractMentions(ctx, trimmedContent);
    for (const mentionedUserId of mentionedUsers) {
      if (mentionedUserId !== userId) { // Don't notify self
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'USER_MENTIONED',
          recipientUserId: mentionedUserId,
          actorUserId: userId,
          relatedContentType: 'reel',
          relatedContentId: args.reelId,
          metadata: { commentId: commentId.toString() },
        });
      }
    }

    return commentId;
  },
});

// Get comments for article
export const getArticleComments = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_article", (q) => q.eq("articleId", args.articleId))
      .order("desc")
      .collect();

    return attachAuthorsToComments(ctx, comments);
  },
});

// Get comments for reel
export const getReelComments = query({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_reel", (q) => q.eq("reelId", args.reelId))
      .order("desc")
      .collect();

    return attachAuthorsToComments(ctx, comments);
  },
});

// Get user's bookmarks
export const getUserBookmarks = query({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const bookmarks = await ctx.db
      .query("bookmarks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .collect();

    // Get content details for each bookmark
    const bookmarksWithContent = await Promise.all(
      bookmarks.map(async (bookmark) => {
        if (bookmark.articleId) {
          const article = await ctx.db.get(bookmark.articleId);
          if (!article) return null;

          const author = await ctx.db.get(article.authorId);
          const profile = await ctx.db
            .query("profiles")
            .filter((q) => q.eq(q.field("userId"), article.authorId))
            .first();

          return {
            ...bookmark,
            type: 'article' as const,
            content: {
              ...article,
              author: {
                id: author?._id,
                name: author?.name || profile?.name,
                username: profile?.username,
                avatar: profile?.avatar,
              },
            },
          };
        } else if (bookmark.reelId) {
          const reel = await ctx.db.get(bookmark.reelId);
          if (!reel) return null;

          const author = await ctx.db.get(reel.authorId);
          const profile = await ctx.db
            .query("profiles")
            .filter((q) => q.eq(q.field("userId"), reel.authorId))
            .first();

          return {
            ...bookmark,
            type: 'reel' as const,
            content: {
              ...reel,
              author: {
                id: author?._id,
                name: author?.name || profile?.name,
                username: profile?.username,
                avatar: profile?.avatar,
              },
            },
          };
        }
        return null;
      })
    );

    return bookmarksWithContent.filter(b => b !== null);
  },
});

// Check if user has bookmarked content
export const isBookmarked = query({
  args: {
    contentType: v.string(), // 'article' | 'reel' | 'stream'
    contentId: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;

    if (args.contentType === 'article') {
      const bookmark = await ctx.db
        .query("bookmarks")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .filter((q) => q.eq(q.field("articleId"), args.contentId as any))
        .first();
      return !!bookmark;
    } else if (args.contentType === 'reel') {
      const bookmark = await ctx.db
        .query("bookmarks")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .filter((q) => q.eq(q.field("reelId"), args.contentId as any))
        .first();
      return !!bookmark;
    } else if (args.contentType === 'stream') {
      const bookmark = await ctx.db
        .query("bookmarks")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .filter((q) => q.eq(q.field("streamId"), args.contentId as any))
        .first();
      return !!bookmark;
    }
    return false;
  },
});

// Check if user has liked content
export const isLiked = query({
  args: {
    contentType: v.string(), // 'article' | 'reel' | 'stream'
    contentId: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;

    if (args.contentType === 'article') {
      const like = await ctx.db
        .query("likes")
        .withIndex("by_user_article", (q) =>
          q.eq("userId", userId).eq("articleId", args.contentId as any)
        )
        .first();
      return !!like;
    } else if (args.contentType === 'reel') {
      const like = await ctx.db
        .query("likes")
        .withIndex("by_user_reel", (q) =>
          q.eq("userId", userId).eq("reelId", args.contentId as any)
        )
        .first();
      return !!like;
    } else if (args.contentType === 'stream') {
      const like = await ctx.db
        .query("likes")
        .withIndex("by_user_stream", (q) =>
          q.eq("userId", userId).eq("streamId", args.contentId as any)
        )
        .first();
      return !!like;
    }
    return false;
  },
});

// Add claps to an article (0..100 per user)
export const clapArticle = mutation({
  args: { articleId: v.id("articles"), delta: v.number() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Optional: require access for gated articles
    const article = await ctx.db.get(args.articleId);
    if (!article) throw new Error("Article not found");
    if (article.isGated) {
      // Use payments.hasAccess to verify
      const hasAccess = await ctx.runQuery(api.payments.hasAccess, { contentType: "article", contentId: args.articleId });
      if (!hasAccess) throw new Error("Access required to clap");
    }

    // Ensure read record exists when user claps (viewing/interacting implies reading)
    const read = await ctx.db
      .query("reads")
      .withIndex("by_user_article", (q) => q.eq("userId", userId).eq("articleId", args.articleId))
      .first();
    if (!read) {
      await ctx.db.insert("reads", { userId, articleId: args.articleId, createdAt: Date.now() });
    }

    const existing = await ctx.db
      .query("claps")
      .withIndex("by_user_article", (q) => q.eq("userId", userId).eq("articleId", args.articleId))
      .first();

    const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

    if (existing) {
      const newCount = clamp((existing.count || 0) + args.delta, 0, 100);
      await ctx.db.patch(existing._id, { count: newCount, updatedAt: Date.now() });

      // Track engagement and update interests (only on increase)
      if (args.delta > 0) {
        await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
          userId,
          contentType: "article",
          contentId: args.articleId,
          engagementType: "clap",
        });
      }

      // Trigger notification only if claps increased and it's not the author
      if (args.delta > 0 && article.authorId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'CONTENT_CLAPPED',
          recipientUserId: article.authorId,
          actorUserId: userId,
          relatedContentType: 'article',
          relatedContentId: args.articleId,
          metadata: { clapCount: newCount.toString() },
        });
      }

      return { count: newCount };
    } else {
      const newCount = clamp(args.delta, 0, 100);
      const id = await ctx.db.insert("claps", {
        userId,
        articleId: args.articleId,
        count: newCount,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      // Track engagement and update interests
      if (newCount > 0) {
        await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackEngagementAndUpdateInterests, {
          userId,
          contentType: "article",
          contentId: args.articleId,
          engagementType: "clap",
        });
      }

      // Trigger notification for new claps if it's not the author
      if (newCount > 0 && article.authorId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'CONTENT_CLAPPED',
          recipientUserId: article.authorId,
          actorUserId: userId,
          relatedContentType: 'article',
          relatedContentId: args.articleId,
          metadata: { clapCount: newCount.toString() },
        });
      }

      const row = await ctx.db.get(id);
      return { count: row?.count ?? newCount };
    }
  },
});

// Get current user's clap count for an article
export const myClapsForArticle = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return 0;
    const existing = await ctx.db
      .query("claps")
      .withIndex("by_user_article", (q) => q.eq("userId", userId).eq("articleId", args.articleId))
      .first();
    return existing?.count ?? 0;
  },
});

// Get total clap count for an article (sum of per-user counts)
export const totalClapsForArticle = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("claps")
      .withIndex("by_article", (q) => q.eq("articleId", args.articleId))
      .collect();
    return rows.reduce((sum, r) => sum + (r.count || 0), 0);
  },
});

// Record that a user has read an article and track scroll/paragraph depth + time spent
export const recordArticleRead = mutation({
  args: {
    articleId: v.id("articles"),
    paragraphsRead: v.optional(v.number()),
    totalParagraphs: v.optional(v.number()),
    scrollPercentage: v.optional(v.number()),
    timeSpentDeltaSeconds: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const now = Date.now();
    const totalParagraphs =
      args.totalParagraphs !== undefined ? Math.max(1, Math.round(args.totalParagraphs)) : undefined;
    const rawParagraphs =
      args.paragraphsRead !== undefined ? Math.max(0, Math.round(args.paragraphsRead)) : undefined;
    const paragraphsRead =
      rawParagraphs !== undefined && totalParagraphs !== undefined
        ? Math.min(totalParagraphs, rawParagraphs)
        : rawParagraphs;
    const scrollPercentage =
      args.scrollPercentage !== undefined
        ? Math.max(0, Math.min(100, Math.round(args.scrollPercentage)))
        : undefined;
    const timeDelta =
      args.timeSpentDeltaSeconds !== undefined
        ? Math.max(0, Math.min(600, Math.round(args.timeSpentDeltaSeconds)))
        : 0;

    const existing = await ctx.db
      .query("reads")
      .withIndex("by_user_article", (q) => q.eq("userId", userId).eq("articleId", args.articleId))
      .first();

    if (existing) {
      const prevParagraphs = existing.paragraphsRead ?? 0;
      const prevTotal = existing.totalParagraphs;
      const prevScroll = existing.scrollPercentage ?? 0;
      const prevTime = existing.timeSpentSeconds ?? 0;

      const nextTotal = totalParagraphs ?? prevTotal;
      const nextParagraphs =
        paragraphsRead !== undefined ? Math.max(prevParagraphs, paragraphsRead) : prevParagraphs;
      const nextScroll =
        scrollPercentage !== undefined ? Math.max(prevScroll, scrollPercentage) : prevScroll;
      const nextTime = prevTime + timeDelta;

      await ctx.db.patch(existing._id, {
        ...(nextTotal !== undefined ? { totalParagraphs: nextTotal } : {}),
        ...(paragraphsRead !== undefined || existing.paragraphsRead !== undefined
          ? { paragraphsRead: nextParagraphs }
          : {}),
        ...(scrollPercentage !== undefined || existing.scrollPercentage !== undefined
          ? { scrollPercentage: nextScroll }
          : {}),
        timeSpentSeconds: nextTime,
        updatedAt: now,
      });

      const scrollStepIncrease = nextScroll - prevScroll >= 10;
      const paragraphIncrease = nextParagraphs > prevParagraphs;
      if (timeDelta > 0 || scrollStepIncrease || paragraphIncrease) {
        await ctx.scheduler.runAfter(
          0,
          internal.userInterestTracking.trackConsumptionAndUpdateInterests,
          {
            userId,
            contentType: "article",
            contentId: args.articleId,
            completionPercentage: nextScroll,
            timeSpentDeltaSeconds: timeDelta,
            isNewRead: false,
          }
        );
      }

      return existing._id;
    }

    const id = await ctx.db.insert("reads", {
      userId,
      articleId: args.articleId,
      ...(paragraphsRead !== undefined ? { paragraphsRead } : {}),
      ...(totalParagraphs !== undefined ? { totalParagraphs } : {}),
      ...(scrollPercentage !== undefined ? { scrollPercentage } : {}),
      timeSpentSeconds: timeDelta,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.userInterestTracking.trackConsumptionAndUpdateInterests,
      {
        userId,
        contentType: "article",
        contentId: args.articleId,
        completionPercentage: scrollPercentage ?? 0,
        timeSpentDeltaSeconds: timeDelta,
        isNewRead: true,
      }
    );

    return id;
  },
});

// Check if current user has read an article
export const hasReadArticle = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const existing = await ctx.db
      .query("reads")
      .withIndex("by_user_article", (q) => q.eq("userId", userId).eq("articleId", args.articleId))
      .first();
    return !!existing;
  },
});

// Get detailed read progress for an article
export const getArticleReadProgress = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const existing = await ctx.db
      .query("reads")
      .withIndex("by_user_article", (q) => q.eq("userId", userId).eq("articleId", args.articleId))
      .first();
    if (!existing) {
      return {
        hasRead: false,
        paragraphsRead: 0,
        totalParagraphs: 0,
        scrollPercentage: 0,
        timeSpentSeconds: 0,
      };
    }
    return {
      hasRead: true,
      paragraphsRead: existing.paragraphsRead ?? 0,
      totalParagraphs: existing.totalParagraphs ?? 0,
      scrollPercentage: existing.scrollPercentage ?? 0,
      timeSpentSeconds: existing.timeSpentSeconds ?? 0,
    };
  },
});

// Record that a user has watched/read a pulse (reel) + track watch progress & time spent
export const recordPulseRead = mutation({
  args: {
    reelId: v.id("reels"),
    watchedSeconds: v.optional(v.number()),
    totalDurationSeconds: v.optional(v.number()),
    watchPercentage: v.optional(v.number()),
    timeSpentDeltaSeconds: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const now = Date.now();
    const totalDuration =
      args.totalDurationSeconds !== undefined && args.totalDurationSeconds > 0
        ? Math.round(args.totalDurationSeconds)
        : undefined;
    const watched =
      args.watchedSeconds !== undefined ? Math.max(0, Math.round(args.watchedSeconds)) : undefined;
    const watchPct =
      args.watchPercentage !== undefined
        ? Math.max(0, Math.min(100, Math.round(args.watchPercentage)))
        : totalDuration && watched !== undefined
          ? Math.max(0, Math.min(100, Math.round((watched / totalDuration) * 100)))
          : undefined;
    const timeDelta =
      args.timeSpentDeltaSeconds !== undefined
        ? Math.max(0, Math.min(600, Math.round(args.timeSpentDeltaSeconds)))
        : 0;

    const existing = await ctx.db
      .query("reelReads")
      .withIndex("by_user_reel", (q) => q.eq("userId", userId).eq("reelId", args.reelId))
      .first();

    if (existing) {
      const prevWatched = existing.watchedSeconds ?? 0;
      const prevTotal = existing.totalDurationSeconds;
      const prevPct = existing.watchPercentage ?? 0;
      const prevTime = existing.timeSpentSeconds ?? 0;

      const nextTotal = totalDuration ?? prevTotal;
      const nextWatched = watched !== undefined ? Math.max(prevWatched, watched) : prevWatched;
      const nextPct = watchPct !== undefined ? Math.max(prevPct, watchPct) : prevPct;
      const nextTime = prevTime + timeDelta;

      await ctx.db.patch(existing._id, {
        ...(nextTotal !== undefined ? { totalDurationSeconds: nextTotal } : {}),
        ...(watched !== undefined || existing.watchedSeconds !== undefined
          ? { watchedSeconds: nextWatched }
          : {}),
        ...(watchPct !== undefined || existing.watchPercentage !== undefined
          ? { watchPercentage: nextPct }
          : {}),
        timeSpentSeconds: nextTime,
        updatedAt: now,
      });

      if (timeDelta > 0 || nextPct - prevPct >= 10) {
        await ctx.scheduler.runAfter(
          0,
          internal.userInterestTracking.trackConsumptionAndUpdateInterests,
          {
            userId,
            contentType: "reel",
            contentId: args.reelId,
            completionPercentage: nextPct,
            timeSpentDeltaSeconds: timeDelta,
            isNewRead: false,
          }
        );
      }

      return existing._id;
    }

    const id = await ctx.db.insert("reelReads", {
      userId,
      reelId: args.reelId,
      ...(watched !== undefined ? { watchedSeconds: watched } : {}),
      ...(totalDuration !== undefined ? { totalDurationSeconds: totalDuration } : {}),
      ...(watchPct !== undefined ? { watchPercentage: watchPct } : {}),
      timeSpentSeconds: timeDelta,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.userInterestTracking.trackConsumptionAndUpdateInterests,
      {
        userId,
        contentType: "reel",
        contentId: args.reelId,
        completionPercentage: watchPct ?? 0,
        timeSpentDeltaSeconds: timeDelta,
        isNewRead: true,
      }
    );

    return id;
  },
});

// Check if current user has watched/read a pulse
export const hasReadPulse = query({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const existing = await ctx.db
      .query("reelReads")
      .withIndex("by_user_reel", (q) => q.eq("userId", userId).eq("reelId", args.reelId))
      .first();
    return !!existing;
  },
});

// Get detailed watch progress for a pulse
export const getPulseReadProgress = query({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const existing = await ctx.db
      .query("reelReads")
      .withIndex("by_user_reel", (q) => q.eq("userId", userId).eq("reelId", args.reelId))
      .first();
    if (!existing) {
      return {
        hasRead: false,
        watchedSeconds: 0,
        totalDurationSeconds: 0,
        watchPercentage: 0,
        timeSpentSeconds: 0,
      };
    }
    return {
      hasRead: true,
      watchedSeconds: existing.watchedSeconds ?? 0,
      totalDurationSeconds: existing.totalDurationSeconds ?? 0,
      watchPercentage: existing.watchPercentage ?? 0,
      timeSpentSeconds: existing.timeSpentSeconds ?? 0,
    };
  },
});

// Get like count for reels (simple count of likes)
export const getReelLikeCount = query({
  args: { reelId: v.id("reels") },
  handler: async (ctx, args) => {
    const likes = await ctx.db
      .query("likes")
      .filter((q) => q.eq(q.field("reelId"), args.reelId))
      .collect();
    return likes.length;
  },
});

// Like/Unlike Stream
export const likeStream = mutation({
  args: { streamId: v.id("bookings") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Check if already liked
    const existingLike = await ctx.db
      .query("likes")
      .withIndex("by_user_stream", (q) =>
        q.eq("userId", userId).eq("streamId", args.streamId)
      )
      .first();

    if (existingLike) {
      // Unlike
      await ctx.db.delete(existingLike._id);
      return { liked: false };
    } else {
      // Like
      await ctx.db.insert("likes", {
        userId,
        streamId: args.streamId,
        createdAt: Date.now(),
      });

      // Trigger notification for stream provider
      const booking = await ctx.db.get(args.streamId);
      if (booking && booking.providerId !== userId) {
        await ctx.runMutation(internal.notifications.createNotificationEvent, {
          type: 'CONTENT_LIKED',
          recipientUserId: booking.providerId,
          actorUserId: userId,
          relatedContentType: 'stream',
          relatedContentId: args.streamId,
        });
      }

      return { liked: true };
    }
  },
});

// Bookmark/Unbookmark Stream
export const bookmarkStream = mutation({
  args: { streamId: v.id("bookings") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ensureNotBanned(ctx, userId);

    // Check if already bookmarked
    const existingBookmark = await ctx.db
      .query("bookmarks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("streamId"), args.streamId))
      .first();

    if (existingBookmark) {
      // Remove bookmark
      await ctx.db.delete(existingBookmark._id);
      return { bookmarked: false };
    } else {
      // Add bookmark
      await ctx.db.insert("bookmarks", {
        userId,
        streamId: args.streamId,
        createdAt: Date.now(),
      });
      return { bookmarked: true };
    }
  },
});

// Get like count for streams
export const getStreamLikeCount = query({
  args: { streamId: v.id("bookings") },
  handler: async (ctx, args) => {
    const likes = await ctx.db
      .query("likes")
      .filter((q) => q.eq(q.field("streamId"), args.streamId))
      .collect();
    return likes.length;
  },
});

// Get comments by author (for user interests tracking)
export const getCommentsByAuthor = query({
  args: { authorId: v.id("users") },
  handler: async (ctx, args) => {
    const comments = await ctx.db
      .query("comments")
      .filter((q) => q.eq(q.field("authorId"), args.authorId))
      .order("desc")
      .collect();

    return comments;
  },
});

// Get like count for articles (simple count of likes)
export const getArticleLikeCount = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const likes = await ctx.db
      .query("likes")
      .filter((q) => q.eq(q.field("articleId"), args.articleId))
      .collect();
    return likes.length;
  },
});

// Get engagement counts and user status for feed cards (unified & efficient)
export const getContentEngagement = query({
  args: {
    contentType: v.union(v.literal("article"), v.literal("reel"), v.literal("stream")),
    contentId: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    let liked = false;
    let bookmarked = false;
    let likeCount = 0;
    let commentCount = 0;
    let bookmarkCount = 0;

    if (args.contentType === "article") {
      const articleId = args.contentId as Id<"articles">;
      if (userId) {
        const like = await ctx.db
          .query("likes")
          .withIndex("by_user_article", (q) =>
            q.eq("userId", userId).eq("articleId", articleId)
          )
          .first();
        liked = !!like;

        const bm = await ctx.db
          .query("bookmarks")
          .withIndex("by_user_article", (q) =>
            q.eq("userId", userId).eq("articleId", articleId)
          )
          .first();
        bookmarked = !!bm;
      }

      const likes = await ctx.db
        .query("likes")
        .filter((q) => q.eq(q.field("articleId"), articleId))
        .collect();
      likeCount = likes.length;

      const comments = await ctx.db
        .query("comments")
        .withIndex("by_article", (q) => q.eq("articleId", articleId))
        .collect();
      commentCount = comments.length;

      const bookmarks = await ctx.db
        .query("bookmarks")
        .filter((q) => q.eq(q.field("articleId"), articleId))
        .collect();
      bookmarkCount = bookmarks.length;
    } else if (args.contentType === "reel") {
      const reelId = args.contentId as Id<"reels">;
      if (userId) {
        const like = await ctx.db
          .query("likes")
          .withIndex("by_user_reel", (q) =>
            q.eq("userId", userId).eq("reelId", reelId)
          )
          .first();
        liked = !!like;

        const bm = await ctx.db
          .query("bookmarks")
          .withIndex("by_user_reel", (q) =>
            q.eq("userId", userId).eq("reelId", reelId)
          )
          .first();
        bookmarked = !!bm;
      }

      const likes = await ctx.db
        .query("likes")
        .filter((q) => q.eq(q.field("reelId"), reelId))
        .collect();
      likeCount = likes.length;

      const comments = await ctx.db
        .query("comments")
        .withIndex("by_reel", (q) => q.eq("reelId", reelId))
        .collect();
      commentCount = comments.length;

      const bookmarks = await ctx.db
        .query("bookmarks")
        .filter((q) => q.eq(q.field("reelId"), reelId))
        .collect();
      bookmarkCount = bookmarks.length;
    } else if (args.contentType === "stream") {
      const streamId = args.contentId as Id<"bookings">;
      if (userId) {
        const like = await ctx.db
          .query("likes")
          .withIndex("by_user_stream", (q) =>
            q.eq("userId", userId).eq("streamId", streamId)
          )
          .first();
        liked = !!like;

        const bm = await ctx.db
          .query("bookmarks")
          .withIndex("by_user_stream", (q) =>
            q.eq("userId", userId).eq("streamId", streamId)
          )
          .first();
        bookmarked = !!bm;
      }

      const likes = await ctx.db
        .query("likes")
        .filter((q) => q.eq(q.field("streamId"), streamId))
        .collect();
      likeCount = likes.length;

      const comments = await ctx.db
        .query("streamComments")
        .withIndex("by_stream", (q) => q.eq("streamId", streamId))
        .collect();
      commentCount = comments.length;

      const bookmarks = await ctx.db
        .query("bookmarks")
        .filter((q) => q.eq(q.field("streamId"), streamId))
        .collect();
      bookmarkCount = bookmarks.length;
    }

    return {
      liked,
      bookmarked,
      likeCount,
      commentCount,
      bookmarkCount,
      shareCount: 0,
    };
  },
});
