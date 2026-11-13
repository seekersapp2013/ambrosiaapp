import { mutation, query } from "../_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

/**
 * Payment Requests & "Make Payment" Engine
 * (Ambrosia Wallet Feature Gap Analysis - Section 3 Type A)
 * Supports merchant / QR code / direct payment requests and settlement
 */

export const createPaymentRequest = mutation({
  args: {
    amount: v.number(),
    currency: v.string(), // "USD", "NGN", etc.
    description: v.optional(v.string()),
    payerUsername: v.optional(v.string()),
    expiresInHours: v.optional(v.number()), // default 24 hours
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    if (args.amount <= 0) {
      throw new Error("Amount must be greater than 0");
    }

    const supportedCurrencies = ["USD", "NGN", "GBP", "EUR", "CAD", "GHS", "KES", "GMD", "ZAR"];
    if (!supportedCurrencies.includes(args.currency)) {
      throw new Error(`Currency must be one of: ${supportedCurrencies.join(", ")}`);
    }

    let payerId: any = undefined;
    if (args.payerUsername) {
      const payerProfile = await ctx.db
        .query("profiles")
        .withIndex("by_username", (q) => q.eq("username", args.payerUsername!.toLowerCase()))
        .first();
      if (!payerProfile) {
        throw new Error("Payer username not found");
      }
      if (payerProfile.userId === userId) {
        throw new Error("Cannot request payment from yourself");
      }
      payerId = payerProfile.userId;
    }

    const now = Date.now();
    const expiryMs = (args.expiresInHours ?? 24) * 60 * 60 * 1000;
    const expiresAt = now + expiryMs;

    // Generate unique readable payment code
    const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    const requestCode = `AMB-${args.currency}-${Date.now().toString().slice(-6)}-${randomSuffix}`;

    const requestId = await ctx.db.insert("paymentRequests", {
      recipientId: userId,
      payerId,
      amount: args.amount,
      currency: args.currency,
      description: args.description?.trim(),
      status: "PENDING",
      requestCode,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });

    return {
      requestId,
      requestCode,
      amount: args.amount,
      currency: args.currency,
      expiresAt,
    };
  },
});

/**
 * Get payment request details by unique request code (e.g. from QR scan)
 */
export const getPaymentRequestByCode = query({
  args: {
    requestCode: v.string(),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db
      .query("paymentRequests")
      .withIndex("by_request_code", (q) => q.eq("requestCode", args.requestCode.trim()))
      .first();

    if (!request) {
      return null;
    }

    const recipientProfile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", request.recipientId))
      .first();

    const isExpired = request.expiresAt ? Date.now() > request.expiresAt : false;
    const status = isExpired && request.status === "PENDING" ? "EXPIRED" : request.status;

    return {
      ...request,
      status,
      recipient: recipientProfile
        ? {
            name: recipientProfile.name,
            username: recipientProfile.username,
            avatar: recipientProfile.avatar,
          }
        : null,
    };
  },
});

/**
 * Fulfill / Pay a payment request ("Make Payment" mutation)
 */
