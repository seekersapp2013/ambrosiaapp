import { query } from "../_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

/**
 * Get user transaction history with multi-criteria filtering
 * (Section 2 & 3 - Wallet Gap Analysis)
 * Supports type, currency, status, dateFrom, dateTo, limit, offset
 */
export const getTransactionHistory = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
    type: v.optional(v.string()), // "deposit" | "withdrawal" | "transfer"
    currency: v.optional(v.string()), // "USD" | "NGN" | ...
    status: v.optional(v.string()), // "COMPLETED" | "PENDING" | "FAILED"
    dateFrom: v.optional(v.number()),
    dateTo: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const limit = args.limit || 50;
    const offset = args.offset || 0;
    const fetchLimit = limit + offset + 100;

    // Get transactions where user is sender or recipient
    const sentTransactions = await ctx.db
      .query("transactions")
      .withIndex("by_from_user", (q) => q.eq("fromUserId", userId))
      .order("desc")
      .take(fetchLimit);

    const receivedTransactions = await ctx.db
      .query("transactions")
      .withIndex("by_to_user", (q) => q.eq("toUserId", userId))
      .order("desc")
      .take(fetchLimit);

    // Merge & deduplicate by _id
    const txMap = new Map<string, any>();
    for (const tx of [...sentTransactions, ...receivedTransactions]) {
      txMap.set(tx._id, tx);
    }
    let allTransactions = Array.from(txMap.values());

    // Apply filters
    if (args.type) {
      const typeLower = args.type.toLowerCase();
      allTransactions = allTransactions.filter((tx) => {
        if (typeLower === "deposit") return tx.type === "DEPOSIT" || (!tx.fromUserId && tx.toUserId === userId);
        if (typeLower === "withdrawal") return tx.type === "WITHDRAWAL" || (tx.fromUserId === userId && !tx.toUserId);
        if (typeLower === "transfer") return tx.type === "TRANSFER" || (tx.fromUserId && tx.toUserId);
        return tx.type?.toLowerCase() === typeLower;
      });
    }

    if (args.currency) {
      allTransactions = allTransactions.filter(
        (tx) => tx.currency?.toUpperCase() === args.currency!.toUpperCase()
      );
    }

    if (args.status) {
      allTransactions = allTransactions.filter(
        (tx) => tx.status?.toUpperCase() === args.status!.toUpperCase()
      );
    }

    if (args.dateFrom !== undefined) {
      allTransactions = allTransactions.filter((tx) => tx.createdAt >= args.dateFrom!);
    }

    if (args.dateTo !== undefined) {
      allTransactions = allTransactions.filter((tx) => tx.createdAt <= args.dateTo!);
    }

    // Combine and sort by creation date descending
    allTransactions.sort((a, b) => b.createdAt - a.createdAt);

    // Apply pagination slice
    const paginated = allTransactions.slice(offset, offset + limit);

    // Enrich with user information
    const enrichedTransactions = await Promise.all(
      paginated.map(async (transaction) => {
        let fromUser = null;
        let toUser = null;

        if (transaction.fromUserId) {
          const fromProfile = await ctx.db
            .query("profiles")
            .withIndex("by_userId", (q) => q.eq("userId", transaction.fromUserId!))
            .first();
          fromUser = fromProfile ? { username: fromProfile.username, name: fromProfile.name } : null;
        }

        if (transaction.toUserId) {
          const toProfile = await ctx.db
            .query("profiles")
            .withIndex("by_userId", (q) => q.eq("userId", transaction.toUserId!))
            .first();
          toUser = toProfile ? { username: toProfile.username, name: toProfile.name } : null;
        }

        return {
          ...transaction,
          fromUser,
          toUser,
          isIncoming: transaction.toUserId === userId,
          isOutgoing: transaction.fromUserId === userId,
        };
      })
    );

    return enrichedTransactions;
  },
});

/**
 * Paginated full history with totalCount and hasMore
 * (Section 3 - Wallet Gap Analysis full history screen)
 */
export const getPaginatedTransactionHistory = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
    type: v.optional(v.string()),
    currency: v.optional(v.string()),
    status: v.optional(v.string()),
    dateFrom: v.optional(v.number()),
    dateTo: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const limit = args.limit || 20;
    const offset = args.offset || 0;
    const fetchLimit = limit + offset + 200;

    const sentTransactions = await ctx.db
      .query("transactions")
      .withIndex("by_from_user", (q) => q.eq("fromUserId", userId))
      .order("desc")
      .take(fetchLimit);

    const receivedTransactions = await ctx.db
      .query("transactions")
      .withIndex("by_to_user", (q) => q.eq("toUserId", userId))
      .order("desc")
      .take(fetchLimit);

    const txMap = new Map<string, any>();
    for (const tx of [...sentTransactions, ...receivedTransactions]) {
      txMap.set(tx._id, tx);
    }
    let allTransactions = Array.from(txMap.values());

    if (args.type) {
      const typeLower = args.type.toLowerCase();
      allTransactions = allTransactions.filter((tx) => {
        if (typeLower === "deposit") return tx.type === "DEPOSIT" || (!tx.fromUserId && tx.toUserId === userId);
        if (typeLower === "withdrawal") return tx.type === "WITHDRAWAL" || (tx.fromUserId === userId && !tx.toUserId);
        if (typeLower === "transfer") return tx.type === "TRANSFER" || (tx.fromUserId && tx.toUserId);
        return tx.type?.toLowerCase() === typeLower;
      });
    }

    if (args.currency) {
      allTransactions = allTransactions.filter(
        (tx) => tx.currency?.toUpperCase() === args.currency!.toUpperCase()
      );
    }

    if (args.status) {
      allTransactions = allTransactions.filter(
        (tx) => tx.status?.toUpperCase() === args.status!.toUpperCase()
      );
    }

    if (args.dateFrom !== undefined) {
      allTransactions = allTransactions.filter((tx) => tx.createdAt >= args.dateFrom!);
    }

    if (args.dateTo !== undefined) {
      allTransactions = allTransactions.filter((tx) => tx.createdAt <= args.dateTo!);
    }

    allTransactions.sort((a, b) => b.createdAt - a.createdAt);

    const totalCount = allTransactions.length;
    const paginated = allTransactions.slice(offset, offset + limit);

    const enriched = await Promise.all(
      paginated.map(async (transaction) => {
        let fromUser = null;
        let toUser = null;

        if (transaction.fromUserId) {
          const fromProfile = await ctx.db
            .query("profiles")
            .withIndex("by_userId", (q) => q.eq("userId", transaction.fromUserId!))
            .first();
          fromUser = fromProfile ? { username: fromProfile.username, name: fromProfile.name } : null;
        }

        if (transaction.toUserId) {
          const toProfile = await ctx.db
            .query("profiles")
            .withIndex("by_userId", (q) => q.eq("userId", transaction.toUserId!))
            .first();
          toUser = toProfile ? { username: toProfile.username, name: toProfile.name } : null;
        }

        return {
          ...transaction,
          fromUser,
          toUser,
          isIncoming: transaction.toUserId === userId,
          isOutgoing: transaction.fromUserId === userId,
        };
      })
    );

    return {
      transactions: enriched,
      totalCount,
      hasMore: offset + limit < totalCount,
    };
  },
});
