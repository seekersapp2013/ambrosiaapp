import { v } from "convex/values";
import { query } from "./_generated/server";

// ── Top 5 active contributors in a circle ──────────────────────────────────────
export const getTopContributors = query({
  args: {
    circleId: v.id("circles"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 5;

    // Fetch active messages for this circle
    const messages = await ctx.db
      .query("circleMessages")
      .withIndex("by_circle", (q) => q.eq("circleId", args.circleId))
      .filter((q) => q.neq(q.field("isDeleted"), true))
      .collect();

    // Group and count by senderId
    const messageCounts: Record<string, number> = {};
    for (const msg of messages) {
      messageCounts[msg.senderId] = (messageCounts[msg.senderId] || 0) + 1;
    }

    // Sort sender IDs by message count descending
    const sortedUserIds = Object.keys(messageCounts)
      .sort((a, b) => messageCounts[b] - messageCounts[a])
      .slice(0, limit);

    // Enrich with profile and provider info
    const contributors = await Promise.all(
      sortedUserIds.map(async (userId) => {
        const profile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", userId as any))
          .first();

        const subscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", userId as any))
          .first();

        const avatarUrl = profile?.avatar
          ? await ctx.storage.getUrl(profile.avatar)
          : null;

        return {
          userId,
          name: profile?.name || profile?.username || "Member",
          username: profile?.username,
          avatar: avatarUrl,
          jobTitle: subscriber?.jobTitle || null,
          specialization: subscriber?.specialization || null,
          messageCount: messageCounts[userId],
        };
      })
    );

    return contributors;
  },
});

// ── Circle-level aggregate stats (total likes + total comments) ───────────────
export const getCircleStats = query({
  args: {
    circleId: v.id("circles"),
  },
  handler: async (ctx, args) => {
    const messages = await ctx.db
      .query("circleMessages")
      .withIndex("by_circle", (q) => q.eq("circleId", args.circleId))
      .filter((q) => q.neq(q.field("isDeleted"), true))
      .collect();

    let totalReactions = 0;
    for (const msg of messages) {
      const reactions = await ctx.db
        .query("circleMessageReactions")
        .withIndex("by_message", (q) => q.eq("messageId", msg._id))
        .collect();
      totalReactions += reactions.length;
    }

    return {
      totalComments: messages.length,
      totalLikes: totalReactions,
    };
  },
});