export const payPaymentRequest = mutation({
  args: {
    requestCode: v.string(),
  },
  handler: async (ctx, args) => {
    const payerId = await getAuthUserId(ctx);
    if (!payerId) {
      throw new Error("Not authenticated");
    }

    const request = await ctx.db
      .query("paymentRequests")
      .withIndex("by_request_code", (q) => q.eq("requestCode", args.requestCode.trim()))
      .first();

    if (!request) {
      throw new Error("Payment request not found");
    }

    if (request.recipientId === payerId) {
      throw new Error("Cannot pay your own payment request");
    }

    if (request.status === "COMPLETED") {
      throw new Error("Payment request has already been completed");
    }

    if (request.status === "CANCELLED") {
      throw new Error("Payment request was cancelled");
    }

    if (request.expiresAt && Date.now() > request.expiresAt) {
      await ctx.db.patch(request._id, { status: "EXPIRED", updatedAt: Date.now() });
      throw new Error("Payment request has expired");
    }

    if (request.payerId && request.payerId !== payerId) {
      throw new Error("This payment request is addressed to a different user");
    }

    // Get payer wallet
    const payerWallet = await ctx.db
      .query("wallets")
      .withIndex("userId", (q) => q.eq("userId", payerId))
      .first();

    if (!payerWallet) {
      throw new Error("Payer wallet not found");
    }

    const currencyKey = request.currency as keyof typeof payerWallet.balances;
    const payerBalance = payerWallet.balances[currencyKey] ?? 0;

    if (payerBalance < request.amount) {
      throw new Error(
        `Insufficient ${request.currency} balance. Required: ${request.amount}, Available: ${payerBalance}`
      );
    }

    // Get or create recipient wallet
    let recipientWallet = await ctx.db
      .query("wallets")
      .withIndex("userId", (q) => q.eq("userId", request.recipientId))
      .first();

    if (!recipientWallet) {
      const walletId = await ctx.db.insert("wallets", {
        userId: request.recipientId,
        primaryCurrency: request.currency,
        phoneCountryDetected: false,
        balances: {
          USD: 0, NGN: 0, GBP: 0, EUR: 0,
          CAD: 0, GHS: 0, KES: 0, GMD: 0, ZAR: 0
        },
        createdAt: Date.now(),
      });
      recipientWallet = await ctx.db.get(walletId);
      if (!recipientWallet) {
        throw new Error("Failed to create recipient wallet");
      }
    }

    const transactionId = `pay_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = Date.now();

    // 1. Debit payer
    const newPayerBalances = {
      ...payerWallet.balances,
      [currencyKey]: payerBalance - request.amount,
    };
    await ctx.db.patch(payerWallet._id, {
      balances: newPayerBalances,
      updatedAt: now,
    });

    // 2. Credit recipient
    const recipientBalance = (recipientWallet.balances[currencyKey] as number) ?? 0;
    const newRecipientBalances = {
      ...recipientWallet.balances,
      [currencyKey]: recipientBalance + request.amount,
    };
    await ctx.db.patch(recipientWallet._id, {
      balances: newRecipientBalances,
      updatedAt: now,
    });

    // 3. Record transaction
    await ctx.db.insert("transactions", {
      id: transactionId,
      fromUserId: payerId,
      toUserId: request.recipientId,
      amount: request.amount,
      currency: request.currency,
      type: "transfer",
      description: request.description || `Payment for request ${request.requestCode}`,
      status: "COMPLETED",
      createdAt: now,
    });

    // 4. Mark payment request as completed
    await ctx.db.patch(request._id, {
      status: "COMPLETED",
      payerId,
      paidAt: now,
      txHash: transactionId,
      updatedAt: now,
    });

    return {
      success: true,
      transactionId,
      amount: request.amount,
      currency: request.currency,
    };
  },
});

/**
 * Cancel a pending payment request
 */
export const cancelPaymentRequest = mutation({
  args: {
    requestId: v.id("paymentRequests"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new Error("Payment request not found");
    }

    if (request.recipientId !== userId) {
      throw new Error("Only the requester can cancel this payment request");
    }

    if (request.status !== "PENDING") {
      throw new Error(`Cannot cancel payment request with status: ${request.status}`);
    }

    await ctx.db.patch(request._id, {
      status: "CANCELLED",
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

/**
 * Get user's payment requests (outgoing requests or requests addressed to them)
 */
export const getMyPaymentRequests = query({
  args: {
    status: v.optional(v.string()),
    role: v.optional(v.union(v.literal("requester"), v.literal("payer"))),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    let requests: any[] = [];

    if (args.role === "payer") {
      requests = await ctx.db
        .query("paymentRequests")
        .withIndex("by_payer", (q) => q.eq("payerId", userId))
        .collect();
    } else {
      requests = await ctx.db
        .query("paymentRequests")
        .withIndex("by_recipient", (q) => q.eq("recipientId", userId))
        .collect();
    }

    if (args.status) {
      requests = requests.filter((r) => r.status === args.status);
    }

    return requests.sort((a, b) => b.createdAt - a.createdAt);
  },
});
