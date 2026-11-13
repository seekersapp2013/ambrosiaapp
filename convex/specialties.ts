import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { isAdmin } from "./moderationHelpers";

const CURATED_SPECIALTIES = [
  {
    name: "General Practice",
    slug: "general-practice",
    description: "Primary and family care for everyday health concerns",
    displayOrder: 1,
    conditions: [
      "General Check-up | Wellness",
      "Fever & Infections",
      "Fatigue & General Malaise",
      "Prescription Refill",
      "Other Health Concern",
    ],
  },
  {
    name: "Cardiology",
    slug: "cardiology",
    description: "Heart and cardiovascular system care",
    displayOrder: 2,
    conditions: [
      "Heart Check-up | Chest Pain",
      "Palpitations | Blood Pressure",
      "Heart Rhythm | Cholesterol & Risk",
      "Breathlessness | Heart Failure",
      "Heart & Fitness | Other Concern",
    ],
  },
  {
    name: "Obstetrics & Gynaecology",
    slug: "obstetrics-gynaecology",
    description: "Women's reproductive health and pregnancy",
    displayOrder: 3,
    conditions: [
      "Routine Screening | Pap Smear",
      "Pregnancy & Prenatal Care",
      "Menstrual Health & Pain",
      "Fertility & Family Planning",
      "Menopause & Hormonal Health",
    ],
  },
  {
    name: "Pediatrics",
    slug: "pediatrics",
    description: "Infant, child, and adolescent healthcare",
    displayOrder: 4,
    conditions: [
      "Well-Child Exam & Growth Check",
      "Vaccination Advice",
      "Childhood Infections & Fever",
      "Nutrition & Feeding Concerns",
      "Development & Behavioral Concerns",
    ],
  },
  {
    name: "Dermatology",
    slug: "dermatology",
    description: "Skin, hair, and nail conditions",
    displayOrder: 5,
    conditions: [
      "Acne & Blemishes",
      "Rashes & Eczema",
      "Mole & Skin Check",
      "Hair Loss & Scalp Health",
      "Allergies & Skin Sensitivity",
    ],
  },
  {
    name: "Mental Health",
    slug: "mental-health",
    description: "Psychological, emotional, and behavioral well-being",
    displayOrder: 6,
    conditions: [
      "Anxiety & Stress Management",
      "Depression & Low Mood",
      "Sleep Disorders & Insomnia",
      "Relationship & Family Support",
      "Therapy & Counseling",
    ],
  },
  {
    name: "Food Nutritionist",
    slug: "food-nutritionist",
    description: "Dietary, metabolic, and lifestyle nutrition",
    displayOrder: 7,
    conditions: [
      "Weight Management",
      "Dietary Plan for Diabetes/Hypertension",
      "Gut Health & Digestive Wellness",
      "Sports & Athletic Nutrition",
      "Custom Meal Planning",
    ],
  },
  {
    name: "Neurology",
    slug: "neurology",
    description: "Brain, spine, and nervous system disorders",
    displayOrder: 8,
    conditions: [
      "Migraines & Chronic Headaches",
      "Dizziness & Vertigo",
      "Numbness & Nerve Pain",
      "Memory & Cognitive Health",
      "Movement & Tremor Assessment",
    ],
  },
  {
    name: "Fitness Coach",
    slug: "fitness-coach",
    description: "Physical training, rehabilitation, and fitness",
    displayOrder: 9,
    conditions: [
      "Personalized Workout Plan",
      "Post-Injury Rehabilitation",
      "Core & Posture Strengthening",
      "Strength & Conditioning",
      "Cardiovascular Endurance",
    ],
  },
  {
    name: "Veterinary",
    slug: "veterinary",
    description: "Animal and pet health and wellness",
    displayOrder: 10,
    conditions: [
      "General Pet Wellness Check",
      "Vaccination & Preventive Care",
      "Pet Nutrition & Weight",
      "Behavioral Consultation",
      "Skin & Coat Concerns",
    ],
  },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * ── Query all active specialty categories (Screen 1 - Specialty Hub Grid) ────────
 */
export const getSpecialtyCategories = query({
  args: {
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const categories = args.includeInactive
      ? await ctx.db.query("specialtyCategories").withIndex("by_order").collect()
      : await ctx.db
          .query("specialtyCategories")
          .withIndex("by_active", (q) => q.eq("isActive", true))
          .collect();

    const resolved = await Promise.all(
      categories.map(async (cat) => {
        let imageUrl = cat.coverImage ?? null;
        if (cat.coverImage && !cat.coverImage.startsWith("http")) {
          try {
            imageUrl = await ctx.storage.getUrl(cat.coverImage);
          } catch {
            imageUrl = cat.coverImage;
          }
        }
        return {
          ...cat,
          coverImageUrl: imageUrl,
        };
      })
    );

    return resolved;
  },
});

/**
 * ── Query conditions for a given specialty category (Screen 2 - Booking Categories) ──
 */
export const getSpecialtyConditions = query({
  args: {
    specialtyCategoryId: v.optional(v.id("specialtyCategories")),
    specialtySlug: v.optional(v.string()),
    specialtyName: v.optional(v.string()),
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let categoryId = args.specialtyCategoryId;

    if (!categoryId && args.specialtySlug) {
      const cat = await ctx.db
        .query("specialtyCategories")
        .withIndex("by_slug", (q) => q.eq("slug", args.specialtySlug!))
        .first();
      if (cat) {
        categoryId = cat._id;
      }
    }

    if (!categoryId && args.specialtyName) {
      const targetLower = args.specialtyName.toLowerCase().trim();
      const allCats = await ctx.db.query("specialtyCategories").collect();
      const matched = allCats.find(
        (c) => c.name.toLowerCase().trim() === targetLower
      );
      if (matched) {
        categoryId = matched._id;
      }
    }

    if (!categoryId) {
      return [];
    }

    const conditions = await ctx.db
      .query("specialtyConditions")
      .withIndex("by_category_order", (q) => q.eq("specialtyCategoryId", categoryId!))
      .collect();

    if (args.includeInactive) {
      return conditions;
    }

    return conditions.filter((c) => c.isActive);
  },
});

/**
 * ── Query all specialty categories with their booking conditions (Admin Panel) ──
 */
export const listAllBookingCategoriesForAdmin = query({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db
      .query("specialtyCategories")
      .withIndex("by_order")
      .collect();

    const allConditions = await ctx.db.query("specialtyConditions").collect();

    return categories.map((cat) => {
      const conditions = allConditions
        .filter((cond) => cond.specialtyCategoryId === cat._id)
        .sort((a, b) => a.displayOrder - b.displayOrder);
      return {
        ...cat,
        conditions,
      };
    });
  },
});

