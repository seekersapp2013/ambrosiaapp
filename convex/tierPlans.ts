import { v } from "convex/values";
import {
  query,
  mutation,
  internalQuery,
  internalMutation,
  QueryCtx,
  MutationCtx,
} from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { isAdmin } from "./moderationHelpers";
import {
  ALL_FEATURE_KEYS,
  BillingCycle,
  addBillingPeriod,
} from "./tierPlansConstants";

const billingCycleValidator = v.union(
  v.literal("daily"),
  v.literal("weekly"),
  v.literal("monthly"),
  v.literal("yearly"),
  v.literal("none")
);

// ============================================================================
// SHARED SERVER HELPERS
// ============================================================================

/**
 * Resolves the effective subscription tier for a user.
 * - If the user has an active, non-expired paid/free subscription, returns that tier.
 * - Otherwise returns the admin-configured default free tier (`isDefault === true`).
 * - If no tiers exist in the database at all, returns null (permissive fallback).
 */
export async function getUserEffectiveTier(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">
): Promise<{
  tier: Doc<"subscriptionTiers"> | null;
  subscription: Doc<"userTierSubscriptions"> | null;
}> {
  const now = Date.now();

  const subs = await ctx.db
    .query("userTierSubscriptions")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();

  const activeSub = subs.find(
    (s) =>
      s.status === "active" &&
      (s.billingCycle === "none" || s.currentPeriodEnd > now)
  );

  if (activeSub) {
    const tier = await ctx.db.get(activeSub.tierId);
    if (tier && tier.isActive) {
      return { tier, subscription: activeSub };
    }
  }

  // Fall back to default free tier
  const activeTiers = await ctx.db
    .query("subscriptionTiers")
    .withIndex("by_active", (q) => q.eq("isActive", true))
    .collect();

  if (activeTiers.length === 0) {
    return { tier: null, subscription: null };
  }

  const defaultTier =
    activeTiers.find((t) => t.isDefault && !t.isPaid) ??
    activeTiers.find((t) => !t.isPaid) ??
    activeTiers.sort((a, b) => a.sortOrder - b.sortOrder)[0];

  return { tier: defaultTier ?? null, subscription: null };
}

/**
 * Checks whether a user has access to a given feature key based on their effective tier.
 * If no subscription tiers have been configured by admin yet, allows access by default
 * so the platform remains functional out of the box.
 */
export async function checkUserFeatureAccess(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  featureKey: string
): Promise<{
  allowed: boolean;
  tierName: string;
  tierSlug: string;
}> {
  const { tier } = await getUserEffectiveTier(ctx, userId);
  if (!tier) {
    return { allowed: true, tierName: "Default", tierSlug: "default" };
  }
  const allowed = tier.features.includes(featureKey);
  return {
    allowed,
    tierName: tier.name,
    tierSlug: tier.slug,
  };
}

// ============================================================================
// PUBLIC / USER QUERIES & MUTATIONS
// ============================================================================

export const listAvailableTiers = query({
  args: {},
  handler: async (ctx) => {
    const tiers = await ctx.db
      .query("subscriptionTiers")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    return tiers.sort((a, b) => a.sortOrder - b.sortOrder);
  },
});

export const getMyTierStatus = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    const allTiers = (
      await ctx.db
        .query("subscriptionTiers")
        .withIndex("by_active", (q) => q.eq("isActive", true))
        .collect()
    ).sort((a, b) => a.sortOrder - b.sortOrder);

    if (!userId) {
      return {
        authenticated: false,
        currentTier: null,
        subscription: null,
        enabledFeatures: [] as string[],
        aiVisibilityBoost: 0,
        allTiers,
        tiersConfigured: allTiers.length > 0,
      };
    }

    const { tier, subscription } = await getUserEffectiveTier(ctx, userId);

    // Also surface any past_due subscription so UI can warn user to top up wallet
    const allUserSubs = await ctx.db
      .query("userTierSubscriptions")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    const pastDueSub = allUserSubs
      .filter((s) => s.status === "past_due")
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;

    return {
      authenticated: true,
      currentTier: tier,
      subscription,
      pastDueSubscription: pastDueSub,
      enabledFeatures: tier ? tier.features : ALL_FEATURE_KEYS,
      aiVisibilityBoost: tier ? tier.aiVisibilityBoost : 0,
      allTiers,
      tiersConfigured: allTiers.length > 0,
    };
  },
});

