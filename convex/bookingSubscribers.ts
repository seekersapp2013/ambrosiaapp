import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

export function tierToStars(tier?: string | null): number {
  switch ((tier || "").toLowerCase()) {
    case "diamond": return 5;
    case "platinum": return 4;
    case "gold": return 3;
    case "silver": return 2;
    case "sapphire":
    default:
      return 1;
  }
}

export async function createSubscriberHelper(
  ctx: any,
  userId: any,
  args: {
    jobTitle: string;
    specialization: string;
    oneOnOnePrice?: number;
    groupSessionPrice?: number;
    sessionPrice: number;
    sessionCurrency?: string;
    aboutUser: string;
    xLink?: string;
    linkedInLink?: string;
    offerDescription: string;
    openHours: any;
    yearsOfExperience?: number;
    licenseNumber?: string;
    registrationCouncil?: string;
    highestQualification?: string;
    qualificationTitle?: string;
    institution?: string;
    yearObtained?: number;
    geographicRecognition?: string;
    kycExtras?: any;
    categoryIds?: any[];
    categories?: string[];
    consultationModes?: string[];
    practiceLocation?: string;
    languages?: string[];
    specialtiesList?: string[];
    certifications?: string[];
  }
) {
  const existingSubscriber = await ctx.db
    .query("bookingSubscribers")
    .withIndex("by_user", (q: any) => q.eq("userId", userId))
    .first();

  if (existingSubscriber) {
    return { subscriberId: existingSubscriber._id, requiresApproval: false };
  }

  const jobTitle = (args.jobTitle && args.jobTitle.trim()) || "Service Provider";
  const specialization = (args.specialization && args.specialization.trim()) || "General Practice";
  const aboutUser = (args.aboutUser && args.aboutUser.trim()) || "Service Provider at Ambrosia.";
  const offerDescription = (args.offerDescription && args.offerDescription.trim()) || "1-on-1 and group consultations.";
  const oneOnOnePrice = (args.oneOnOnePrice && args.oneOnOnePrice > 0) ? args.oneOnOnePrice : (args.sessionPrice && args.sessionPrice > 0 ? args.sessionPrice : 100);
  const groupSessionPrice = (args.groupSessionPrice && args.groupSessionPrice > 0) ? args.groupSessionPrice : Math.round(oneOnOnePrice * 0.7);

  const defaultOpenHours = {
    monday: { enabled: true, start: "09:00", end: "17:00" },
    tuesday: { enabled: true, start: "09:00", end: "17:00" },
    wednesday: { enabled: true, start: "09:00", end: "17:00" },
    thursday: { enabled: true, start: "09:00", end: "17:00" },
    friday: { enabled: true, start: "09:00", end: "17:00" },
    saturday: { enabled: false, start: "09:00", end: "17:00" },
    sunday: { enabled: false, start: "09:00", end: "17:00" },
  };

  const settings = await ctx.db.query("moderationSettings").first();
  const requiresApproval = settings?.bookingSubscribersRequireApproval ?? true;
  const now = Date.now();

  const subscriberId = await ctx.db.insert("bookingSubscribers", {
    userId,
    jobTitle,
    specialization,
    oneOnOnePrice,
    groupSessionPrice,
    sessionPrice: oneOnOnePrice,
    sessionCurrency: args.sessionCurrency ?? "USD",
    aboutUser,
    xLink: args.xLink?.trim() || undefined,
    linkedInLink: args.linkedInLink?.trim() || undefined,
    offerDescription,
    openHours: args.openHours || defaultOpenHours,
    isActive: !requiresApproval,
    approvalStatus: requiresApproval ? "PENDING" : "NOT_REQUIRED",
    approvalRequestedAt: requiresApproval ? now : undefined,
    categoryIds: args.categoryIds,
    categories: args.categories,
    kycExtras: args.kycExtras,
    consultationModes: args.consultationModes,
    practiceLocation: args.practiceLocation?.trim(),
    languages: args.languages,
    specialtiesList: args.specialtiesList,
    certifications: args.certifications,
    createdAt: now
  });

  if (requiresApproval) {
    await ctx.db.insert("contentApprovals", {
      contentType: "bookingSubscribers",
      contentId: subscriberId,
      status: "PENDING",
      submittedBy: userId,
      createdAt: now,
    });
  }

  await ctx.db.insert("bookingSettings", {
    userId,
    confirmationType: "AUTOMATIC",
    bufferTime: 15,
    maxAdvanceBooking: 30,
    cancellationPolicy: "24",
    createdAt: now
  });

  // Ã¢â€â‚¬Ã¢â€â‚¬ Auto-enroll into Provider Tier System Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
  const existingTierData = await ctx.db
    .query("providerTierData")
    .withIndex("by_userId", (q: any) => q.eq("userId", userId))
    .first();

  const yearsOfExp = args.yearsOfExperience ?? 0;
  const licenseNum = args.licenseNumber?.trim() || undefined;
  const council = args.registrationCouncil?.trim() || undefined;
  const geo = args.geographicRecognition || undefined;

  if (existingTierData) {
    await ctx.db.patch(existingTierData._id, {
      yearsOfExperience: args.yearsOfExperience !== undefined ? yearsOfExp : existingTierData.yearsOfExperience,
      licenseNumber: licenseNum || existingTierData.licenseNumber,
      registrationCouncil: council || existingTierData.registrationCouncil,
      geographicRecognition: geo || existingTierData.geographicRecognition,
      updatedAt: now,
    });
  } else {
    await ctx.db.insert("providerTierData", {
      userId,
      tier: "sapphire",
      prsScore: 0,
      qualificationScore: 0,
      experienceScore: 0,
      verificationScore: 0,
      referralPerformanceScore: 0,
      patientExperienceScore: 0,
      knowledgeContributionScore: 0,
      communityImpactScore: 0,
      yearsOfExperience: yearsOfExp,
      licenseNumber: licenseNum,
      registrationCouncil: council,
      geographicRecognition: geo as any,
      totalExp: 0,
      monthlyExp: 0,
      lastActivityAt: now,
      tierLastCalculated: now,
      createdAt: now,
    });
  }

  // Ã¢â€â‚¬Ã¢â€â‚¬ Record initial Qualification if provided Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
  if (args.highestQualification) {
    const qualName = args.qualificationTitle || args.highestQualification.replace(/_/g, ' ').toUpperCase();
    const existingQual = await ctx.db
      .query("providerQualifications")
      .withIndex("by_userId", (q: any) => q.eq("userId", userId))
      .first();

    if (!existingQual) {
      await ctx.db.insert("providerQualifications", {
        userId,
        category: args.highestQualification as any,
        name: qualName,
        institution: args.institution?.trim(),
        yearObtained: args.yearObtained,
        isVerified: false,
        points: 5,
        createdAt: now,
      });
    }
  }

  // Ã¢â€â‚¬Ã¢â€â‚¬ Schedule immediate deterministic PRS calculation & AI evaluation Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
  await ctx.scheduler.runAfter(0, (internal as any).tierCalculation.internalRecalculateProviderPRS, {
    userId,
    reason: "Provider enrollment from KYC onboarding",
  });

  await ctx.scheduler.runAfter(5000, (internal as any).aiTierEvaluation.evaluateProviderTierWithAI, {
    userId,
  });

  return { subscriberId, requiresApproval };
}