/**
 * ── Admin: Create a new booking category (condition) under a specialty ──
 */
export const createSpecialtyCondition = mutation({
  args: {
    specialtyCategoryId: v.id("specialtyCategories"),
    name: v.string(),
    description: v.optional(v.string()),
    displayOrder: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Unauthorized: Admin access required");
    }

    const existing = await ctx.db
      .query("specialtyConditions")
      .withIndex("by_category", (q) =>
        q.eq("specialtyCategoryId", args.specialtyCategoryId)
      )
      .collect();

    const duplicate = existing.find(
      (c) => c.name.toLowerCase().trim() === args.name.toLowerCase().trim()
    );
    if (duplicate) {
      throw new Error(`Booking category "${args.name}" already exists in this specialty.`);
    }

    const now = Date.now();
    const id = await ctx.db.insert("specialtyConditions", {
      specialtyCategoryId: args.specialtyCategoryId,
      name: args.name.trim(),
      description: args.description?.trim() || undefined,
      displayOrder: args.displayOrder ?? existing.length + 1,
      isActive: args.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    });

    return id;
  },
});

/**
 * ── Admin: Create a new top-level specialty category ──
 */
export const createSpecialtyCategory = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    displayOrder: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Unauthorized: Admin access required");
    }

    const slug = slugify(args.name);
    const existing = await ctx.db
      .query("specialtyCategories")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    if (existing) {
      throw new Error(`Specialty "${args.name}" already exists.`);
    }

    const all = await ctx.db.query("specialtyCategories").collect();
    const now = Date.now();
    return await ctx.db.insert("specialtyCategories", {
      name: args.name.trim(),
      slug,
      description: args.description?.trim() || undefined,
      displayOrder: args.displayOrder ?? all.length + 1,
      isActive: args.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/**
 * ── Admin: Update a booking category (condition) ──
 */
export const updateSpecialtyCondition = mutation({
  args: {
    id: v.id("specialtyConditions"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    displayOrder: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Unauthorized: Admin access required");
    }

    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Booking category not found");

    const patch: Record<string, any> = { updatedAt: Date.now() };
    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.description !== undefined) patch.description = args.description.trim() || undefined;
    if (args.displayOrder !== undefined) patch.displayOrder = args.displayOrder;
    if (args.isActive !== undefined) patch.isActive = args.isActive;

    await ctx.db.patch(args.id, patch);
    return args.id;
  },
});

/**
 * ── Admin: Toggle active status of a booking category (condition) ──
 */
export const toggleSpecialtyConditionStatus = mutation({
  args: { id: v.id("specialtyConditions") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Unauthorized: Admin access required");
    }

    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Booking category not found");

    await ctx.db.patch(args.id, {
      isActive: !existing.isActive,
      updatedAt: Date.now(),
    });
    return !existing.isActive;
  },
});