/**
 * Subscribe to (or upgrade/switch to) an admin-defined tier plan.
 * All paid charges are deducted atomically from the user's wallet balance.
 */
export const subscribeToTier = mutation({
  args: {
    tierId: v.id("subscriptionTiers"),
    autoRenew: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const targetTier = await ctx.db.get(args.tierId);
    if (!targetTier || !targetTier.isActive) {
      throw new Error("Selected tier plan is not available");
    }

    const now = Date.now();
    let txId: string | undefined;

    // Charge wallet balance if this is a paid tier
    if (targetTier.isPaid && targetTier.price > 0) {
      const wallet = await ctx.db
        .query("wallets")
        .withIndex("userId", (q) => q.eq("userId", userId))
        .first();

      if (!wallet) {
        throw new Error(
          `Wallet not found. Please fund your wallet with ${targetTier.price} ${targetTier.currency} first.`
        );
      }

      const currency = targetTier.currency;
      const currentBalance =
        wallet.balances[currency as keyof typeof wallet.balances];

      if (currentBalance === undefined) {
        throw new Error(`Currency ${currency} is not supported in your wallet`);
      }

      if (currentBalance < targetTier.price) {
        throw new Error(
          `Insufficient ${currency} wallet balance. You have ${currentBalance.toFixed(
            2
          )} ${currency} but "${targetTier.name}" costs ${targetTier.price.toFixed(
            2
          )} ${currency}. Please fund your wallet.`
        );
      }

      // Debit wallet balance atomically
      const newBalances = { ...wallet.balances };
      (newBalances as Record<string, number>)[currency] =
        currentBalance - targetTier.price;

      await ctx.db.patch(wallet._id, {
        balances: newBalances,
        updatedAt: now,
      });

      txId = `tier_${now}_${Math.random().toString(36).substring(2, 9)}`;

      await ctx.db.insert("transactions", {
        id: txId,
        fromUserId: userId,
        amount: targetTier.price,
        currency,
        type: "transfer",
        status: "completed",
        description: `${targetTier.name} Plan (${targetTier.billingCycle}) subscription`,
        paymentGateway: "direct",
        metadata: {
          paymentType: "tier_subscription",
          tierId: targetTier._id,
          tierName: targetTier.name,
          billingCycle: targetTier.billingCycle,
        },
        createdAt: now,
        completedAt: now,
      });
    }

    // Cancel any existing active/past_due subscriptions for this user
    const existingSubs = await ctx.db
      .query("userTierSubscriptions")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    for (const sub of existingSubs) {
      if (sub.status === "active" || sub.status === "past_due") {
        await ctx.db.patch(sub._id, {
          status: "cancelled",
          autoRenew: false,
          updatedAt: now,
        });
      }
    }

    const cycle: BillingCycle = targetTier.isPaid
      ? targetTier.billingCycle === "none"
        ? "monthly"
        : targetTier.billingCycle
      : "none";

    const periodEnd = addBillingPeriod(now, cycle);

    const subscriptionId = await ctx.db.insert("userTierSubscriptions", {
      userId,
      tierId: targetTier._id,
      status: "active",
      billingCycle: cycle,
      pricePaid: targetTier.isPaid ? targetTier.price : 0,
      currency: targetTier.currency,
      autoRenew: targetTier.isPaid ? (args.autoRenew ?? true) : false,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      lastBilledAt: now,
      lastTxId: txId,
      createdAt: now,
      updatedAt: now,
    });

    // Notify user
    await ctx.db.insert("notifications", {
      userId,
      type: "system",
      category: "system",
      title: `Subscribed to ${targetTier.name} Plan`,
      message: targetTier.isPaid
        ? `${targetTier.price} ${targetTier.currency} was deducted from your wallet for ${targetTier.name} (${cycle}).`
        : `You are now on the ${targetTier.name} plan.`,
      metadata: { tierId: targetTier._id, subscriptionId },
      isRead: false,
      priority: "medium",
      createdAt: now,
    });

    return {
      success: true,
      subscriptionId,
      tierName: targetTier.name,
      chargedAmount: targetTier.isPaid ? targetTier.price : 0,
      currency: targetTier.currency,
      currentPeriodEnd: periodEnd,
      txId,
    };
  },
});

