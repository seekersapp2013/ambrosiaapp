import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { hasPermission, notifyContentCreator } from "./moderationHelpers";
import { checkUserFeatureAccess } from "./tierPlans";

// Create a new article
export const createArticle = mutation({
  args: {
    title: v.string(),
    subtitle: v.optional(v.string()),
    contentHtml: v.string(),
    contentDelta: v.optional(v.any()),
    coverImage: v.optional(v.string()),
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
    const articleAccess = await checkUserFeatureAccess(ctx, userId, "create_articles");
    if (!articleAccess.allowed) {
      throw new Error(
        `Your current plan (${articleAccess.tierName}) does not include writing articles. Please upgrade your tier plan.`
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

      // Check user is CREATOR/ADMIN of the circle (or its parent for announcements)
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

      // Announcements are always public (not circle-only)
      if (circle.subCircleType === "ANNOUNCEMENT") {
        resolvedIsCircleOnly = false;
      }
    }

    // Validate required fields
    if (!args.title.trim()) {
      throw new Error("Article title is required");
    }
    
    if (!args.contentHtml || !args.contentHtml.trim()) {
      throw new Error("Article content is required");
    }

    // Validate contentHtml format
    if (typeof args.contentHtml !== 'string') {
      throw new Error("Article content must be a string");
    }

    // Duplicate submission guard: prevent identical article submissions within 30 seconds
    const recentArticle = await ctx.db
      .query("articles")
      .withIndex("by_author", (q) => q.eq("authorId", userId))
      .order("desc")
      .first();

    if (
      recentArticle &&
      recentArticle.title.trim().toLowerCase() === args.title.trim().toLowerCase() &&
      Date.now() - recentArticle.createdAt < 30_000
    ) {
      console.log("Duplicate article creation prevented for user:", userId);
      return {
        articleId: recentArticle._id,
        requiresApproval: recentArticle.approvalStatus === "PENDING",
      };
    }

    // Check if articles require approval
    const settings = await ctx.db.query("moderationSettings").first();
    let requiresApproval = settings?.articlesRequireApproval ?? true;
    if (resolvedCircleId && settings?.circleContentRequiresApproval) {
      requiresApproval = true;
    }

    // Log article creation for debugging
    console.log("Creating article:", {
      userId,
      title: args.title,
      contentHtmlLength: args.contentHtml.length,
      hasValidHTML: args.contentHtml.includes('<p>') || args.contentHtml.includes('<br>'),
      contentPreview: args.contentHtml.substring(0, 100) + '...',
      requiresApproval
    });

    // Generate slug from title
    const slug = args.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') + '-' + Date.now();

    // Calculate read time (rough estimate: 200 words per minute)
    const wordCount = args.contentHtml.replace(/<[^>]*>/g, '').split(/\s+/).length;
    const readTimeMin = Math.max(1, Math.ceil(wordCount / 200));

    const now = Date.now();

    const articleId = await ctx.db.insert("articles", {
      authorId: userId,
      title: args.title,
      subtitle: args.subtitle,
      slug,
      contentHtml: args.contentHtml,
      contentDelta: args.contentDelta,
      coverImage: args.coverImage,
      readTimeMin,
      tags: args.tags,
      categoryIds: args.categoryIds,
      categories: args.categories,
      category: args.category ?? (args.categories && args.categories.length > 0 ? args.categories[0] : undefined),
      status: requiresApproval ? "DRAFT" : "PUBLISHED",
      publishedAt: requiresApproval ? undefined : now,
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

    console.log("Article created successfully:", articleId);

    // If approval is required, create approval record
    if (requiresApproval) {
      await ctx.db.insert("contentApprovals", {
        contentType: "articles",
        contentId: articleId,
        status: "PENDING",
        submittedBy: userId,
        createdAt: now,
      });

      // Notify content creator that article was submitted and is under review
      await notifyContentCreator(ctx, {
        userId,
        type: "CONTENT_SUBMITTED_FOR_REVIEW",
        title: "Article Submitted for Review",
        message: `Your article "${args.title}" has been submitted and is currently under review by our moderation team.`,
        contentType: "article",
        contentId: articleId as string,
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
              title: "New Article Awaiting Approval",
              message: `A new article "${args.title}" was submitted for moderation review.`,
              contentType: "article",
              contentId: articleId as string,
              actorUserId: userId,
            });
          }
        }
      } catch (e) {
        console.error("Failed to notify moderators:", e);
      }
      
      console.log("Article submitted for approval");
    } else {
      // Notify content creator that article is live
      await notifyContentCreator(ctx, {
        userId,
        type: "CONTENT_PUBLISHED",
        title: "Article Published",
        message: `Your article "${args.title}" is now published and live!`,
        contentType: "article",
        contentId: articleId as string,
      });
      // Only notify followers if article is published immediately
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
          relatedContentType: 'article',
          relatedContentId: articleId,
        });
      }

      // Award EXP for creating published article
      try {
        await ctx.runMutation(api.providerExp.awardExp, {
          userId,
          eventType: "create_article",
          sourceId: articleId.toString(),
        });
      } catch (e) {
        console.error("Failed to award EXP for article creation:", e);
      }
    }

    // Auto-post announcement to the circle's Announcements sub-circle
    if (resolvedCircleId && !requiresApproval) {
      try {
        const circle = await ctx.db.get(resolvedCircleId);
        if (circle) {
          // Find the Announcements sub-circle
          let announcementsCircleId: Id<"circles"> | null = null;

          if (circle.subCircleType === "ANNOUNCEMENT") {
            // Content is being created directly in the Announcements sub-circle
            announcementsCircleId = resolvedCircleId;
          } else if (circle.parentCircleId) {
            // Circle is a sub-circle — find the parent's Announcements
            const parentAnnouncements = await ctx.db
              .query("circles")
              .withIndex("by_parent", (q) => q.eq("parentCircleId", circle.parentCircleId!))
              .filter((q) => q.eq(q.field("subCircleType"), "ANNOUNCEMENT"))
              .first();
            if (parentAnnouncements) announcementsCircleId = parentAnnouncements._id;
          } else {
            // Circle is a top-level circle — find its own Announcements sub-circle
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
                contentType: "article",
                contentId: articleId,
                title: args.title,
                coverImage: args.coverImage,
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
                    relatedContentType: "article",
                    relatedContentId: articleId as string,
                    metadata: { circleName: circle.parentCircleId ? undefined : circle.name },
                  });
                } catch (_) {}
              }
            }
          }
        }
      } catch (e) {
        // Non-critical: don't fail article creation if announcement fails
        console.error("Failed to auto-post announcement:", e);
      }
    }

    return { articleId, requiresApproval };
  },
});