// Create a new booking subscriber (mutation for logged-in users)
export const createSubscriber = mutation({
  args: {
    jobTitle: v.string(),
    specialization: v.string(),
    oneOnOnePrice: v.optional(v.number()),
    groupSessionPrice: v.optional(v.number()),
    sessionPrice: v.number(),
    sessionCurrency: v.optional(v.string()),
    aboutUser: v.string(),
    xLink: v.optional(v.string()),
    linkedInLink: v.optional(v.string()),
    offerDescription: v.string(),
    openHours: v.any(),
    yearsOfExperience: v.optional(v.number()),
    licenseNumber: v.optional(v.string()),
    registrationCouncil: v.optional(v.string()),
    highestQualification: v.optional(v.string()),
    qualificationTitle: v.optional(v.string()),
    institution: v.optional(v.string()),
    yearObtained: v.optional(v.number()),
    geographicRecognition: v.optional(v.string()),
    kycExtras: v.optional(v.any()),
    categoryIds: v.optional(v.array(v.id("categories"))),
    categories: v.optional(v.array(v.string())),
    consultationModes: v.optional(v.array(v.string())),
    practiceLocation: v.optional(v.string()),
    languages: v.optional(v.array(v.string())),
    specialtiesList: v.optional(v.array(v.string())),
    certifications: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }
    return await createSubscriberHelper(ctx, userId, args);
  }
});

