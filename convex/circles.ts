import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { checkUserFeatureAccess } from "./tierPlans";

// Generate unique invite code
function generateInviteCode(): string {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

// Create a new circle
export const createCircle = mutation({
  args: {
    name: v.string(),
    description: v.string(),
    type: v.string(), // "PUBLIC" | "PRIVATE"
    accessType: v.string(), // "FREE" | "PAID"
    price: v.optional(v.number()),
    priceCurrency: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    maxMembers: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
    postingPermission: v.optional(v.string()), // "EVERYONE" | "ADMINS_ONLY"
    category: v.optional(v.string()),
    categoryIds: v.optional(v.array(v.id("categories"))),
    categories: v.optional(v.array(v.string())),
    subtitle: v.optional(v.string()),
    featuresOffered: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const circleAccess = await checkUserFeatureAccess(ctx, userId, "create_circles");
    if (!circleAccess.allowed) {
      throw new Error(
        `Your current plan (${circleAccess.tierName}) does not include creating circles. Please upgrade your tier plan.`
      );
    }

    // Validate inputs
    if (!args.name.trim()) {
      throw new Error("Circle name is required");
    }

    if (args.subtitle && args.subtitle.length > 60) {
      throw new Error("Subtitle cannot exceed 60 characters");
    }

    if (args.type !== "PUBLIC" && args.type !== "PRIVATE") {
      throw new Error("Invalid circle type");
    }

    if (args.accessType !== "FREE" && args.accessType !== "PAID") {
      throw new Error("Invalid access type");
    }

    if (args.accessType === "PAID") {
      if (!args.price || args.price <= 0) {
        throw new Error("Price must be greater than 0 for paid circles");
      }
      if (!args.priceCurrency) {
        throw new Error("Currency is required for paid circles");
      }
    }

    const postingPermission = args.postingPermission || "EVERYONE";
    if (postingPermission !== "EVERYONE" && postingPermission !== "ADMINS_ONLY") {
      throw new Error("Invalid posting permission");
    }

    // Check if circles require approval
    const settings = await ctx.db.query("moderationSettings").first();
    const requiresApproval = settings?.circlesRequireApproval ?? true;

    const now = Date.now();
    const inviteCode = args.type === "PRIVATE" ? generateInviteCode() : undefined;

    // Resolved single category for backward compatibility
    const fallbackCategory =
      args.category?.trim() ||
      (args.categories && args.categories[0] ? args.categories[0].trim() : undefined);

    // Create circle
    const circleId = await ctx.db.insert("circles", {
      name: args.name.trim(),
      description: args.description.trim(),
      creatorId: userId,
      type: args.type,
      accessType: args.accessType,
      price: args.price,
      priceCurrency: args.priceCurrency,
      coverImage: args.coverImage,
      category: fallbackCategory,
      categoryIds: args.categoryIds,
      categories: args.categories,
      subtitle: args.subtitle?.trim(),
      featuresOffered: args.featuresOffered || [],
      inviteCode,
      maxMembers: args.maxMembers,
      currentMembers: 1, // Creator is the first member
      tags: args.tags || [],
      isActive: requiresApproval ? false : true, // Only active if approved or not required
      postingPermission,
      // Moderation fields
      approvalStatus: requiresApproval ? "PENDING" : "NOT_REQUIRED",
      approvalRequestedAt: requiresApproval ? now : undefined,
      createdAt: now,
    });

    // Add creator as first member with CREATOR role
    await ctx.db.insert("circleMembers", {
      circleId,
      userId,
      role: "CREATOR",
      joinedAt: now,
      lastActiveAt: now,
      isActive: true,
    });

    // If approval is required, create approval record
    if (requiresApproval) {
      await ctx.db.insert("contentApprovals", {
        contentType: "circles",
        contentId: circleId,
        status: "PENDING",
        submittedBy: userId,
        createdAt: now,
      });
    }

    // Auto-create default sub-circles (Announcements + General)
    // Skip for consultation and referral circles
    const isConsultation = false; // Regular createCircle never creates consultation circles
    const isReferral = false; // Regular createCircle never creates referral circles
    if (!isConsultation && !isReferral) {
      // 1. Announcements sub-circle — admin-only posting
      const announcementsId = await ctx.db.insert("circles", {
        name: "Announcements",
        description: `Announcements for ${args.name.trim()}`,
        creatorId: userId,
        type: "PRIVATE",
        accessType: "FREE",
        currentMembers: 1,
        tags: [],
        isActive: requiresApproval ? false : true,
        postingPermission: "ADMINS_ONLY",
        approvalStatus: "NOT_REQUIRED",
        createdAt: now,
        // Sub-circle fields
        parentCircleId: circleId,
        isDefault: true,
        subCircleOrder: 0,
        subCircleType: "ANNOUNCEMENT",
      });

      // Add creator to Announcements
      await ctx.db.insert("circleMembers", {
        circleId: announcementsId,
        userId,
        role: "CREATOR",
        joinedAt: now,
        lastActiveAt: now,
        isActive: true,
      });

      // 2. General sub-circle — everyone can post, open by default
      const generalId = await ctx.db.insert("circles", {
        name: "General",
        description: `General discussion for ${args.name.trim()}`,
        creatorId: userId,
        type: "PUBLIC",
        accessType: "FREE",
        currentMembers: 1,
        tags: [],
        isActive: requiresApproval ? false : true,
        postingPermission: "EVERYONE",
        approvalStatus: "NOT_REQUIRED",
        createdAt: now,
        // Sub-circle fields
        parentCircleId: circleId,
        isDefault: true,
        subCircleOrder: 1,
        subCircleType: "GENERAL",
      });

      // Add creator to General
      await ctx.db.insert("circleMembers", {
        circleId: generalId,
        userId,
        role: "CREATOR",
        joinedAt: now,
        lastActiveAt: now,
        isActive: true,
      });
    }

    return { circleId, inviteCode, requiresApproval };
  },
});

// Get circle by ID
export const getCircleById = query({
  args: { circleId: v.id("circles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    
    const circle = await ctx.db.get(args.circleId);
    if (!circle) {
      return null;
    }

    // Check if user is a member
    let membership = null;
    if (userId) {
      membership = await ctx.db
        .query("circleMembers")
        .withIndex("by_circle_user", (q) => 
          q.eq("circleId", args.circleId).eq("userId", userId)
        )
        .first();
    }

    // For private circles, only show to members
    if (circle.type === "PRIVATE" && !membership) {
      return null;
    }

    // Get creator profile
    const creatorProfile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", circle.creatorId))
      .first();

    // Get creator's provider credentials and qualifications if available
    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", circle.creatorId))
      .first();

    const verifiedQuals = await ctx.db
      .query("providerQualifications")
      .withIndex("by_userId", (q) => q.eq("userId", circle.creatorId))
      .filter((q) => q.eq(q.field("isVerified"), true))
      .collect();

    const qualificationsList = verifiedQuals.map((q) => q.name);

    // Resolve cover image storage ID → public URL (safely handle direct HTTP URLs)
    const coverImageUrl = circle.coverImage
      ? circle.coverImage.startsWith("http")
        ? circle.coverImage
        : await ctx.storage.getUrl(circle.coverImage)
      : null;

    // Resolve creator avatar storage ID → public URL
    const avatarUrl = creatorProfile?.avatar
      ? creatorProfile.avatar.startsWith("http")
        ? creatorProfile.avatar
        : await ctx.storage.getUrl(creatorProfile.avatar)
      : null;

    // Resolve consultation triggering content (Ask feature)
    let consultationContent: {
      type: "article" | "reel" | "course" | "provider";
      id: string;
      title: string;
      subtitle?: string | null;
      username?: string | null;
      coverImage: string | null;
    } | null = null;
    if (circle.isConsultationCircle && (circle.consultationContentId || circle.consultationContentType === "provider")) {
      try {
        const cType = circle.consultationContentType || "article";
        if (cType === "article") {
          const doc = await ctx.db.get(circle.consultationContentId as any) as any;
          if (doc) {
            const img = doc.coverImage
              ? (doc.coverImage.startsWith("http") ? doc.coverImage : await ctx.storage.getUrl(doc.coverImage).catch(() => null))
              : null;
            consultationContent = {
              type: "article",
              id: doc._id,
              title: doc.title || "Article",
              coverImage: img,
            };
          }
        } else if (cType === "reel") {
          const doc = await ctx.db.get(circle.consultationContentId as any) as any;
          if (doc) {
            const rawThumb = doc.thumbnailUrl || doc.coverImage;
            const img = rawThumb
              ? (rawThumb.startsWith("http") ? rawThumb : await ctx.storage.getUrl(rawThumb).catch(() => null))
              : null;
            consultationContent = {
              type: "reel",
              id: doc._id,
              title: doc.caption || doc.title || "Pulse Video",
              coverImage: img,
            };
          }
        } else if (cType === "course") {
          const doc = await ctx.db.get(circle.consultationContentId as any) as any;
          if (doc) {
            const img = doc.coverImage
              ? (doc.coverImage.startsWith("http") ? doc.coverImage : await ctx.storage.getUrl(doc.coverImage).catch(() => null))
              : null;
            consultationContent = {
              type: "course",
              id: doc._id,
              title: doc.title || "Course",
              coverImage: img,
            };
          }
        } else if (cType === "provider") {
          const providerUserId = (circle.consultationContentId || circle.consultationExpertId) as Id<"users"> | undefined;
          if (providerUserId) {
            const providerProfile = await ctx.db
              .query("profiles")
              .withIndex("by_userId", (q) => q.eq("userId", providerUserId))
              .first();
            const providerSub = await ctx.db
              .query("bookingSubscribers")
              .withIndex("by_user", (q) => q.eq("userId", providerUserId))
              .first();
            const rawAvatar = providerProfile?.avatar;
            const img = rawAvatar
              ? (rawAvatar.startsWith("http") ? rawAvatar : await ctx.storage.getUrl(rawAvatar).catch(() => null))
              : null;
            consultationContent = {
              type: "provider",
              id: String(providerUserId),
              title: providerProfile?.name || providerProfile?.username || "Provider Profile",
              subtitle: providerSub?.specialization || providerSub?.jobTitle || (providerProfile?.username ? `@${providerProfile.username}` : null),
              username: providerProfile?.username ?? null,
              coverImage: img,
            };
          }
        }
      } catch {
        // Ignore invalid content ID
      }
    }

    // Resolve referral context (Referral 3-way Care Circle)
    let referralInfo: {
      id: string;
      title: string;
      status: string;
      healthNote?: string;
    } | null = null;
    if (circle.isReferralCircle && circle.referralId) {
      try {
        const refDoc = await ctx.db.get(circle.referralId);
        if (refDoc) {
          referralInfo = {
            id: refDoc._id,
            title: refDoc.title,
            status: refDoc.status,
            healthNote: refDoc.healthNote,
          };
        }
      } catch {
        // Ignore invalid referral ID
      }
    }

    return {
      ...circle,
      coverImage: coverImageUrl ?? circle.coverImage,
      coverImageUrl: coverImageUrl ?? undefined,
      creator: {
        id: circle.creatorId,
        name: creatorProfile?.name,
        username: creatorProfile?.username,
        avatar: avatarUrl ?? creatorProfile?.avatar,
        jobTitle: subscriber?.jobTitle || null,
        specialization: subscriber?.specialization || null,
        qualifications: qualificationsList,
        credentialsFormatted: qualificationsList.length > 0
          ? `${subscriber?.jobTitle ? subscriber.jobTitle + " · " : ""}${qualificationsList.join(", ")}`
          : subscriber?.jobTitle || null,
      },
      membership,
      isMember: !!membership,
      // Consultation & Referral context for circle-chat header cards
      consultationContent,
      isReferralCircle: circle.isReferralCircle ?? false,
      referralId: circle.referralId ?? null,
      referralInfo,
      canPost: membership && (
        circle.postingPermission === "EVERYONE" || 
        membership.role === "CREATOR" || 
        membership.role === "ADMIN" ||
        membership.role === "MODERATOR"
      ),
    };
  },
});

// Check if current user is a member of a circle
export const isCircleMember = query({
  args: { circleId: v.id("circles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;

    const membership = await ctx.db
      .query("circleMembers")
      .withIndex("by_circle_user", (q) =>
        q.eq("circleId", args.circleId).eq("userId", userId)
      )
      .filter((q) => q.eq(q.field("isActive"), true))
      .first();

    return Boolean(membership);
  },
});

// Browse public circles
export const getPublicCircles = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
    category: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    accessType: v.optional(v.string()), // "FREE" | "PAID"
    searchTerm: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 20;
    const offset = args.offset || 0;

    // Get current user so we can mark which circles they've joined
    const userId = await getAuthUserId(ctx);

    let query = ctx.db
      .query("circles")
      .withIndex("by_type", (q) => q.eq("type", "PUBLIC"))
      .filter((q) => q.eq(q.field("isActive"), true));

    let allCircles = await query.collect();

    // Filter by approval status - only show approved or not required
    // Exclude sub-circles from the Discover list
    allCircles = allCircles.filter(circle => 
      (circle.approvalStatus === "APPROVED" || 
      circle.approvalStatus === "NOT_REQUIRED" ||
      circle.approvalStatus === undefined) &&
      !circle.parentCircleId
    );

    // Apply categories filter (supports multi-category array or single category string)
    const targetCategories: string[] = [];
    if (args.categories && args.categories.length > 0) {
      targetCategories.push(...args.categories);
    } else if (args.category && args.category !== "ALL") {
      targetCategories.push(args.category);
    }

    if (targetCategories.length > 0) {
      const normalizedTargets = targetCategories.map((c) =>
        c.toUpperCase().replace(/[\s_-]+/g, "")
      );

      allCircles = allCircles.filter((circle) => {
        // 1. Check legacy single category
        if (circle.category) {
          const cCat = circle.category.toUpperCase().replace(/[\s_-]+/g, "");
          if (normalizedTargets.includes(cCat)) return true;
        }
        // 2. Check multi-category array
        if (circle.categories && Array.isArray(circle.categories)) {
          return circle.categories.some((catName: string) => {
            const nCat = catName.toUpperCase().replace(/[\s_-]+/g, "");
            return normalizedTargets.includes(nCat);
          });
        }
        return false;
      });
    }

    if (args.accessType) {
      allCircles = allCircles.filter(circle => circle.accessType === args.accessType);
    }

    if (args.tags && args.tags.length > 0) {
      allCircles = allCircles.filter(circle =>
        circle.tags && circle.tags.some(tag => args.tags!.includes(tag))
      );
    }

    if (args.searchTerm) {
      const searchLower = args.searchTerm.toLowerCase();
      allCircles = allCircles.filter(circle =>
        circle.name.toLowerCase().includes(searchLower) ||
        circle.description.toLowerCase().includes(searchLower) ||
        circle.subtitle?.toLowerCase().includes(searchLower) ||
        circle.category?.toLowerCase().includes(searchLower) ||
        circle.tags?.some(tag => tag.toLowerCase().includes(searchLower))
      );
    }

    const circles = allCircles.slice(offset, offset + limit);

    // Build a Set of circleIds the current user is an active member of,
    // so we can mark isMember on each browse result without N+1 per circle.
    const joinedCircleIds = new Set<string>();
    if (userId) {
      const memberships = await ctx.db
        .query("circleMembers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .filter((q) => q.eq(q.field("isActive"), true))
        .collect();
      memberships.forEach((m) => joinedCircleIds.add(m.circleId));
    }

    // Get creator info for each circle, resolve storage URLs, and attach isMember
    const circlesWithCreators = await Promise.all(
      circles.map(async (circle) => {
        const creatorProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", circle.creatorId))
          .first();

        const subscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", circle.creatorId))
          .first();

        // Resolve cover image storage ID → public URL
        const coverImageUrl = circle.coverImage
          ? circle.coverImage.startsWith("http")
            ? circle.coverImage
            : await ctx.storage.getUrl(circle.coverImage)
          : null;

        // Resolve creator avatar storage ID → public URL
        const avatarUrl = creatorProfile?.avatar
          ? await ctx.storage.getUrl(creatorProfile.avatar)
          : null;

        return {
          ...circle,
          coverImage: coverImageUrl ?? undefined,
          creator: {
            id: circle.creatorId,
            name: creatorProfile?.name,
            username: creatorProfile?.username,
            avatar: avatarUrl ?? creatorProfile?.avatar,
            jobTitle: subscriber?.jobTitle ?? null,
            specialization: subscriber?.specialization ?? null,
          },
          availableSpots: circle.maxMembers 
            ? circle.maxMembers - circle.currentMembers 
            : null,
          isMember: joinedCircleIds.has(circle._id),
        };
      })
    );

    return {
      circles: circlesWithCreators,
      hasMore: offset + limit < allCircles.length,
      total: allCircles.length,
    };
  },
});

// Helper: compute live active member count & up to 3 real member avatars for a circle
async function getCircleMemberPreview(ctx: any, circleId: any) {
  const activeMembers = await ctx.db
    .query("circleMembers")
    .withIndex("by_circle_active", (q: any) =>
      q.eq("circleId", circleId).eq("isActive", true)
    )
    .collect();

  const memberCount = activeMembers.length;

  // Resolve profiles for up to 8 members so we can prioritize ones with photos
  const sampleMembers = activeMembers.slice(0, 8);
  const resolved = await Promise.all(
    sampleMembers.map(async (m: any) => {
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_userId", (q: any) => q.eq("userId", m.userId))
        .first();
      const user = !profile?.name ? await ctx.db.get(m.userId) : null;
      const rawAvatar = profile?.avatar;
      const avatarUrl = rawAvatar
        ? rawAvatar.startsWith("http")
          ? rawAvatar
          : await ctx.storage.getUrl(rawAvatar).catch(() => null)
        : null;
      return {
        userId: m.userId,
        name: profile?.name || user?.name || profile?.username || null,
        avatar: avatarUrl ?? null,
      };
    })
  );

  // Put members with real photos first, then take up to 3
  resolved.sort((a, b) => (b.avatar ? 1 : 0) - (a.avatar ? 1 : 0));

  return {
    memberCount,
    memberAvatars: resolved.slice(0, 3),
  };
}

// Get public active circles that a specific user/provider is a member of
export const getCirclesByUserId = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const memberships = await ctx.db
      .query("circleMembers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();

    const circles = await Promise.all(
      memberships.map(async (membership) => {
        const circle = await ctx.db.get(membership.circleId);
        if (!circle) return null;
        if (!circle.isActive) return null;
        if (circle.parentCircleId) return null;
        if (circle.isConsultationCircle || circle.isReferralCircle) return null;

        const coverImageUrl = circle.coverImage
          ? circle.coverImage.startsWith("http")
            ? circle.coverImage
            : await ctx.storage.getUrl(circle.coverImage)
          : null;

        const creatorProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", circle.creatorId))
          .first();

        const creatorSubscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", circle.creatorId))
          .first();

        const creatorAvatarUrl = creatorProfile?.avatar
          ? creatorProfile.avatar.startsWith("http")
            ? creatorProfile.avatar
            : await ctx.storage.getUrl(creatorProfile.avatar).catch(() => null)
          : null;

        const memberPreview = await getCircleMemberPreview(ctx, circle._id);

        return {
          _id: circle._id,
          name: circle.name,
          subtitle: circle.subtitle,
          description: circle.description,
          category: circle.category,
          categories: circle.categories,
          currentMembers: memberPreview.memberCount,
          memberAvatars: memberPreview.memberAvatars,
          type: circle.type,
          accessType: circle.accessType,
          coverImage: coverImageUrl || undefined,
          coverImageUrl,
          role: membership.role,
          creator: {
            name: creatorProfile?.name ?? null,
            username: creatorProfile?.username ?? null,
            avatar: creatorAvatarUrl ?? null,
            jobTitle: creatorSubscriber?.jobTitle ?? null,
            specialization: creatorSubscriber?.specialization ?? null,
          },
        };
      })
    );

    return circles.filter((c): c is NonNullable<typeof c> => c !== null);
  },
});