// Publish an article
export const publishArticle = mutation({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const article = await ctx.db.get(args.articleId);
    if (!article) throw new Error("Article not found");
    if (article.authorId !== userId) throw new Error("Not authorized");

    await ctx.db.patch(args.articleId, {
      status: "PUBLISHED",
      publishedAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Award EXP for published article
    try {
      await ctx.runMutation(api.providerExp.awardExp, {
        userId,
        eventType: "create_article",
        sourceId: args.articleId.toString(),
      });
    } catch (e) {
      console.error("Failed to award EXP for article publishing:", e);
    }

    return args.articleId;
  },
});

// Increment article view count
export const incrementViews = mutation({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const article = await ctx.db.get(args.articleId);
    if (!article) throw new Error("Article not found");

    await ctx.db.patch(args.articleId, {
      views: article.views + 1,
      updatedAt: Date.now(),
    });

    return args.articleId;
  },
});

// Get article by ID
export const getArticleById = query({
  args: { articleId: v.id("articles") },
  handler: async (ctx, args) => {
    const article = await ctx.db.get(args.articleId);
    if (!article) {
      console.log("Article not found:", args.articleId);
      return null;
    }

    // Validate article data
    if (!article.contentHtml) {
      console.warn("Article missing contentHtml:", args.articleId);
    }

    // Get author info
    const author = await ctx.db.get(article.authorId);
    const profile = await ctx.db
      .query("profiles")
      .filter((q) => q.eq(q.field("userId"), article.authorId))
      .first();

    // Resolve storage IDs → public URLs (same pattern as feed.ts)
    const coverImageUrl = article.coverImage
      ? await ctx.storage.getUrl(article.coverImage)
      : null;
    const avatarUrl = profile?.avatar
      ? await ctx.storage.getUrl(profile.avatar)
      : null;

    const result = {
      ...article,
      coverImageUrl: coverImageUrl ?? undefined,
      author: {
        id: author?._id,
        name: author?.name || profile?.name,
        username: profile?.username,
        avatar: avatarUrl ?? profile?.avatar,
      },
      // Circle info for community badge
      circleInfo: null as {
        circleId: string;
        circleName: string;
        parentCircleId?: string;
        parentCircleName?: string;
        coverImage?: string;
      } | null,
    };

    // Resolve circle info if article belongs to a circle
    if (article.circleId) {
      const circle = await ctx.db.get(article.circleId);
      if (circle) {
        let parentCircleName: string | undefined;
        let parentCircleId: string | undefined;
        let displayCircleId = circle._id as string;
        let displayCircleName = circle.name;

        if (circle.parentCircleId) {
          const parentCircle = await ctx.db.get(circle.parentCircleId);
          if (parentCircle) {
            parentCircleName = parentCircle.name;
            parentCircleId = parentCircle._id as string;
            // For display purposes, show the parent circle info
            displayCircleId = parentCircle._id as string;
            displayCircleName = parentCircle.name;
          }
        }

        const circleCoverUrl = circle.coverImage
          ? await ctx.storage.getUrl(circle.coverImage)
          : null;

        result.circleInfo = {
          circleId: displayCircleId,
          circleName: displayCircleName,
          parentCircleId,
          parentCircleName,
          coverImage: circleCoverUrl ?? undefined,
        };
      }
    }

    console.log("Retrieved article:", {
      id: result._id,
      title: result.title,
      hasContentHtml: !!result.contentHtml,
      contentLength: result.contentHtml?.length || 0,
      status: result.status
    });

    return result;
  },
});

