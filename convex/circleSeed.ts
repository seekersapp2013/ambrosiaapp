/**
 * Circle Purge & Seeding Engine — Convex
 *
 * Provides dedicated mutations to:
 * 1. purgeAllCircles: Cleanly removes legacy/test circles, memberships, and messages.
 * 2. seedCategoryCircles: Creates 8 verified public circles aligned with the 8 health categories.
 *
 * Can be run from the CLI via:
 *   npx convex run circleSeed:purgeAllCircles
 *   npx convex run circleSeed:seedCategoryCircles
 */

import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { Id } from "./_generated/dataModel";

// ── 1. Purge All Circles ──────────────────────────────────────────────────────
export const purgeAllCircles = mutation({
  args: {
    preserveSpecial: v.optional(v.boolean()), // Set to true to preserve 1-on-1 consultation / referral circles
  },
  handler: async (ctx, args) => {
    const allCircles = await ctx.db.query("circles").collect();
    
    let deletedCircles = 0;
    let deletedMembers = 0;
    let deletedMessages = 0;

    for (const circle of allCircles) {
      // By default, purge everything so user gets a 100% clean slate. Only preserve if explicitly requested.
      if (args.preserveSpecial && (circle.isConsultationCircle || circle.isReferralCircle)) {
        continue;
      }

      // Delete circle members
      const members = await ctx.db
        .query("circleMembers")
        .withIndex("by_circle", (q) => q.eq("circleId", circle._id))
        .collect();
      for (const m of members) {
        await ctx.db.delete(m._id);
        deletedMembers++;
      }

      // Delete circle messages and reactions
      const messages = await ctx.db
        .query("circleMessages")
        .withIndex("by_circle", (q) => q.eq("circleId", circle._id))
        .collect();
      for (const msg of messages) {
        const reactions = await ctx.db
          .query("circleMessageReactions")
          .withIndex("by_message", (q) => q.eq("messageId", msg._id))
          .collect();
        for (const r of reactions) {
          await ctx.db.delete(r._id);
        }
        await ctx.db.delete(msg._id);
        deletedMessages++;
      }

      // Delete circle invites
      const invites = await ctx.db
        .query("circleInvites")
        .withIndex("by_circle", (q) => q.eq("circleId", circle._id))
        .collect();
      for (const inv of invites) {
        await ctx.db.delete(inv._id);
      }

      // Delete circle live rooms
      const rooms = await ctx.db
        .query("circleRooms")
        .withIndex("by_circle", (q) => q.eq("circleId", circle._id))
        .collect();
      for (const room of rooms) {
        await ctx.db.delete(room._id);
      }

      // Delete expert requests for this circle
      const expertReqs = await ctx.db
        .query("expertRequests")
        .withIndex("by_circle", (q) => q.eq("circleId", circle._id))
        .collect();
      for (const req of expertReqs) {
        const apps = await ctx.db
          .query("expertApplications")
          .withIndex("by_request", (q) => q.eq("requestId", req._id))
          .collect();
        for (const app of apps) {
          await ctx.db.delete(app._id);
        }
        await ctx.db.delete(req._id);
      }

      // Delete content approvals for this circle
      const approvals = await ctx.db
        .query("contentApprovals")
        .withIndex("by_content", (q) =>
          q.eq("contentType", "circle").eq("contentId", circle._id)
        )
        .collect();
      for (const a of approvals) {
        await ctx.db.delete(a._id);
      }

      // Delete circle record itself
      await ctx.db.delete(circle._id);
      deletedCircles++;
    }

    return {
      success: true,
      deletedCircles,
      deletedMembers,
      deletedMessages,
      message: `Purged ${deletedCircles} circles, ${deletedMembers} memberships, and ${deletedMessages} messages.`,
    };
  },
});