export const toggleAutoRenew = mutation({
  args: {
    subscriptionId: v.id("userTierSubscriptions"),
    autoRenew: v.boolean(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const sub = await ctx.db.get(args.subscriptionId);
    if (!sub || sub.userId !== userId) {
      throw new Error("Subscription not found");
    }

    await ctx.db.patch(sub._id, {
      autoRenew: args.autoRenew,
      updatedAt: Date.now(),
    });

    return { success: true, autoRenew: args.autoRenew };
  },
});

// ============================================================================
// ADMIN QUERIES & MUTATIONS
// ============================================================================

export const listAllTiersAdmin = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      return [];
    }

    const tiers = await ctx.db.query("subscriptionTiers").collect();
    return tiers.sort((a, b) => a.sortOrder - b.sortOrder);
  },
});

export const getTierSubscriberStats = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      return null;
    }

    const tiers = await ctx.db.query("subscriptionTiers").collect();
    const subs = await ctx.db.query("userTierSubscriptions").collect();
    const now = Date.now();

    const byTier: Record<string, { active: number; pastDue: number; revenue: number }> = {};
    for (const t of tiers) {
      byTier[t._id] = { active: 0, pastDue: 0, revenue: 0 };
    }

    for (const s of subs) {
      const entry = byTier[s.tierId];
      if (!entry) continue;
      if (s.status === "active" && (s.billingCycle === "none" || s.currentPeriodEnd > now)) {
        entry.active += 1;
      } else if (s.status === "past_due") {
        entry.pastDue += 1;
      }
      if (s.pricePaid > 0 && s.status !== "cancelled") {
        entry.revenue += s.pricePaid;
      }
    }

    return {
      totalTiers: tiers.length,
      paidTiers: tiers.filter((t) => t.isPaid && t.isActive).length,
      activePaidSubscriptions: subs.filter(
        (s) => s.status === "active" && s.pricePaid > 0 && s.currentPeriodEnd > now
      ).length,
      byTier,
    };
  },
});