/**
 * ── Admin: Delete a booking category (condition) ──
 */
export const deleteSpecialtyCondition = mutation({
  args: { id: v.id("specialtyConditions") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await isAdmin(ctx, userId))) {
      throw new Error("Unauthorized: Admin access required");
    }

    await ctx.db.delete(args.id);
    return { deleted: true };
  },
});

/**
 * ── Seed curated specialties and condition sub-categories (Idempotent upsert) ──
 */
export const seedSpecialtyCategoriesAndConditions = mutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let categoriesCount = 0;
    let conditionsCount = 0;

    for (const spec of CURATED_SPECIALTIES) {
      let cat = await ctx.db
        .query("specialtyCategories")
        .withIndex("by_slug", (q) => q.eq("slug", spec.slug))
        .first();

      let catId = cat?._id;
      if (!catId) {
        catId = await ctx.db.insert("specialtyCategories", {
          name: spec.name,
          slug: spec.slug,
          description: spec.description,
          displayOrder: spec.displayOrder,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        });
        categoriesCount++;
      }

      const existingConds = await ctx.db
        .query("specialtyConditions")
        .withIndex("by_category", (q) => q.eq("specialtyCategoryId", catId!))
        .collect();

      let condOrder = existingConds.length + 1;
      for (const condName of spec.conditions) {
        const alreadyExists = existingConds.some(
          (c) => c.name.toLowerCase().trim() === condName.toLowerCase().trim()
        );
        if (!alreadyExists) {
          await ctx.db.insert("specialtyConditions", {
            specialtyCategoryId: catId!,
            name: condName,
            displayOrder: condOrder++,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          });
          conditionsCount++;
        }
      }
    }

    return {
      message:
        categoriesCount === 0 && conditionsCount === 0
          ? "All specialty categories and booking conditions are already seeded."
          : `Seeded ${categoriesCount} specialties and ${conditionsCount} booking categories.`,
      seeded: categoriesCount > 0 || conditionsCount > 0,
      categoriesCount,
      conditionsCount,
    };
  },
});