// Update existing booking subscriber
export const updateSubscriber = mutation({
  args: {
    jobTitle: v.string(),
    specialization: v.string(),
    oneOnOnePrice: v.optional(v.number()),
    groupSessionPrice: v.optional(v.number()),
    sessionPrice: v.number(), // Legacy field for backward compatibility
    sessionCurrency: v.optional(v.string()), // Currency the provider charges in
    aboutUser: v.string(),
    xLink: v.optional(v.string()),
    linkedInLink: v.optional(v.string()),
    offerDescription: v.string(),
    openHours: v.any(),
    yearsOfExperience: v.optional(v.number()),
    licenseNumber: v.optional(v.string()),
    registrationCouncil: v.optional(v.string()),
    highestQualification: v.optional(v.string()),
    qualificationTitle: v.optional(v.string()),
    institution: v.optional(v.string()),
    yearObtained: v.optional(v.number()),
    geographicRecognition: v.optional(v.string()),
    kycExtras: v.optional(v.any()),
    categoryIds: v.optional(v.array(v.id("categories"))),
    categories: v.optional(v.array(v.string())),
    consultationModes: v.optional(v.array(v.string())),
    practiceLocation: v.optional(v.string()),
    languages: v.optional(v.array(v.string())),
    specialtiesList: v.optional(v.array(v.string())),
    certifications: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!subscriber) {
      throw new Error("Booking subscription not found");
    }

    // Handle backward compatibility and set default values
    const oneOnOnePrice = args.oneOnOnePrice ?? args.sessionPrice;
    const groupSessionPrice = args.groupSessionPrice ?? Math.round(args.sessionPrice * 0.7);

    // Validate session prices
    if (oneOnOnePrice <= 0) {
      throw new Error("1-on-1 session price must be greater than 0");
    }

    if (groupSessionPrice <= 0) {
      throw new Error("Group session price must be greater than 0");
    }

    // Validate required fields
    if (!args.jobTitle.trim() || !args.specialization.trim() || !args.aboutUser.trim() || !args.offerDescription.trim()) {
      throw new Error("All required fields must be filled");
    }

    const now = Date.now();

    await ctx.db.patch(subscriber._id, {
      jobTitle: args.jobTitle.trim(),
      specialization: args.specialization.trim(),
      oneOnOnePrice: oneOnOnePrice,
      groupSessionPrice: groupSessionPrice,
      sessionPrice: args.sessionPrice,
      sessionCurrency: args.sessionCurrency ?? subscriber.sessionCurrency ?? "USD",
      aboutUser: args.aboutUser.trim(),
      xLink: args.xLink?.trim() || undefined,
      linkedInLink: args.linkedInLink?.trim() || undefined,
      offerDescription: args.offerDescription.trim(),
      openHours: args.openHours,
      categoryIds: args.categoryIds !== undefined ? args.categoryIds : subscriber.categoryIds,
      categories: args.categories !== undefined ? args.categories : subscriber.categories,
      consultationModes: args.consultationModes !== undefined ? args.consultationModes : subscriber.consultationModes,
      practiceLocation: args.practiceLocation !== undefined ? args.practiceLocation.trim() : subscriber.practiceLocation,
      languages: args.languages !== undefined ? args.languages : subscriber.languages,
      specialtiesList: args.specialtiesList !== undefined ? args.specialtiesList : subscriber.specialtiesList,
      certifications: args.certifications !== undefined ? args.certifications : subscriber.certifications,
      kycExtras: args.kycExtras,
      updatedAt: now,
    });

    // Ã¢â€â‚¬Ã¢â€â‚¬ Sync to Provider Tier Data Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
    const tierData = await ctx.db
      .query("providerTierData")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (tierData) {
      const updates: any = { updatedAt: now };
      if (args.yearsOfExperience !== undefined) updates.yearsOfExperience = args.yearsOfExperience;
      if (args.licenseNumber !== undefined) updates.licenseNumber = args.licenseNumber.trim() || undefined;
      if (args.registrationCouncil !== undefined) updates.registrationCouncil = args.registrationCouncil.trim() || undefined;
      if (args.geographicRecognition !== undefined) updates.geographicRecognition = args.geographicRecognition;
      await ctx.db.patch(tierData._id, updates);
    } else {
      await ctx.db.insert("providerTierData", {
        userId,
        tier: "sapphire",
        prsScore: 0,
        qualificationScore: 0,
        experienceScore: 0,
        verificationScore: 0,
        referralPerformanceScore: 0,
        patientExperienceScore: 0,
        knowledgeContributionScore: 0,
        communityImpactScore: 0,
        yearsOfExperience: args.yearsOfExperience ?? 0,
        licenseNumber: args.licenseNumber?.trim(),
        registrationCouncil: args.registrationCouncil?.trim(),
        geographicRecognition: args.geographicRecognition as any,
        totalExp: 0,
        monthlyExp: 0,
        lastActivityAt: now,
        tierLastCalculated: now,
        createdAt: now,
      });
    }

    // Ã¢â€â‚¬Ã¢â€â‚¬ Update or insert qualification if provided Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
    if (args.highestQualification) {
      const qualName = args.qualificationTitle || args.highestQualification.replace(/_/g, ' ').toUpperCase();
      const existingQual = await ctx.db
        .query("providerQualifications")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .first();

      if (existingQual) {
        await ctx.db.patch(existingQual._id, {
          category: args.highestQualification as any,
          name: qualName,
          institution: args.institution?.trim() || existingQual.institution,
          yearObtained: args.yearObtained !== undefined ? args.yearObtained : existingQual.yearObtained,
        });
      } else {
        await ctx.db.insert("providerQualifications", {
          userId,
          category: args.highestQualification as any,
          name: qualName,
          institution: args.institution?.trim(),
          yearObtained: args.yearObtained,
          isVerified: false,
          points: 5,
          createdAt: now,
        });
      }
    }

    // Ã¢â€â‚¬Ã¢â€â‚¬ Trigger PRS recalculation & AI evaluation Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
    await ctx.scheduler.runAfter(0, (internal as any).tierCalculation.internalRecalculateProviderPRS, {
      userId,
      reason: "Provider KYC information updated",
    });

    await ctx.scheduler.runAfter(5000, (internal as any).aiTierEvaluation.evaluateProviderTierWithAI, {
      userId,
    });

    return subscriber._id;
  }
});

