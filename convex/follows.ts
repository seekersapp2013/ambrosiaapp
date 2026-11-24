import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";

// Follow/Unfollow a user
export const followUser = mutation({
  args: { followingId: v.id("users") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    console.log('Follow mutation called:', { userId, followingId: args.followingId });

    if (userId === args.followingId) {
      throw new Error("Cannot follow yourself");
    }

    // Check if already following
    const existingFollow = await ctx.db
      .query("follows")
      .withIndex("by_follower", (q) => q.eq("followerId", userId))
      .filter((q) => q.eq(q.field("followingId"), args.followingId))
      .first();

    console.log('Existing follow:', existingFollow);

    if (existingFollow) {
      // Unfollow
      await ctx.db.delete(existingFollow._id);
      console.log('Unfollowed user');
      return { following: false };
    } else {
      // Follow
      const followId = await ctx.db.insert("follows", {
        followerId: userId,
        followingId: args.followingId,
        createdAt: Date.now(),
      });
      console.log('Followed user, follow ID:', followId);

      // Track follow and update interests
      await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackFollowAndUpdateInterests, {
        userId,
        followingId: args.followingId,
      });

      // Trigger notification for the followed user
      await ctx.runMutation(internal.notifications.createNotificationEvent, {
        type: 'NEW_FOLLOWER',
        recipientUserId: args.followingId,
        actorUserId: userId,
      });

      return { following: true };
    }
  },
});

// Helper to enrich a followed/follower user with profile + provider metadata
async function resolveFollowUserSummary(
  ctx: any,
  targetUserId: any,
  followedAt: number
) {
  const user = await ctx.db.get(targetUserId);
  if (!user) return null;

  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_userId", (q: any) => q.eq("userId", targetUserId))
    .first();

  const subscriber = await ctx.db
    .query("bookingSubscribers")
    .withIndex("by_user", (q: any) => q.eq("userId", targetUserId))
    .first();

  const rawAvatar = profile?.avatar;
  const avatarUrl = rawAvatar
    ? rawAvatar.startsWith("http")
      ? rawAvatar
      : await ctx.storage.getUrl(rawAvatar).catch(() => null)
    : null;

  return {
    id: user._id,
    name: profile?.name || user.name || profile?.username || "Ambrosia User",
    username: profile?.username ?? null,
    avatar: avatarUrl,
    followedAt,
    isProvider: Boolean(subscriber),
    isCertified: Boolean(subscriber),
    jobTitle: subscriber?.jobTitle ?? null,
    specialization: subscriber?.specialization ?? null,
    practiceLocation:
      (subscriber as any)?.practiceLocation ?? profile?.detectedCountry ?? null,
    rating: (subscriber as any)?.averageRating ?? (subscriber ? 5 : null),
  };
}

// Get followers of a user
export const getFollowers = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const follows = await ctx.db
      .query("follows")
      .withIndex("by_following", (q) => q.eq("followingId", args.userId))
      .collect();

    const followers = await Promise.all(
      follows.map((follow) =>
        resolveFollowUserSummary(ctx, follow.followerId, follow.createdAt)
      )
    );

    return followers.filter((f): f is NonNullable<typeof f> => f !== null);
  },
});

// Get users that a user is following
export const getFollowing = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const follows = await ctx.db
      .query("follows")
      .withIndex("by_follower", (q) => q.eq("followerId", args.userId))
      .collect();

    const following = await Promise.all(
      follows.map((follow) =>
        resolveFollowUserSummary(ctx, follow.followingId, follow.createdAt)
      )
    );

    return following.filter((f): f is NonNullable<typeof f> => f !== null);
  },
});

// Get follow counts for a user
export const getFollowCounts = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const followersCount = await ctx.db
      .query("follows")
      .withIndex("by_following", (q) => q.eq("followingId", args.userId))
      .collect()
      .then(follows => follows.length);

    const followingCount = await ctx.db
      .query("follows")
      .withIndex("by_follower", (q) => q.eq("followerId", args.userId))
      .collect()
      .then(follows => follows.length);

    return {
      followers: followersCount,
      following: followingCount,
    };
  },
});

// Check if current user is following another user
export const isFollowing = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const currentUserId = await getAuthUserId(ctx);
    if (!currentUserId) return false;

    const follow = await ctx.db
      .query("follows")
      .withIndex("by_follower", (q) => q.eq("followerId", currentUserId))
      .filter((q) => q.eq(q.field("followingId"), args.userId))
      .first();

    return !!follow;
  },
});