// Get article by slug
export const getArticleBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const article = await ctx.db
      .query("articles")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();

    if (!article) {
      console.log("Article not found by slug:", args.slug);
      return null;
    }

    // Validate article data
    if (!article.contentHtml) {
      console.warn("Article missing contentHtml (by slug):", args.slug, article._id);
    }

    // Get author info
    const author = await ctx.db.get(article.authorId);
    const profile = await ctx.db
      .query("profiles")
      .filter((q) => q.eq(q.field("userId"), article.authorId))
      .first();

    const result = {
      ...article,
      author: {
        id: author?._id,
        name: author?.name || profile?.name,
        username: profile?.username,
        avatar: profile?.avatar,
      },
    };

    console.log("Retrieved article by slug:", {
      slug: args.slug,
      id: result._id,
      title: result.title,
      hasContentHtml: !!result.contentHtml,
      contentLength: result.contentHtml?.length || 0,
      status: result.status
    });

    return result;
  },
});

// List articles for feed (only public articles)
export const listFeed = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit || 20;
    
    const articles = await ctx.db
      .query("articles")
      .withIndex("by_status", (q) => q.eq("status", "PUBLISHED"))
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
      .order("desc")
      .take(limit);

    // Get author info for each article
    const articlesWithAuthors = await Promise.all(
      articles.map(async (article) => {
        const author = await ctx.db.get(article.authorId);
        const profile = await ctx.db
          .query("profiles")
          .filter((q) => q.eq(q.field("userId"), article.authorId))
          .first();

        const coverImageUrl = article.coverImage
          ? (article.coverImage.startsWith("http")
              ? article.coverImage
              : await ctx.storage.getUrl(article.coverImage).catch(() => null))
          : null;
        const avatarUrl = profile?.avatar
          ? (profile.avatar.startsWith("http")
              ? profile.avatar
              : await ctx.storage.getUrl(profile.avatar).catch(() => null))
          : null;

        return {
          ...article,
          coverImageUrl,
          author: {
            id: author?._id,
            name: author?.name || profile?.name,
            username: profile?.username,
            avatar: avatarUrl,
          },
        };
      })
    );

    return articlesWithAuthors;
  },
});

// Get articles by author
export const getArticlesByAuthor = query({
  args: { authorId: v.id("users") },
  handler: async (ctx, args) => {
    const articles = await ctx.db
      .query("articles")
      .withIndex("by_author", (q) => q.eq("authorId", args.authorId))
      .filter((q) => q.eq(q.field("status"), "PUBLISHED"))
      .order("desc")
      .collect();

    return articles;
  },
});

// Set gating for an article
export const setGating = mutation({
  args: {
    articleId: v.id("articles"),
    isGated: v.boolean(),
    priceToken: v.optional(v.string()),
    priceAmount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const article = await ctx.db.get(args.articleId);
    if (!article) throw new Error("Article not found");
    if (article.authorId !== userId) throw new Error("Not authorized");

    await ctx.db.patch(args.articleId, {
      isGated: args.isGated,
      priceToken: args.priceToken,
      priceAmount: args.priceAmount,
      updatedAt: Date.now(),
    });

    return args.articleId;
  },
});