// Get current user's booking subscriber record
export const getMySubscription = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const sub = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!sub) return null;
    const tierData = await ctx.db
      .query("providerTierData")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();
    return {
      ...sub,
      yearsOfExperience: tierData?.yearsOfExperience ?? null,
      tier: tierData?.tier ?? "sapphire",
      tierStars: tierToStars(tierData?.tier),
    };
  }
});

// Auto-repair provider subscription if user signed up as provider but subscription record was missed
export const ensureProviderSubscription = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const existing = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (existing) return existing._id;

    const user = await ctx.db.get(userId);
    let email = (user as any)?.email?.toLowerCase().trim();
    if (!email) {
      const authAcc = await (ctx.db as any)
        .query("authAccounts")
        .withIndex("userIdAndProvider", (q: any) => q.eq("userId", userId))
        .first();
      if (authAcc?.providerAccountId) {
        email = (authAcc.providerAccountId as string).toLowerCase().trim();
      }
    }

    let pending: any = email
      ? await (ctx.db as any)
          .query("signupPending")
          .withIndex("by_email", (q: any) => q.eq("email", email))
          .first()
      : null;

    if (!pending) {
      const recentPending = await (ctx.db as any).query("signupPending").collect();
      const tenMinsAgo = Date.now() - 10 * 60 * 1000;
      pending = recentPending
        .filter((r: any) => r.createdAt > tenMinsAgo)
        .sort((a: any, b: any) => b.createdAt - a.createdAt)[0] ?? null;
    }

    if (pending && pending.signupRole === "provider") {
      const res = await createSubscriberHelper(ctx, userId, pending.providerKycData || {
        jobTitle: "Service Provider",
        specialization: "General Practice",
        aboutUser: "Service Provider at Ambrosia.",
        offerDescription: "1-on-1 and group consultations.",
        sessionPrice: 100,
      });
      try { await ctx.db.delete(pending._id); } catch {}
      return res.subscriberId;
    }

    return null;
  }
});

// Check if the current user is an approved provider
export const isApprovedProvider = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return { isApprovedProvider: false };
    }

    const sub = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!sub) {
      return { isApprovedProvider: false };
    }

    const isApproved =
      sub.isActive === true &&
      (sub.approvalStatus === "APPROVED" ||
        sub.approvalStatus === "NOT_REQUIRED" ||
        sub.approvalStatus === undefined);

    return { isApprovedProvider: isApproved };
  }
});

// Get all active booking subscribers with optional filtering
export const getActiveSubscribers = query({
  args: {
    specialization: v.optional(v.string()),
    jobTitle: v.optional(v.string()),
    limit: v.optional(v.number())
  },
  handler: async (ctx, args) => {
    let query = ctx.db
      .query("bookingSubscribers")
      .withIndex("by_active", (q) => q.eq("isActive", true));

    const subscribers = await query.collect();

    // Apply filters
    let filteredSubscribers = subscribers;

    if (args.specialization) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.specialization.toLowerCase().includes(args.specialization!.toLowerCase())
      );
    }

    if (args.jobTitle) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.jobTitle.toLowerCase().includes(args.jobTitle!.toLowerCase())
      );
    }

    // Apply limit
    if (args.limit && args.limit > 0) {
      filteredSubscribers = filteredSubscribers.slice(0, args.limit);
    }

    return filteredSubscribers;
  }
});