export const upsertTierPlan = mutation({
  args: {
    tierId: v.optional(v.id("subscriptionTiers")),
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    sortOrder: v.number(),
    isPaid: v.boolean(),
    price: v.number(),
    currency: v.string(),
    billingCycle: billingCycleValidator,
    isDefault: v.optional(v.boolean()),
    isActive: v.boolean(),
    features: v.array(v.string()),
    aiVisibilityBoost: v.number(),
    aiVisibilityLabel: v.optional(v.string()),
    color: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Admin access required");
    }

    const cleanName = args.name.trim();
    const cleanSlug = args.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    if (!cleanName || !cleanSlug) {
      throw new Error("Tier name and slug are required");
    }
    if (args.isPaid && args.price < 0) {
      throw new Error("Price cannot be negative");
    }

    const clampedBoost = Math.max(0, Math.min(100, Math.round(args.aiVisibilityBoost)));
    const effectiveCycle: BillingCycle = args.isPaid
      ? args.billingCycle === "none"
        ? "monthly"
        : args.billingCycle
      : "none";
    const effectivePrice = args.isPaid ? args.price : 0;

    const now = Date.now();

    // If setting this tier as default, unset isDefault on other tiers
    if (args.isDefault) {
      const existingDefaults = await ctx.db.query("subscriptionTiers").collect();
      for (const t of existingDefaults) {
        if (t.isDefault && t._id !== args.tierId) {
          await ctx.db.patch(t._id, { isDefault: false, updatedAt: now });
        }
      }
    }

    if (args.tierId) {
      const existing = await ctx.db.get(args.tierId);
      if (!existing) throw new Error("Tier not found");

      await ctx.db.patch(args.tierId, {
        name: cleanName,
        slug: cleanSlug,
        description: args.description?.trim(),
        sortOrder: args.sortOrder,
        isPaid: args.isPaid,
        price: effectivePrice,
        currency: args.currency,
        billingCycle: effectiveCycle,
        isDefault: args.isDefault ?? false,
        isActive: args.isActive,
        features: args.features,
        aiVisibilityBoost: clampedBoost,
        aiVisibilityLabel: args.aiVisibilityLabel?.trim(),
        color: args.color,
        updatedAt: now,
      });

      return { success: true, tierId: args.tierId };
    }

    // Check slug uniqueness
    const dupSlug = await ctx.db
      .query("subscriptionTiers")
      .withIndex("by_slug", (q) => q.eq("slug", cleanSlug))
      .first();
    if (dupSlug) {
      throw new Error(`A tier with slug "${cleanSlug}" already exists`);
    }

    const tierId = await ctx.db.insert("subscriptionTiers", {
      name: cleanName,
      slug: cleanSlug,
      description: args.description?.trim(),
      sortOrder: args.sortOrder,
      isPaid: args.isPaid,
      price: effectivePrice,
      currency: args.currency,
      billingCycle: effectiveCycle,
      isDefault: args.isDefault ?? false,
      isActive: args.isActive,
      features: args.features,
      aiVisibilityBoost: clampedBoost,
      aiVisibilityLabel: args.aiVisibilityLabel?.trim(),
      color: args.color,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    return { success: true, tierId };
  },
});

export const deleteTierPlan = mutation({
  args: {
    tierId: v.id("subscriptionTiers"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Admin access required");
    }

    const activeSubs = await ctx.db
      .query("userTierSubscriptions")
      .withIndex("by_tierId", (q) => q.eq("tierId", args.tierId))
      .collect();

    const hasActive = activeSubs.some((s) => s.status === "active");
    if (hasActive) {
      // Soft-deactivate so existing subscribers finish their paid period
      await ctx.db.patch(args.tierId, {
        isActive: false,
        updatedAt: Date.now(),
      });
      return { success: true, softDeleted: true };
    }

    await ctx.db.delete(args.tierId);
    return { success: true, softDeleted: false };
  },
});

export const seedDefaultTierPlans = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Admin access required");
    }

    const existing = await ctx.db.query("subscriptionTiers").collect();
    if (existing.length > 0) {
      return { success: false, message: "Tiers already exist", count: existing.length };
    }

    const now = Date.now();
    const defaults = [
      {
        name: "Free",
        slug: "free",
        description: "Essential access to Ambrosia health community",
        sortOrder: 0,
        isPaid: false,
        price: 0,
        currency: "USD",
        billingCycle: "none" as const,
        isDefault: true,
        isActive: true,
        features: ["ai_feed", "book_consultations", "direct_messaging"],
        aiVisibilityBoost: 0,
        aiVisibilityLabel: "Standard",
        color: "#559EFD",
      },
      {
        name: "Starter",
        slug: "starter",
        description: "Weekly plan with Geo-Tagged AI & content creation",
        sortOrder: 1,
        isPaid: true,
        price: 3,
        currency: "USD",
        billingCycle: "weekly" as const,
        isDefault: false,
        isActive: true,
        features: [
          "ai_feed",
          "geo_tagging",
          "create_articles",
          "create_pulses",
          "book_consultations",
          "direct_messaging",
        ],
        aiVisibilityBoost: 25,
        aiVisibilityLabel: "Boosted (+25%)",
        color: "#00BFA6",
      },
      {
        name: "Pro",
        slug: "pro",
        description: "Full creator suite with high AI visibility & circles",
        sortOrder: 2,
        isPaid: true,
        price: 12,
        currency: "USD",
        billingCycle: "monthly" as const,
        isDefault: false,
        isActive: true,
        features: [
          "ai_feed",
          "geo_tagging",
          "priority_ai_visibility",
          "create_articles",
          "create_pulses",
          "create_circles",
          "create_courses",
          "book_consultations",
          "direct_messaging",
        ],
        aiVisibilityBoost: 60,
        aiVisibilityLabel: "High (+60%)",
        color: "#F59E0B",
      },
      {
        name: "Elite",
        slug: "elite",
        description: "Maximum AI reach, monetization & all platform features",
        sortOrder: 3,
        isPaid: true,
        price: 99,
        currency: "USD",
        billingCycle: "yearly" as const,
        isDefault: false,
        isActive: true,
        features: ALL_FEATURE_KEYS,
        aiVisibilityBoost: 100,
        aiVisibilityLabel: "Maximum (+100%)",
        color: "#00E600",
      },
    ];

    for (const plan of defaults) {
      await ctx.db.insert("subscriptionTiers", {
        ...plan,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { success: true, count: defaults.length };
  },
});

// ============================================================================
// INTERNAL QUERIES & CRON RENEWAL ENGINE
// ============================================================================

export const getUserTierContextInternal = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const { tier, subscription } = await getUserEffectiveTier(ctx, args.userId);
    return {
      tierName: tier?.name ?? "Default",
      tierSlug: tier?.slug ?? "default",
      aiVisibilityBoost: tier?.aiVisibilityBoost ?? 0,
      features: tier ? tier.features : ALL_FEATURE_KEYS,
      hasGeoTagging: tier ? tier.features.includes("geo_tagging") : true,
      hasAiFeed: tier ? tier.features.includes("ai_feed") : true,
      subscriptionStatus: subscription?.status ?? "none",
    };
  },
});