// Get user's circles (circles they're a member of)
export const getMyCircles = query({
  args: {
    searchTerm: v.optional(v.string()),
    category: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    const memberships = await ctx.db
      .query("circleMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();

    const circles = await Promise.all(
      memberships.map(async (membership) => {
        const circle = await ctx.db.get(membership.circleId);
        if (!circle) return null;

        // Consultations live in their own dedicated Consultations screen (not My Circles)
        if (circle.isConsultationCircle === true) return null;

        // Always show referral circles to their members. For regular circles,
        // only show active ones (moderation approved & not deleted).
        const isSpecialCircle = circle.isReferralCircle === true;
        if (!circle.isActive && !isSpecialCircle) return null;

        // Hide sub-circles from the top-level "My Circles" list
        // They are only shown inside their parent circle's detail screen
        if (circle.parentCircleId) return null;

        const creatorProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", circle.creatorId))
          .first();

        const subscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", circle.creatorId))
          .first();

        // Resolve cover image storage ID → public URL (safely handle direct HTTP URLs)
        const coverImageUrl = circle.coverImage
          ? circle.coverImage.startsWith("http")
            ? circle.coverImage
            : await ctx.storage.getUrl(circle.coverImage)
          : null;

        // Resolve creator avatar storage ID → public URL
        const avatarUrl = creatorProfile?.avatar
          ? creatorProfile.avatar.startsWith("http")
            ? creatorProfile.avatar
            : await ctx.storage.getUrl(creatorProfile.avatar)
          : null;

        // Get unread message count
        const lastMessage = await ctx.db
          .query("circleMessages")
          .withIndex("by_circle_created", (q) => q.eq("circleId", circle._id))
          .order("desc")
          .first();

        const memberPreview = await getCircleMemberPreview(ctx, circle._id);

        return {
          ...circle,
          currentMembers: memberPreview.memberCount,
          memberAvatars: memberPreview.memberAvatars,
          coverImage: coverImageUrl ?? undefined,
          creator: {
            id: circle.creatorId,
            name: creatorProfile?.name,
            username: creatorProfile?.username,
            avatar: avatarUrl ?? creatorProfile?.avatar,
            jobTitle: subscriber?.jobTitle ?? null,
            specialization: subscriber?.specialization ?? null,
          },
          membership,
          lastMessage,
          // Referral circle context — passed through so circle cards can badge
          // and deep-link back to the originating referral
          isReferralCircle: circle.isReferralCircle ?? false,
          referralId: circle.referralId ?? null,
          // Consultation circle context — so the list can navigate directly to chat
          isConsultationCircle: circle.isConsultationCircle ?? false,
          consultationPaid: circle.consultationPaid ?? false,
          consultationFee: circle.consultationFee,
          consultationCurrency: circle.consultationCurrency,
          canPost: membership && (
            circle.postingPermission === "EVERYONE" || 
            membership.role === "CREATOR" || 
            membership.role === "ADMIN" ||
            membership.role === "MODERATOR"
          ),
        };
      })
    );

    let resultList = circles.filter(Boolean);

    // Apply categories filter
    const targetCategories: string[] = [];
    if (args?.categories && args.categories.length > 0) {
      targetCategories.push(...args.categories);
    } else if (args?.category && args.category !== "ALL") {
      targetCategories.push(args.category);
    }

    if (targetCategories.length > 0) {
      const normalizedTargets = targetCategories.map((c) =>
        c.toUpperCase().replace(/[\s_-]+/g, "")
      );
      resultList = resultList.filter((circle: any) => {
        if (circle.category) {
          const cCat = circle.category.toUpperCase().replace(/[\s_-]+/g, "");
          if (normalizedTargets.includes(cCat)) return true;
        }
        if (circle.categories && Array.isArray(circle.categories)) {
          return circle.categories.some((catName: string) => {
            const nCat = catName.toUpperCase().replace(/[\s_-]+/g, "");
            return normalizedTargets.includes(nCat);
          });
        }
        return false;
      });
    }

    // Apply optional searchTerm filtering
    if (args?.searchTerm && args.searchTerm.trim()) {
      const term = args.searchTerm.trim().toLowerCase();
      resultList = resultList.filter((circle: any) => {
        const nameMatch = circle.name?.toLowerCase().includes(term);
        const descMatch = circle.description?.toLowerCase().includes(term);
        const subtitleMatch = circle.subtitle?.toLowerCase().includes(term);
        const tagMatch = circle.tags?.some((t: string) => t.toLowerCase().includes(term));
        return nameMatch || descMatch || subtitleMatch || tagMatch;
      });
    }

    // Sort: most recent activity first (last message, or joinedAt as fallback)
    const sorted = resultList.sort((a: any, b: any) => {
      const aTime = a.lastMessage?.createdAt ?? a.membership?.joinedAt ?? a.createdAt ?? 0;
      const bTime = b.lastMessage?.createdAt ?? b.membership?.joinedAt ?? b.createdAt ?? 0;
      return bTime - aTime;
    });

    return sorted;
  },
});

// Search user's circles (circles they're a member of) with a query term
export const searchMyCircles = query({
  args: {
    searchTerm: v.optional(v.string()),
    category: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    const memberships = await ctx.db
      .query("circleMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();

    const circles = await Promise.all(
      memberships.map(async (membership) => {
        const circle = await ctx.db.get(membership.circleId);
        if (!circle) return null;

        // Exclude private consultation circles from public user circle lists
        if (circle.isConsultationCircle === true) return null;

        const isSpecialCircle = circle.isReferralCircle === true;
        if (!circle.isActive && !isSpecialCircle) return null;

        if (circle.parentCircleId) return null;

        const creatorProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", circle.creatorId))
          .first();

        const subscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", circle.creatorId))
          .first();

        // Resolve cover image storage ID → public URL (safely handle direct HTTP URLs)
        const coverImageUrl = circle.coverImage
          ? circle.coverImage.startsWith("http")
            ? circle.coverImage
            : await ctx.storage.getUrl(circle.coverImage)
          : null;

        // Resolve creator avatar storage ID → public URL
        const avatarUrl = creatorProfile?.avatar
          ? creatorProfile.avatar.startsWith("http")
            ? creatorProfile.avatar
            : await ctx.storage.getUrl(creatorProfile.avatar)
          : null;

        const lastMessage = await ctx.db
          .query("circleMessages")
          .withIndex("by_circle_created", (q) => q.eq("circleId", circle._id))
          .order("desc")
          .first();

        return {
          ...circle,
          coverImage: coverImageUrl ?? undefined,
          creator: {
            id: circle.creatorId,
            name: creatorProfile?.name,
            username: creatorProfile?.username,
            avatar: avatarUrl ?? creatorProfile?.avatar,
            jobTitle: subscriber?.jobTitle ?? null,
            specialization: subscriber?.specialization ?? null,
          },
          membership,
          lastMessage,
          isReferralCircle: circle.isReferralCircle ?? false,
          referralId: circle.referralId ?? null,
          isConsultationCircle: circle.isConsultationCircle ?? false,
          consultationPaid: circle.consultationPaid ?? false,
          consultationFee: circle.consultationFee,
          consultationCurrency: circle.consultationCurrency,
          canPost: membership && (
            circle.postingPermission === "EVERYONE" || 
            membership.role === "CREATOR" || 
            membership.role === "ADMIN" ||
            membership.role === "MODERATOR"
          ),
        };
      })
    );

    let resultList = circles.filter(Boolean);

    // Apply category filtering
    const targetCategories: string[] = [];
    if (args?.categories && args.categories.length > 0) {
      targetCategories.push(...args.categories);
    } else if (args?.category && args.category !== "ALL") {
      targetCategories.push(args.category);
    }

    if (targetCategories.length > 0) {
      const normalizedTargets = targetCategories.map((c) =>
        c.toUpperCase().replace(/[\s_-]+/g, "")
      );
      resultList = resultList.filter((circle: any) => {
        if (circle.category) {
          const cCat = circle.category.toUpperCase().replace(/[\s_-]+/g, "");
          if (normalizedTargets.includes(cCat)) return true;
        }
        if (circle.categories && Array.isArray(circle.categories)) {
          return circle.categories.some((catName: string) => {
            const nCat = catName.toUpperCase().replace(/[\s_-]+/g, "");
            return normalizedTargets.includes(nCat);
          });
        }
        return false;
      });
    }

    if (args.searchTerm && args.searchTerm.trim().length > 0) {
      const term = args.searchTerm.toLowerCase().trim();
      resultList = resultList.filter((c: any) =>
        c.name?.toLowerCase().includes(term) ||
        c.description?.toLowerCase().includes(term) ||
        c.subtitle?.toLowerCase().includes(term) ||
        c.category?.toLowerCase().includes(term) ||
        c.categories?.some((cat: string) => cat.toLowerCase().includes(term)) ||
        c.tags?.some((t: string) => t.toLowerCase().includes(term))
      );
    }

    const sorted = resultList.sort((a: any, b: any) => {
      const aTime = a.lastMessage?.createdAt ?? a.membership?.joinedAt ?? a.createdAt ?? 0;
      const bTime = b.lastMessage?.createdAt ?? b.membership?.joinedAt ?? b.createdAt ?? 0;
      return bTime - aTime;
    });

    return sorted;
  },
});

// Update circle
export const updateCircle = mutation({
  args: {
    circleId: v.id("circles"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    category: v.optional(v.string()),
    categoryIds: v.optional(v.array(v.id("categories"))),
    categories: v.optional(v.array(v.string())),
    subtitle: v.optional(v.string()),
    featuresOffered: v.optional(v.array(v.string())),
    maxMembers: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
    postingPermission: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const circle = await ctx.db.get(args.circleId);
    if (!circle) {
      throw new Error("Circle not found");
    }

    // Check if user is creator or admin
    const membership = await ctx.db
      .query("circleMembers")
      .withIndex("by_circle_user", (q) => 
        q.eq("circleId", args.circleId).eq("userId", userId)
      )
      .first();

    if (!membership || (membership.role !== "CREATOR" && membership.role !== "ADMIN")) {
      throw new Error("Only circle creator or admins can update circle settings");
    }

    const updateData: any = {
      updatedAt: Date.now(),
    };

    if (args.name !== undefined) updateData.name = args.name.trim();
    if (args.description !== undefined) updateData.description = args.description.trim();
    if (args.coverImage !== undefined) updateData.coverImage = args.coverImage;
    if (args.category !== undefined) updateData.category = args.category?.trim();
    if (args.categoryIds !== undefined) updateData.categoryIds = args.categoryIds;
    if (args.categories !== undefined) {
      updateData.categories = args.categories;
      if (!args.category && args.categories.length > 0) {
        updateData.category = args.categories[0];
      }
    }
    if (args.subtitle !== undefined) {
      if (args.subtitle && args.subtitle.length > 60) {
        throw new Error("Subtitle cannot exceed 60 characters");
      }
      updateData.subtitle = args.subtitle ? args.subtitle.trim() : undefined;
    }
    if (args.featuresOffered !== undefined) updateData.featuresOffered = args.featuresOffered;
    if (args.maxMembers !== undefined) {
      if (args.maxMembers < circle.currentMembers) {
        throw new Error("Cannot set max members below current member count");
      }
      updateData.maxMembers = args.maxMembers;
    }
    if (args.tags !== undefined) updateData.tags = args.tags;
    if (args.postingPermission !== undefined) {
      if (args.postingPermission !== "EVERYONE" && args.postingPermission !== "ADMINS_ONLY") {
        throw new Error("Invalid posting permission");
      }
      updateData.postingPermission = args.postingPermission;
    }

    await ctx.db.patch(args.circleId, updateData);

    return args.circleId;
  },
});

// Delete/deactivate circle
export const deleteCircle = mutation({
  args: { circleId: v.id("circles") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const circle = await ctx.db.get(args.circleId);
    if (!circle) {
      throw new Error("Circle not found");
    }

    // Only creator can delete
    if (circle.creatorId !== userId) {
      throw new Error("Only circle creator can delete the circle");
    }

    // Soft delete - deactivate instead of removing
    await ctx.db.patch(args.circleId, {
      isActive: false,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// Join public circle
export const joinCircle = mutation({
  args: {
    circleId: v.id("circles"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const circle = await ctx.db.get(args.circleId);
    if (!circle || !circle.isActive) {
      throw new Error("Circle not found or inactive");
    }

    // Only public circles can be joined directly
    if (circle.type === "PRIVATE") {
      throw new Error("This is a private circle. You need an invite code to join.");
    }

    // Check if already a member
    const existingMembership = await ctx.db
      .query("circleMembers")
      .withIndex("by_circle_user", (q) => 
        q.eq("circleId", args.circleId).eq("userId", userId)
      )
      .first();

    if (existingMembership) {
      if (existingMembership.isActive) {
        throw new Error("You are already a member of this circle");
      } else {
        // Reactivate membership
        await ctx.db.patch(existingMembership._id, {
          isActive: true,
          joinedAt: Date.now(),
        });
        return { circleId: args.circleId, message: "Rejoined circle successfully" };
      }
    }

    // Check max members
    if (circle.maxMembers && circle.currentMembers >= circle.maxMembers) {
      throw new Error("Circle is full");
    }

    // For paid circles, check if payment was made (simplified for now)
    if (circle.accessType === "PAID") {
      // TODO: Integrate with payment system
      // For now, we'll allow joining but this should be gated by payment
    }

    const now = Date.now();

    // Add member
    await ctx.db.insert("circleMembers", {
      circleId: args.circleId,
      userId,
      role: "MEMBER",
      joinedAt: now,
      lastActiveAt: now,
      isActive: true,
    });

    // Track circle join and update interests
    await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackCircleJoinAndUpdateInterests, {
      userId,
      circleId: args.circleId,
    });

    // Update member count
    await ctx.db.patch(args.circleId, {
      currentMembers: circle.currentMembers + 1,
      updatedAt: now,
    });

    // Auto-add to default sub-circles (Announcements + General)
    // Only if this is a parent circle (not itself a sub-circle)
    if (!circle.parentCircleId) {
      const defaultSubCircles = await ctx.db
        .query("circles")
        .withIndex("by_parent", (q) => q.eq("parentCircleId", args.circleId))
        .filter((q) => q.eq(q.field("isDefault"), true))
        .collect();

      for (const subCircle of defaultSubCircles) {
        // Check not already a member
        const existingSub = await ctx.db
          .query("circleMembers")
          .withIndex("by_circle_user", (q) =>
            q.eq("circleId", subCircle._id).eq("userId", userId)
          )
          .first();

        if (!existingSub) {
          await ctx.db.insert("circleMembers", {
            circleId: subCircle._id,
            userId,
            role: "MEMBER",
            joinedAt: now,
            lastActiveAt: now,
            isActive: true,
          });

          // Update sub-circle member count
          await ctx.db.patch(subCircle._id, {
            currentMembers: subCircle.currentMembers + 1,
            updatedAt: now,
          });
        }
      }
    }

    return { circleId: args.circleId, message: "Joined circle successfully" };
  },
});

// Join circle by invite code
export const joinCircleByInviteCode = mutation({
  args: {
    inviteCode: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    // Find circle by invite code
    const circle = await ctx.db
      .query("circles")
      .withIndex("by_invite_code", (q) => q.eq("inviteCode", args.inviteCode))
      .first();

    if (!circle || !circle.isActive) {
      throw new Error("Invalid invite code");
    }

    // Check if already a member
    const existingMembership = await ctx.db
      .query("circleMembers")
      .withIndex("by_circle_user", (q) => 
        q.eq("circleId", circle._id).eq("userId", userId)
      )
      .first();

    if (existingMembership) {
      if (existingMembership.isActive) {
        throw new Error("You are already a member of this circle");
      } else {
        // Reactivate membership
        await ctx.db.patch(existingMembership._id, {
          isActive: true,
          joinedAt: Date.now(),
        });
        return { circleId: circle._id, message: "Rejoined circle successfully" };
      }
    }

    // Check max members
    if (circle.maxMembers && circle.currentMembers >= circle.maxMembers) {
      throw new Error("Circle is full");
    }

    const now = Date.now();

    // Add member
    await ctx.db.insert("circleMembers", {
      circleId: circle._id,
      userId,
      role: "MEMBER",
      joinedAt: now,
      lastActiveAt: now,
      isActive: true,
    });

    // Track circle join and update interests
    await ctx.scheduler.runAfter(0, internal.userInterestTracking.trackCircleJoinAndUpdateInterests, {
      userId,
      circleId: circle._id,
    });

    // Update member count
    await ctx.db.patch(circle._id, {
      currentMembers: circle.currentMembers + 1,
      updatedAt: now,
    });

    return { circleId: circle._id, message: "Joined circle successfully" };
  },
});

// Get pending circles for current user
export const getMyPendingCircles = query({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const circles = await ctx.db
      .query("circles")
      .withIndex("by_creator", (q) => q.eq("creatorId", userId))
      .filter((q) => q.eq(q.field("approvalStatus"), "PENDING"))
      .collect();

    return circles;
  },
});

// Get posts (Articles + Pulses/Reels) linked to a circle
export const getCirclePosts = query({
  args: {
    circleId: v.id("circles"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    const limit = args.limit || 20;
    const circle = await ctx.db.get(args.circleId);

    // 1. Fetch published articles created for this circle
    const articles = await ctx.db
      .query("articles")
      .withIndex("by_circle", (q) => q.eq("circleId", args.circleId))
      .filter((q) => q.eq(q.field("status"), "PUBLISHED"))
      .order("desc")
      .take(limit);

    // 2. Fetch pulses (reels) created for this circle
    const reels = await ctx.db
      .query("reels")
      .withIndex("by_circle", (q) => q.eq("circleId", args.circleId))
      .order("desc")
      .take(limit);

    // 3. Process articles
    const processedArticles = await Promise.all(
      articles.map(async (article) => {
        const authorProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", article.authorId))
          .first();

        const authorSubscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", article.authorId))
          .first();

        const coverImageUrl = article.coverImage
          ? article.coverImage.startsWith("http")
            ? article.coverImage
            : await ctx.storage.getUrl(article.coverImage)
          : null;

        const avatarUrl = authorProfile?.avatar
          ? authorProfile.avatar.startsWith("http")
            ? authorProfile.avatar
            : await ctx.storage.getUrl(authorProfile.avatar)
          : null;

        // Likes count
        const likes = await ctx.db
          .query("likes")
          .withIndex("by_user_article")
          .filter((q) => q.eq(q.field("articleId"), article._id))
          .collect();

        // Comments count
        const comments = await ctx.db
          .query("comments")
          .withIndex("by_article", (q) => q.eq("articleId", article._id))
          .collect();

        const isLiked = userId
          ? likes.some((l) => l.userId === userId)
          : false;

        let isFollowing = false;
        if (userId && article.authorId !== userId) {
          const followRecord = await ctx.db
            .query("follows")
            .withIndex("by_follower", (q) =>
              q.eq("followerId", userId)
            )
            .filter((q) => q.eq(q.field("followingId"), article.authorId))
            .first();
          isFollowing = !!followRecord;
        }

        // Plain text snippet from contentHtml
        const plainText = (article.contentHtml || "")
          .replace(/<[^>]*>/g, " ")
          .replace(/\s+/g, " ")
          .trim();

        return {
          _id: article._id,
          contentType: "article" as const,
          title: article.title,
          subtitle: article.subtitle,
          contentSnippet: plainText || article.subtitle || article.title,
          contentHtml: article.contentHtml,
          coverImage: coverImageUrl || undefined,
          coverImageUrl: coverImageUrl || undefined,
          readTimeMin: article.readTimeMin,
          tags: article.tags,
          isGated: article.isGated,
          priceAmount: article.priceAmount,
          priceToken: article.priceToken,
          circleId: article.circleId,
          circleInfo: circle
            ? {
                circleId: circle._id,
                circleName: circle.name,
                coverImage: circle.coverImage,
              }
            : null,
          createdAt: article.createdAt,
          authorId: article.authorId,
          author: {
            id: article.authorId,
            name: authorProfile?.name || authorProfile?.username || "Health Expert",
            username: authorProfile?.username,
            avatar: avatarUrl || undefined,
            jobTitle: authorSubscriber?.jobTitle || null,
            specialization: authorSubscriber?.specialization || null,
          },
          likesCount: likes.length,
          commentsCount: comments.length,
          isLiked,
          isFollowing,
        };
      })
    );

    // 4. Process pulses/reels
    const processedReels = await Promise.all(
      reels.map(async (reel) => {
        const authorProfile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", reel.authorId))
          .first();

        const authorSubscriber = await ctx.db
          .query("bookingSubscribers")
          .withIndex("by_user", (q) => q.eq("userId", reel.authorId))
          .first();

        const posterUrl = reel.poster
          ? reel.poster.startsWith("http")
            ? reel.poster
            : await ctx.storage.getUrl(reel.poster)
          : null;

        const videoUrl = reel.video
          ? reel.video.startsWith("http")
            ? reel.video
            : await ctx.storage.getUrl(reel.video)
          : null;

        const avatarUrl = authorProfile?.avatar
          ? authorProfile.avatar.startsWith("http")
            ? authorProfile.avatar
            : await ctx.storage.getUrl(authorProfile.avatar)
          : null;

        // Likes count
        const likes = await ctx.db
          .query("likes")
          .withIndex("by_user_reel")
          .filter((q) => q.eq(q.field("reelId"), reel._id))
          .collect();

        // Comments count
        const comments = await ctx.db
          .query("comments")
          .withIndex("by_reel", (q) => q.eq("reelId", reel._id))
          .collect();

        const isLiked = userId
          ? likes.some((l) => l.userId === userId)
          : false;

        let isFollowing = false;
        if (userId && reel.authorId !== userId) {
          const followRecord = await ctx.db
            .query("follows")
            .withIndex("by_follower", (q) =>
              q.eq("followerId", userId)
            )
            .filter((q) => q.eq(q.field("followingId"), reel.authorId))
            .first();
          isFollowing = !!followRecord;
        }

        return {
          _id: reel._id,
          contentType: "reel" as const,
          caption: reel.caption,
          title: reel.caption ? reel.caption.slice(0, 50) : "Pulse",
          contentSnippet: reel.caption || "Pulse video",
          poster: posterUrl || undefined,
          posterUrl: posterUrl || undefined,
          videoUrl: videoUrl || undefined,
          coverImage: posterUrl || undefined,
          coverImageUrl: posterUrl || undefined,
          durationS: reel.durationS,
          tags: reel.tags,
          isGated: reel.isGated,
          priceAmount: reel.priceAmount,
          priceToken: reel.priceToken,
          circleId: reel.circleId,
          circleInfo: circle
            ? {
                circleId: circle._id,
                circleName: circle.name,
                coverImage: circle.coverImage,
              }
            : null,
          createdAt: reel.createdAt,
          authorId: reel.authorId,
          author: {
            id: reel.authorId,
            name: authorProfile?.name || authorProfile?.username || "Health Expert",
            username: authorProfile?.username,
            avatar: avatarUrl || undefined,
            jobTitle: authorSubscriber?.jobTitle || null,
            specialization: authorSubscriber?.specialization || null,
          },
          likesCount: likes.length,
          commentsCount: comments.length,
          isLiked,
          isFollowing,
        };
      })
    );

    // 5. Combine and sort by createdAt descending
    const combined = [...processedArticles, ...processedReels];
    combined.sort((a, b) => b.createdAt - a.createdAt);

    return combined.slice(0, limit);
  },
});

/**
 * In-circle content search (Section 2C - Gap Analysis)
 * Searches messages, posts, and resources within a specific circle.
 */
export const searchCircleContent = query({
  args: {
    circleId: v.id("circles"),
    searchTerm: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const term = args.searchTerm.trim().toLowerCase();
    if (!term) return { messages: [], posts: [], resources: [] };
    const limit = args.limit || 20;

    // 1. Search messages
    const messages = await ctx.db
      .query("circleMessages")
      .withIndex("by_circle", (q) => q.eq("circleId", args.circleId))
      .filter((q) => q.neq(q.field("isDeleted"), true))
      .collect();

    const matchingMessages = messages
      .filter((m) => m.content?.toLowerCase().includes(term))
      .slice(0, limit);

    // 2. Search resources
    const resources = await ctx.db
      .query("circleResources")
      .withIndex("by_circle_active", (q) => q.eq("circleId", args.circleId).eq("isActive", true))
      .collect();

    const matchingResources = resources
      .filter(
        (r) =>
          r.title?.toLowerCase().includes(term) ||
          r.description?.toLowerCase().includes(term) ||
          r.fileName?.toLowerCase().includes(term)
      )
      .slice(0, limit);

    // 3. Search circle articles
    const articles = await ctx.db
      .query("articles")
      .withIndex("by_circle", (q) => q.eq("circleId", args.circleId))
      .collect();

    const matchingArticles = articles
      .filter(
        (a) =>
          a.title?.toLowerCase().includes(term) ||
          a.subtitle?.toLowerCase().includes(term) ||
          a.tags?.some((t) => t.toLowerCase().includes(term))
      )
      .slice(0, limit);

    return {
      messages: matchingMessages,
      resources: matchingResources,
      posts: matchingArticles,
    };
  },
});