// Get subscribers with their profile information
export const getSubscribersWithProfiles = query({
  args: {
    specialization: v.optional(v.string()),
    jobTitle: v.optional(v.string()),
    limit: v.optional(v.number())
  },
  handler: async (ctx, args) => {
    // Get active subscribers with filtering
    let query = ctx.db
      .query("bookingSubscribers")
      .withIndex("by_active", (q) => q.eq("isActive", true));

    const subscribers = await query.collect();

    // Apply filters
    let filteredSubscribers = subscribers;

    if (args.specialization) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.specialization.toLowerCase().includes(args.specialization!.toLowerCase())
      );
    }

    if (args.jobTitle) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.jobTitle.toLowerCase().includes(args.jobTitle!.toLowerCase())
      );
    }

    // Apply limit
    if (args.limit && args.limit > 0) {
      filteredSubscribers = filteredSubscribers.slice(0, args.limit);
    }

    const subscribersWithProfiles = await Promise.all(
      filteredSubscribers.map(async (subscriber) => {
        const profile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", subscriber.userId))
          .first();

        const reviews = await ctx.db
          .query("providerReviews")
          .withIndex("by_providerId", (q) => q.eq("providerId", subscriber.userId))
          .filter((q) => q.neq(q.field("isFlaggedFraudulent"), true))
          .collect();

        const averageRating = reviews.length > 0
          ? Number((reviews.reduce((acc, r) => acc + r.overallRating, 0) / reviews.length).toFixed(1))
          : (subscriber.averageRating ?? null);

        const tierData = await ctx.db
          .query("providerTierData")
          .withIndex("by_userId", (q) => q.eq("userId", subscriber.userId))
          .first();

        const avatarUrl = profile?.avatar
          ? (profile.avatar.startsWith("http") ? profile.avatar : await ctx.storage.getUrl(profile.avatar))
          : null;


        return {
          subscriber: {
            ...subscriber,
            practiceLocation: subscriber.practiceLocation ?? null,
            consultationModes: subscriber.consultationModes ?? ["ONLINE"],
            specialtiesList: subscriber.specialtiesList ?? (subscriber.specialization ? [subscriber.specialization] : []),
            averageRating,
            reviewsCount: reviews.length,
            yearsOfExperience: tierData?.yearsOfExperience ?? null,
          },
          profile: profile ? {
            name: profile.name,
            username: profile.username,
            avatar: avatarUrl ?? profile.avatar,
          } : null
        };
      })
    );

    return subscribersWithProfiles;
  }
});

// Get a specific subscriber by user ID
export const getSubscriberByUserId = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    if (!subscriber) return null;

    // Aggregate average rating from providerReviews
    const reviews = await ctx.db
      .query("providerReviews")
      .withIndex("by_providerId", (q) => q.eq("providerId", args.userId))
      .filter((q) => q.neq(q.field("isFlaggedFraudulent"), true))
      .collect();

    const computedAverage =
      reviews.length > 0
        ? Number(
            (
              reviews.reduce((acc, r) => acc + r.overallRating, 0) /
              reviews.length
            ).toFixed(1)
          )
        : (subscriber.averageRating ?? null);

    // Tier rating & years of experience from providerTierData
    const tierData = await ctx.db
      .query("providerTierData")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    // Surface active provider badges (e.g. Ambrosia Certified badge)
    const providerBadges = (await ctx.db
      .query("providerBadges")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect()).filter((pb) => pb.isActive);

    const badges = await Promise.all(
      providerBadges.map(async (pb) => {
        const badgeDef = await ctx.db.get(pb.badgeId);
        return {
          id: pb._id,
          badgeId: pb.badgeId,
          name: badgeDef?.name ?? "Ambrosia Certified",
          displayName: badgeDef?.displayName ?? "Certified",
          isCertified: badgeDef?.name?.toLowerCase().includes("certified") ?? true,
        };
      })
    );

    const isCertified = badges.some((b) => b.isCertified) || !!subscriber.isAmbrosiaCertified;

    return {
      ...subscriber,
      averageRating: computedAverage,
      reviewsCount: reviews.length,
      tier: tierData?.tier ?? "sapphire",
      tierStars: tierToStars(tierData?.tier),
      yearsOfExperience: tierData?.yearsOfExperience ?? null,
      certifications: subscriber.certifications ?? [],
      badges,
      isCertified,
    };
  },
});

// Toggle subscriber active status
export const toggleSubscriberStatus = mutation({
  args: {
    isActive: v.boolean()
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!subscriber) {
      throw new Error("Booking subscription not found");
    }

    await ctx.db.patch(subscriber._id, {
      isActive: args.isActive,
      updatedAt: Date.now()
    });

    return subscriber._id;
  }
});

// Get unique specializations for filtering
export const getSpecializations = query({
  args: {},
  handler: async (ctx) => {
    const subscribers = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    const specializations = [...new Set(subscribers.map(sub => sub.specialization))];
    return specializations.sort();
  }
});

// Get unique job titles for filtering
export const getJobTitles = query({
  args: {},
  handler: async (ctx) => {
    const subscribers = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    const jobTitles = [...new Set(subscribers.map(sub => sub.jobTitle))];
    return jobTitles.sort();
  }
});