// Search articles
export const searchArticles = query({
  args: { query: v.string() },
  handler: async (ctx, args) => {
    const articles = await ctx.db
      .query("articles")
      .filter((q) => 
        q.and(
          q.eq(q.field("status"), "PUBLISHED"),
          q.or(
            q.eq(q.field("title"), args.query),
            q.eq(q.field("title"), args.query)
          )
        )
      )
      .take(20);

    // Get author info for each article
    const articlesWithAuthors = await Promise.all(
      articles.map(async (article) => {
        const author = await ctx.db.get(article.authorId);
        const profile = await ctx.db
          .query("profiles")
          .filter((q) => q.eq(q.field("userId"), article.authorId))
          .first();

        return {
          ...article,
          author: {
            id: author?._id,
            name: author?.name || profile?.name,
            username: profile?.username,
            avatar: profile?.avatar,
          },
        };
      })
    );

    return articlesWithAuthors;
  },
});

// Delete article (permanently remove from database)
export const deleteArticle = mutation({
  args: {
    articleId: v.id("articles")
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const article = await ctx.db.get(args.articleId);
    if (!article) {
      throw new Error("Article not found");
    }

    // Only the article author OR a user with delete_content permission can delete
    const canDelete =
      article.authorId === userId ||
      (await hasPermission(ctx, userId, "delete_content"));
    if (!canDelete) {
      throw new Error("Not authorized to delete this article");
    }

    // Get all related data that needs to be cleaned up
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_article", (q) => q.eq("articleId", args.articleId))
      .collect();

    const likes = await ctx.db
      .query("likes")
      .filter((q) => q.eq(q.field("articleId"), args.articleId))
      .collect();

    const bookmarks = await ctx.db
      .query("bookmarks")
      .filter((q) => q.eq(q.field("articleId"), args.articleId))
      .collect();

    const claps = await ctx.db
      .query("claps")
      .withIndex("by_article", (q) => q.eq("articleId", args.articleId))
      .collect();

    const reads = await ctx.db
      .query("reads")
      .withIndex("by_article", (q) => q.eq("articleId", args.articleId))
      .collect();

    const payments = await ctx.db
      .query("payments")
      .withIndex("by_content", (q) => q.eq("contentType", "article").eq("contentId", args.articleId))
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

    for (const clap of claps) {
      await ctx.db.delete(clap._id);
    }

    for (const read of reads) {
      await ctx.db.delete(read._id);
    }

    for (const payment of payments) {
      await ctx.db.delete(payment._id);
    }

    // Delete the article itself
    await ctx.db.delete(args.articleId);

    return { 
      success: true, 
      deletedComments: comments.length,
      deletedLikes: likes.length,
      deletedBookmarks: bookmarks.length,
      deletedClaps: claps.length,
      deletedReads: reads.length,
      deletedPayments: payments.length
    };
  }
});

// List articles created by current user
export const listMyArticles = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const limit = args.limit || 20;

    const articles = await ctx.db
      .query("articles")
      .withIndex("by_author", (q) => q.eq("authorId", userId))
      .order("desc")
      .take(limit);

    // Get author info for each article
    const articlesWithAuthors = await Promise.all(
      articles.map(async (article) => {
        const author = await ctx.db.get(article.authorId);
        const profile = await ctx.db
          .query("profiles")
          .filter((q) => q.eq(q.field("userId"), article.authorId))
          .first();

        return {
          ...article,
          author: {
            id: author?._id,
            name: author?.name || profile?.name,
            username: profile?.username,
            avatar: profile?.avatar,
          },
        };
      })
    );

    return articlesWithAuthors;
  },
});

// Get pending articles for current user
export const getMyPendingArticles = query({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const articles = await ctx.db
      .query("articles")
      .withIndex("by_author", (q) => q.eq("authorId", userId))
      .filter((q) => q.eq(q.field("approvalStatus"), "PENDING"))
      .order("desc")
      .collect();

    return articles;
  },
});

// Update article
export const updateArticle = mutation({
  args: {
    articleId: v.id("articles"),
    title: v.optional(v.string()),
    subtitle: v.optional(v.string()),
    contentHtml: v.optional(v.string()),
    coverImage: v.optional(v.string()),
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

    const article = await ctx.db.get(args.articleId);
    if (!article) throw new Error("Article not found");
    if (article.authorId !== userId) throw new Error("Not authorized");

    const patchData: any = { updatedAt: Date.now() };
    if (args.title !== undefined) patchData.title = args.title.trim();
    if (args.subtitle !== undefined) patchData.subtitle = args.subtitle?.trim();
    if (args.contentHtml !== undefined) patchData.contentHtml = args.contentHtml;
    if (args.coverImage !== undefined) patchData.coverImage = args.coverImage;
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

    await ctx.db.patch(args.articleId, patchData);
    return args.articleId;
  },
});