// ── 2. Seed Baseline Circles Matching Categories ──────────────────────────────
export const seedCategoryCircles = mutation({
  args: {
    creatorId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Find or use creator
    let userId = args.creatorId;
    if (!userId) {
      const firstUser = await ctx.db.query("users").first();
      if (!firstUser) {
        throw new Error("No users found in database. Create or register a user first.");
      }
      userId = firstUser._id;
    }

    // 2. Ensure categories exist in DB
    const existingCategories = await ctx.db.query("categories").collect();
    const categoryMap = new Map<string, Id<"categories">>();

    if (existingCategories.length === 0) {
      // Seed default categories first
      const BASELINE_CATEGORIES = [
        { name: "General Health", slug: "general-health", description: "Primary care, health checklists, preventative wellness & checkups", color: "#00E600", sortOrder: 1 },
        { name: "Men's Health", slug: "mens-health", description: "Male wellness, prostate care, fitness, and men's mental health", color: "#559EFD", sortOrder: 2 },
        { name: "Women's Health", slug: "womens-health", description: "Reproductive care, maternal wellness, prenatal health & menopause", color: "#FFB800", sortOrder: 3 },
        { name: "Kids Health", slug: "kids-health", description: "Pediatrics, childhood growth, immunization, and parent guidance", color: "#D60A1D", sortOrder: 4 },
        { name: "Heart Check-up | Chest Pain", slug: "heart-checkup-chest-pain", description: "Palpitations | Blood Pressure, Heart Rhythm, Cholesterol & Risk", color: "#EF4444", sortOrder: 5 },
        { name: "Mental & Emotional Wellness", slug: "mental-health", description: "Anxiety, depression, psychological therapy & peer support", color: "#8B5CF6", sortOrder: 6 },
        { name: "Food & Nutrition", slug: "nutrition-wellness", description: "Dietary habits, clinical nutrition, metabolic control & wellness", color: "#10B981", sortOrder: 7 },
        { name: "Sexual & Reproductive Health", slug: "sexual-reproductive-health", description: "Safe health practices, family planning, STI care & fertility", color: "#EC4899", sortOrder: 8 },
      ];

      for (const cat of BASELINE_CATEGORIES) {
        const id = await ctx.db.insert("categories", {
          ...cat,
          isActive: true,
          applicableTo: ["circles", "content", "bookings"],
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
        });
        categoryMap.set(cat.name.toLowerCase(), id);
      }
    } else {
      for (const cat of existingCategories) {
        categoryMap.set(cat.name.toLowerCase(), cat._id);
      }
    }

    // 3. Define 8 high-quality baseline circles
    const CIRCLE_DEFS = [
      {
        name: "Primary Care & Preventative Wellness",
        category: "General Health",
        categories: ["General Health", "Food & Nutrition"],
        subtitle: "Dr. Aisha Bello · Family Medicine",
        description: "Join conversations on primary healthcare, daily wellness routines, routine screenings, and practical preventative health guidance.",
        coverImage: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=800&q=80",
        currentMembers: 342,
        tags: ["primary-care", "wellness", "checkup", "health"],
      },
      {
        name: "Men's Health & Prostate Care",
        category: "Men's Health",
        categories: ["Men's Health", "General Health"],
        subtitle: "Dr. Chidi Okafor · Urologist",
        description: "A safe, supportive space for men discussing fitness, mental resilience, prostate wellness, and routine health checks.",
        coverImage: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=800&q=80",
        currentMembers: 518,
        tags: ["mens-health", "prostate", "fitness", "wellness"],
      },
      {
        name: "Women's Health & Maternal Care",
        category: "Women's Health",
        categories: ["Women's Health", "Sexual & Reproductive Health"],
        subtitle: "Dr. Grace Mensah · OB/GYN",
        description: "Reliable healthcare tips, hormonal balance, prenatal to postpartum care, and open discussions guided by women's health specialists.",
        coverImage: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80",
        currentMembers: 820,
        tags: ["womens-health", "maternal", "menopause", "pregnancy"],
      },
      {
        name: "Pediatrics & Childhood Wellbeing",
        category: "Kids Health",
        categories: ["Kids Health", "General Health"],
        subtitle: "Prof. Tunji Asebe · Pediatrician",
        description: "Essential developmental phases, childhood immunization, nutritional support, and parent guidance from certified pediatric doctors.",
        coverImage: "https://images.unsplash.com/photo-1485546246426-74dc88dec4d9?auto=format&fit=crop&w=800&q=80",
        currentMembers: 410,
        tags: ["pediatrics", "kids-health", "immunization", "parenting"],
      },
      {
        name: "Cardiology & Blood Pressure Support",
        category: "Heart Check-up | Chest Pain",
        categories: ["Heart Check-up | Chest Pain", "General Health"],
        subtitle: "Dr. Kwame Mensah · Cardiologist",
        description: "Understanding heart palpitations, maintaining optimal blood pressure, cholesterol management, and cardiac health checkups.",
        coverImage: "https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?auto=format&fit=crop&w=800&q=80",
        currentMembers: 625,
        tags: ["cardiology", "heart", "blood-pressure", "cholesterol"],
      },
      {
        name: "Mental Health & Emotional Wellness",
        category: "Mental & Emotional Wellness",
        categories: ["Mental & Emotional Wellness", "General Health"],
        subtitle: "Dr. Sarah Alabi · Clinical Psychologist",
        description: "Managing anxiety, stress relief techniques, mindful mental well-being, and compassionate peer support in a judgment-free circle.",
        coverImage: "https://images.unsplash.com/photo-1544027993-37dbfe43562a?auto=format&fit=crop&w=800&q=80",
        currentMembers: 780,
        tags: ["mental-health", "therapy", "wellness", "mindfulness"],
      },
      {
        name: "Clinical Nutrition & Metabolic Control",
        category: "Food & Nutrition",
        categories: ["Food & Nutrition", "General Health"],
        subtitle: "Kemi Adeyemi · Registered Dietitian",
        description: "Evidence-based nutrition, metabolic management, meal planning, and wholesome lifestyle choices for longevity and sustained vitality.",
        coverImage: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=800&q=80",
        currentMembers: 935,
        tags: ["nutrition", "diet", "metabolism", "wellness"],
      },
      {
        name: "Sexual & Reproductive Health",
        category: "Sexual & Reproductive Health",
        categories: ["Sexual & Reproductive Health", "Women's Health"],
        subtitle: "Dr. Nneka Umeh · Reproductive Specialist",
        description: "Confidential discussions on safe sexual practices, fertility guidance, family planning, and preventive reproductive screenings.",
        coverImage: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=800&q=80",
        currentMembers: 490,
        tags: ["sexual-health", "fertility", "family-planning", "reproduction"],
      },
    ];

    const seededCircles = [];

    for (const def of CIRCLE_DEFS) {
      // Resolve categoryIds from categories array
      const catIds: Id<"categories">[] = [];
      for (const catName of def.categories) {
        const id = categoryMap.get(catName.toLowerCase());
        if (id) catIds.push(id);
      }

      // Create Parent Circle
      const circleId = await ctx.db.insert("circles", {
        name: def.name,
        description: def.description,
        subtitle: def.subtitle,
        category: def.category,
        categories: def.categories,
        categoryIds: catIds.length > 0 ? catIds : undefined,
        creatorId: userId,
        type: "PUBLIC",
        accessType: "FREE",
        currentMembers: def.currentMembers,
        coverImage: def.coverImage,
        tags: def.tags,
        isActive: true,
        postingPermission: "EVERYONE",
        approvalStatus: "APPROVED",
        createdAt: now,
      });

      // Add creator as member of parent circle
      await ctx.db.insert("circleMembers", {
        circleId,
        userId,
        role: "CREATOR",
        joinedAt: now,
        lastActiveAt: now,
        isActive: true,
      });

      // Sub-circle 1: Announcements (admin only)
      const announcementsId = await ctx.db.insert("circles", {
        name: "Announcements",
        description: `Official announcements for ${def.name}`,
        creatorId: userId,
        type: "PRIVATE",
        accessType: "FREE",
        currentMembers: 1,
        tags: [],
        isActive: true,
        postingPermission: "ADMINS_ONLY",
        approvalStatus: "NOT_REQUIRED",
        createdAt: now,
        parentCircleId: circleId,
        isDefault: true,
        subCircleOrder: 0,
        subCircleType: "ANNOUNCEMENT",
      });

      await ctx.db.insert("circleMembers", {
        circleId: announcementsId,
        userId,
        role: "CREATOR",
        joinedAt: now,
        lastActiveAt: now,
        isActive: true,
      });

      // Sub-circle 2: General (open to everyone)
      const generalId = await ctx.db.insert("circles", {
        name: "General",
        description: `General discussions for ${def.name}`,
        creatorId: userId,
        type: "PUBLIC",
        accessType: "FREE",
        currentMembers: 1,
        tags: [],
        isActive: true,
        postingPermission: "EVERYONE",
        approvalStatus: "NOT_REQUIRED",
        createdAt: now,
        parentCircleId: circleId,
        isDefault: true,
        subCircleOrder: 1,
        subCircleType: "GENERAL",
      });

      await ctx.db.insert("circleMembers", {
        circleId: generalId,
        userId,
        role: "CREATOR",
        joinedAt: now,
        lastActiveAt: now,
        isActive: true,
      });

      seededCircles.push({
        circleId,
        name: def.name,
        category: def.category,
      });
    }

    return {
      success: true,
      count: seededCircles.length,
      circles: seededCircles,
      message: `Successfully seeded ${seededCircles.length} circles with categories and sub-circles.`,
    };
  },
});