// Deactivate provider subscription when user account is deactivated
export const deactivateProviderSubscription = mutation({
  args: {
    userId: v.id("users")
  },
  handler: async (ctx, args) => {
    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    if (subscriber) {
      await ctx.db.patch(subscriber._id, {
        isActive: false,
        updatedAt: Date.now()
      });

      // Cancel all pending bookings for this provider
      const pendingBookings = await ctx.db
        .query("bookings")
        .withIndex("by_provider", (q) => q.eq("providerId", args.userId))
        .filter((q) => q.eq(q.field("status"), "PENDING"))
        .collect();

      for (const booking of pendingBookings) {
        await ctx.db.patch(booking._id, {
          status: "CANCELLED",
          updatedAt: Date.now()
        });
      }

      return subscriber._id;
    }

    return null;
  }
});

// Sync profile changes with booking subscriber data
export const syncProfileChanges = mutation({
  args: {
    userId: v.id("users")
  },
  handler: async (ctx, args) => {
    // Get updated profile
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    if (!profile) {
      return null;
    }

    // Get booking subscriber
    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    if (subscriber) {
      // Update subscriber with latest profile info
      await ctx.db.patch(subscriber._id, {
        updatedAt: Date.now()
      });

      return subscriber._id;
    }

    return null;
  }
});

// Get providers with pagination and advanced filtering
export const getProvidersWithPagination = query({
  args: {
    specialization: v.optional(v.string()),
    jobTitle: v.optional(v.string()),
    minPrice: v.optional(v.number()),
    maxPrice: v.optional(v.number()),
    searchTerm: v.optional(v.string()),
    conditionCategory: v.optional(v.string()), // Screen 2 sub-category e.g. "Heart Check-up | Chest Pain"
    conditionCategories: v.optional(v.array(v.string())), // Multi-select sub-categories
    consultationMode: v.optional(v.string()), // "ONLINE" | "IN_PERSON"
    practiceLocation: v.optional(v.string()),
    offset: v.optional(v.number()),
    limit: v.optional(v.number())
  },
  handler: async (ctx, args) => {
    const offset = args.offset || 0;
    const limit = args.limit || 20;

    // Get all active subscribers
    const allSubscribers = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    // Apply filters
    let filteredSubscribers = allSubscribers;

    if (args.specialization) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.specialization.toLowerCase().includes(args.specialization!.toLowerCase())
      );
    }

    if (args.jobTitle) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.jobTitle.toLowerCase().includes(args.jobTitle!.toLowerCase())
      );
    }

    if (args.minPrice !== undefined) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        (sub.oneOnOnePrice || sub.sessionPrice) >= args.minPrice! ||
        (sub.groupSessionPrice || sub.sessionPrice) >= args.minPrice!
      );
    }

    if (args.maxPrice !== undefined) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        (sub.oneOnOnePrice || sub.sessionPrice) <= args.maxPrice! ||
        (sub.groupSessionPrice || sub.sessionPrice) <= args.maxPrice!
      );
    }

    if (args.practiceLocation) {
      const locLower = args.practiceLocation.toLowerCase();
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.practiceLocation?.toLowerCase().includes(locLower)
      );
    }

    if (args.consultationMode) {
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.consultationModes?.includes(args.consultationMode!)
      );
    }

    if (args.conditionCategories && args.conditionCategories.length > 0) {
      const condsLower = args.conditionCategories.map((c) => c.toLowerCase().trim());
      filteredSubscribers = filteredSubscribers.filter((sub) =>
        condsLower.some(
          (condLower) =>
            sub.specialtiesList?.some((s) => s.toLowerCase().includes(condLower)) ||
            sub.specialization.toLowerCase().includes(condLower) ||
            sub.offerDescription.toLowerCase().includes(condLower)
        )
      );
    } else if (args.conditionCategory) {
      const condLower = args.conditionCategory.toLowerCase();
      filteredSubscribers = filteredSubscribers.filter(sub =>
        sub.specialtiesList?.some(s => s.toLowerCase().includes(condLower)) ||
        sub.specialization.toLowerCase().includes(condLower)
      );
    }

    if (args.searchTerm) {
      const searchLower = args.searchTerm.toLowerCase();
      // First pass: filter by subscriber fields including practiceLocation and specialtiesList
      const subscriberFieldMatches = filteredSubscribers.filter(sub =>
        sub.jobTitle.toLowerCase().includes(searchLower) ||
        sub.specialization.toLowerCase().includes(searchLower) ||
        sub.aboutUser.toLowerCase().includes(searchLower) ||
        sub.offerDescription.toLowerCase().includes(searchLower) ||
        (sub.practiceLocation?.toLowerCase().includes(searchLower) ?? false) ||
        (sub.specialtiesList?.some(s => s.toLowerCase().includes(searchLower)) ?? false)
      );

      // If no subscriber-field matches, do a second pass including profile name/username
      if (subscriberFieldMatches.length > 0) {
        filteredSubscribers = subscriberFieldMatches;
      } else {
        // Fetch profiles for remaining subscribers and match against name/username
        const withProfiles = await Promise.all(
          filteredSubscribers.map(async (sub) => {
            const profile = await ctx.db
              .query("profiles")
              .withIndex("by_userId", (q) => q.eq("userId", sub.userId))
              .first();
            return { sub, profile };
          })
        );
        filteredSubscribers = withProfiles
          .filter(({ sub, profile }) =>
            sub.jobTitle.toLowerCase().includes(searchLower) ||
            sub.specialization.toLowerCase().includes(searchLower) ||
            sub.aboutUser.toLowerCase().includes(searchLower) ||
            sub.offerDescription.toLowerCase().includes(searchLower) ||
            (sub.practiceLocation?.toLowerCase().includes(searchLower) ?? false) ||
            (sub.specialtiesList?.some(s => s.toLowerCase().includes(searchLower)) ?? false) ||
            (profile?.name?.toLowerCase().includes(searchLower) ?? false) ||
            (profile?.username?.toLowerCase().includes(searchLower) ?? false)
          )
          .map(({ sub }) => sub);
      }
    }

    // Sort by creation date (newest first)
    filteredSubscribers.sort((a, b) => b.createdAt - a.createdAt);

    // Apply pagination
    const paginatedSubscribers = filteredSubscribers.slice(offset, offset + limit);

    // Get profile and badges information for each subscriber
    const subscribersWithProfiles = await Promise.all(
      paginatedSubscribers.map(async (subscriber) => {
        const profile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", subscriber.userId))
          .first();

        // Calculate average rating if not stored
        let averageRating = subscriber.averageRating ?? null;
        if (averageRating === null) {
          const reviews = await ctx.db
            .query("providerReviews")
            .withIndex("by_providerId", (q) => q.eq("providerId", subscriber.userId))
            .filter((q) => q.neq(q.field("isFlaggedFraudulent"), true))
            .collect();
          if (reviews.length > 0) {
            averageRating = Number(
              (reviews.reduce((acc, r) => acc + r.overallRating, 0) / reviews.length).toFixed(1)
            );
          }
        }

        const providerBadges = await ctx.db
          .query("providerBadges")
          .withIndex("by_userId", (q) => q.eq("userId", subscriber.userId))
          .collect();

        let avatarUrl: string | null = profile?.avatar ?? null;
        if (avatarUrl && !avatarUrl.startsWith("http")) {
          try {
            avatarUrl = await ctx.storage.getUrl(avatarUrl);
          } catch {
            avatarUrl = null;
          }
        }

        return {
          subscriber: {
            ...subscriber,
            averageRating,
          },
          profile: profile ? {
            name: profile.name,
            username: profile.username,
            avatar: profile.avatar,
            avatarUrl,
          } : null,
          isCertified: providerBadges.length > 0,
        };
      })
    );

    return {
      providers: subscribersWithProfiles,
      totalCount: filteredSubscribers.length,
      hasMore: offset + limit < filteredSubscribers.length
    };
  }
});