export const getAuthorVisibilityBoostMap = internalQuery({
  args: { authorIds: v.array(v.id("users")) },
  handler: async (ctx, args) => {
    const uniqueIds = Array.from(new Set(args.authorIds));
    const result: Record<string, { tierName: string; aiVisibilityBoost: number }> = {};

    for (const authorId of uniqueIds) {
      const { tier } = await getUserEffectiveTier(ctx, authorId);
      result[authorId] = {
        tierName: tier?.name ?? "Default",
        aiVisibilityBoost: tier?.aiVisibilityBoost ?? 0,
      };
    }

    return result;
  },
});

/**
 * Hourly cron job: processes due recurring tier renewals from wallet balances.
 */
export const processDueTierRenewals = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const dueSubs = await ctx.db
      .query("userTierSubscriptions")
      .withIndex("by_status_and_period_end", (q) =>
        q.eq("status", "active").lte("currentPeriodEnd", now)
      )
      .take(100);

    let renewed = 0;
    let expired = 0;
    let pastDue = 0;

    for (const sub of dueSubs) {
      if (sub.billingCycle === "none") continue;

      const tier = await ctx.db.get(sub.tierId);
      if (!tier || !tier.isActive || !sub.autoRenew) {
        await ctx.db.patch(sub._id, {
          status: "expired",
          updatedAt: now,
        });
        expired += 1;
        continue;
      }

      if (!tier.isPaid || tier.price <= 0) {
        await ctx.db.patch(sub._id, {
          currentPeriodStart: now,
          currentPeriodEnd: addBillingPeriod(now, "none"),
          updatedAt: now,
        });
        renewed += 1;
        continue;
      }

      const wallet = await ctx.db
        .query("wallets")
        .withIndex("userId", (q) => q.eq("userId", sub.userId))
        .first();

      const bal = wallet
        ? (wallet.balances[tier.currency as keyof typeof wallet.balances] ?? 0)
        : 0;

      if (!wallet || bal < tier.price) {
        await ctx.db.patch(sub._id, {
          status: "past_due",
          failureReason: `Insufficient ${tier.currency} wallet balance for ${tier.name} renewal (${tier.price} ${tier.currency})`,
          updatedAt: now,
        });

        await ctx.db.insert("notifications", {
          userId: sub.userId,
          type: "system",
          category: "system",
          title: `${tier.name} Plan Renewal Failed`,
          message: `Insufficient ${tier.currency} wallet balance to renew ${tier.name} (${tier.price} ${tier.currency}). Fund your wallet to restore your tier benefits.`,
          metadata: { tierId: tier._id, subscriptionId: sub._id },
          isRead: false,
          priority: "high",
          createdAt: now,
        });

        pastDue += 1;
        continue;
      }

      // Debit wallet & extend period
      const newBalances = { ...wallet.balances };
      (newBalances as Record<string, number>)[tier.currency] = bal - tier.price;

      await ctx.db.patch(wallet._id, {
        balances: newBalances,
        updatedAt: now,
      });

      const txId = `tier_ren_${now}_${Math.random().toString(36).substring(2, 8)}`;
      await ctx.db.insert("transactions", {
        id: txId,
        fromUserId: sub.userId,
        amount: tier.price,
        currency: tier.currency,
        type: "transfer",
        status: "completed",
        description: `${tier.name} Plan (${tier.billingCycle}) auto-renewal`,
        paymentGateway: "direct",
        metadata: {
          paymentType: "tier_renewal",
          tierId: tier._id,
          tierName: tier.name,
          billingCycle: tier.billingCycle,
        },
        createdAt: now,
        completedAt: now,
      });

      const cycle: BillingCycle =
        tier.billingCycle === "none" ? "monthly" : tier.billingCycle;
      const nextPeriodEnd = addBillingPeriod(now, cycle);

      await ctx.db.patch(sub._id, {
        pricePaid: tier.price,
        currency: tier.currency,
        billingCycle: cycle,
        currentPeriodStart: now,
        currentPeriodEnd: nextPeriodEnd,
        lastBilledAt: now,
        lastTxId: txId,
        failureReason: undefined,
        updatedAt: now,
      });

      renewed += 1;
    }

    return { processed: dueSubs.length, renewed, expired, pastDue };
  },
});