// Check if a provider is available on a specific date
export const checkProviderAvailability = query({
  args: {
    providerId: v.id("users"),
    date: v.string() // YYYY-MM-DD format
  },
  handler: async (ctx, args) => {
    // Get provider's subscription
    const subscriber = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", args.providerId))
      .first();

    if (!subscriber || !subscriber.isActive) {
      return { available: false, reason: "Provider not found or inactive" };
    }

    // Get day of week for the date
    const date = new Date(args.date);
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayOfWeek = dayNames[date.getDay()] as keyof typeof subscriber.openHours;

    // Check if provider is available on this day
    const daySchedule = subscriber.openHours[dayOfWeek];
    if (!daySchedule.available) {
      return { available: false, reason: "Provider not available on this day" };
    }

    // Get existing bookings for this date
    const existingBookings = await ctx.db
      .query("bookings")
      .withIndex("by_provider_date", (q) =>
        q.eq("providerId", args.providerId).eq("sessionDate", args.date)
      )
      .filter((q) =>
        q.or(
          q.eq(q.field("status"), "CONFIRMED"),
          q.eq(q.field("status"), "PENDING")
        )
      )
      .collect();

    return {
      available: true,
      daySchedule,
      existingBookings: existingBookings.map(booking => ({
        time: booking.sessionTime,
        duration: booking.duration,
        status: booking.status
      }))
    };
  }
});


// ── Admin Provider Certification Management ──────────────────────────────────
async function ensureAmbrosiaCertifiedBadge(ctx: any, adminUserId: any) {
  let badge = await ctx.db
    .query("badges")
    .filter((q: any) => q.eq(q.field("name"), "ambrosia_certified"))
    .first();
  if (!badge) {
    const badgeId = await ctx.db.insert("badges", {
      name: "ambrosia_certified",
      displayName: "Ambrosia Certified",
      description: "Verified and certified Ambrosia healthcare provider",
      iconStorageId: "ambrosia_certified",
      color: "#00E600",
      badgeType: "admin_awarded",
      awardableBy: "platform_admin",
      benefits: { profileBadgeDisplay: true },
      maxAwardsPerProvider: 1,
      currentTotalAwards: 0,
      isActive: true,
      createdBy: adminUserId,
      createdAt: Date.now(),
    });
    badge = await ctx.db.get(badgeId);
  }
  return badge;
}

export const listProvidersForCertification = query({
  args: {},
  handler: async (ctx) => {
    const subs = await ctx.db.query("bookingSubscribers").collect();
    return await Promise.all(
      subs.map(async (sub) => {
        const profile = await ctx.db
          .query("profiles")
          .withIndex("by_userId", (q) => q.eq("userId", sub.userId))
          .first();
        const tierData = await ctx.db
          .query("providerTierData")
          .withIndex("by_userId", (q) => q.eq("userId", sub.userId))
          .first();
        const activeBadges = (await ctx.db
          .query("providerBadges")
          .withIndex("by_userId", (q) => q.eq("userId", sub.userId))
          .collect()).filter((pb) => pb.isActive);
        return {
          _id: sub._id,
          userId: sub.userId,
          name: profile?.name || profile?.username || sub.jobTitle,
          username: profile?.username || "",
          jobTitle: sub.jobTitle,
          specialization: sub.specialization,
          isActive: sub.isActive,
          isCertified: activeBadges.length > 0 || !!sub.isAmbrosiaCertified,
          tier: tierData?.tier ?? "sapphire",
          tierStars: tierToStars(tierData?.tier),
        };
      })
    );
  },
});

export const setProviderCertified = mutation({
  args: {
    userId: v.id("users"),
    certified: v.boolean(),
  },
  handler: async (ctx, args) => {
    const adminUserId = await getAuthUserId(ctx);
    if (!adminUserId) throw new Error("Not authenticated");

    const sub = await ctx.db
      .query("bookingSubscribers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    if (!sub) throw new Error("Provider not found");

    const now = Date.now();
    await ctx.db.patch(sub._id, {
      isAmbrosiaCertified: args.certified,
      updatedAt: now,
    });

    const badge = await ensureAmbrosiaCertifiedBadge(ctx, adminUserId);
    if (badge) {
      const existing = await ctx.db
        .query("providerBadges")
        .withIndex("by_userId_badgeId", (q) =>
          q.eq("userId", args.userId).eq("badgeId", badge._id)
        )
        .first();
      if (args.certified) {
        if (existing) {
          await ctx.db.patch(existing._id, {
            isActive: true,
            revokedAt: undefined,
            revokedBy: undefined,
            revokedReason: undefined,
          });
        } else {
          await ctx.db.insert("providerBadges", {
            userId: args.userId,
            badgeId: badge._id,
            awardedBy: adminUserId,
            awardedByRole: "platform_admin",
            reason: "Admin certified provider",
            isActive: true,
            earnedAt: now,
          });
        }
      } else if (existing) {
        await ctx.db.patch(existing._id, {
          isActive: false,
          revokedAt: now,
          revokedBy: adminUserId,
          revokedReason: "Certification revoked by admin",
        });
      }
    }

    return { success: true, certified: args.certified };
  },
});

export const certifyAllExistingProviders = mutation({
  args: {},
  handler: async (ctx) => {
    const adminUserId = await getAuthUserId(ctx);
    const now = Date.now();
    const subs = await ctx.db.query("bookingSubscribers").collect();
    let badge: any = null;
    if (adminUserId) {
      badge = await ensureAmbrosiaCertifiedBadge(ctx, adminUserId);
    }

    let updated = 0;
    for (const sub of subs) {
      await ctx.db.patch(sub._id, {
        isAmbrosiaCertified: true,
        updatedAt: now,
      });
      if (badge) {
        const existing = await ctx.db
          .query("providerBadges")
          .withIndex("by_userId_badgeId", (q) =>
            q.eq("userId", sub.userId).eq("badgeId", badge._id)
          )
          .first();
        if (existing) {
          if (!existing.isActive) {
            await ctx.db.patch(existing._id, { isActive: true });
          }
        } else {
          await ctx.db.insert("providerBadges", {
            userId: sub.userId,
            badgeId: badge._id,
            awardedBy: adminUserId || "system",
            awardedByRole: "platform_admin",
            reason: "Existing provider certified",
            isActive: true,
            earnedAt: now,
          });
        }
      }
      updated++;
    }
    return { updated };
  },
});
