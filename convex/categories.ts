import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { isAdmin, isPrimaryAdmin } from "./moderationHelpers";

// Helper to normalize slugs: "Men's Health" -> "mens-health"
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// ── 1. Query: List all or active categories with usage counts ────────────────
export const listCategories = query({
  args: {
    activeOnly: v.optional(v.boolean()),
    applicableTo: v.optional(v.string()), // e.g. "circles" | "content" | "bookings"
  },
  handler: async (ctx, args) => {
    let catQuery = ctx.db.query("categories");

    let categories = await catQuery.collect();

    if (args.activeOnly) {
      categories = categories.filter((c) => c.isActive);
    }

    if (args.applicableTo) {
      categories = categories.filter(
        (c) => !c.applicableTo || c.applicableTo.includes(args.applicableTo!)
      );
    }

    // Sort by sortOrder ascending, then name
    categories.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }
      return a.name.localeCompare(b.name);
    });

    return categories;
  },
});

// ── 2. Query: List categories with usage stats (Admin Dashboard) ─────────────
export const listCategoriesWithStats = query({
  handler: async (ctx) => {
    const categories = await ctx.db.query("categories").collect();

    // Sort by sortOrder ascending
    categories.sort((a, b) => a.sortOrder - b.sortOrder);

    // Compute live usage stats for each category
    const enriched = await Promise.all(
      categories.map(async (cat) => {
        // Match circles by category ID, slug, or name
        const circles = await ctx.db
          .query("circles")
          .filter((q) =>
            q.or(
              q.eq(q.field("category"), cat.slug),
              q.eq(q.field("category"), cat.name),
              q.eq(q.field("category"), cat.name.toUpperCase().replace(/\s+/g, "_"))
            )
          )
          .collect();

        // Also check circles with multi-category array
        const circlesWithMulti = await ctx.db
          .query("circles")
          .filter((q) => q.neq(q.field("categories"), undefined))
          .collect();

        const multiCircleCount = circlesWithMulti.filter(
          (c) =>
            (c.categoryIds && c.categoryIds.includes(cat._id)) ||
            (c.categories && (c.categories.includes(cat.name) || c.categories.includes(cat.slug)))
        ).length;

        const totalCircles = Math.max(circles.length, multiCircleCount);

        // Match articles
        const articles = await ctx.db
          .query("articles")
          .filter((q) => q.neq(q.field("categories"), undefined))
          .collect();
        const articleCount = articles.filter(
          (a) =>
            (a.categoryIds && a.categoryIds.includes(cat._id)) ||
            (a.categories && (a.categories.includes(cat.name) || a.categories.includes(cat.slug)))
        ).length;

        // Match reels
        const reels = await ctx.db
          .query("reels")
          .filter((q) => q.neq(q.field("categories"), undefined))
          .collect();
        const reelCount = reels.filter(
          (r) =>
            (r.categoryIds && r.categoryIds.includes(cat._id)) ||
            (r.categories && (r.categories.includes(cat.name) || r.categories.includes(cat.slug)))
        ).length;

        return {
          ...cat,
          circleCount: totalCircles,
          articleCount,
          reelCount,
          totalUsage: totalCircles + articleCount + reelCount,
        };
      })
    );

    return enriched;
  },
});

// ── 3. Query: Get single category by ID ──────────────────────────────────────
export const getCategoryById = query({
  args: { categoryId: v.id("categories") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.categoryId);
  },
});

// ── 4. Mutation: Create category (Admin only) ─────────────────────────────────
export const createCategory = mutation({
  args: {
    name: v.string(),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    color: v.string(),
    icon: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
    applicableTo: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const hasAdmin = (await isAdmin(ctx, userId)) || (await isPrimaryAdmin(ctx, userId));
    if (!hasAdmin) {
      throw new Error("Only platform administrators can manage categories.");
    }

    const trimmedName = args.name.trim();
    if (!trimmedName) {
      throw new Error("Category name is required");
    }

    const slug = (args.slug?.trim() || slugify(trimmedName)).toLowerCase();

    // Check slug collision
    const existing = await ctx.db
      .query("categories")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();

    if (existing) {
      throw new Error(`A category with slug '${slug}' already exists.`);
    }

    // Default sortOrder to highest + 1
    let sortOrder = args.sortOrder;
    if (sortOrder === undefined) {
      const all = await ctx.db.query("categories").collect();
      const maxOrder = all.reduce((max, c) => Math.max(max, c.sortOrder ?? 0), 0);
      sortOrder = maxOrder + 1;
    }

    const now = Date.now();
    const categoryId = await ctx.db.insert("categories", {
      name: trimmedName,
      slug,
      description: args.description?.trim(),
      color: args.color.trim() || "#559EFD",
      icon: args.icon?.trim() || "medical-outline",
      sortOrder,
      isActive: true,
      applicableTo: args.applicableTo || ["circles", "content", "bookings"],
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    return { categoryId, slug };
  },
});

// ── 5. Mutation: Update category (Admin only) ─────────────────────────────────
export const updateCategory = mutation({
  args: {
    categoryId: v.id("categories"),
    name: v.optional(v.string()),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    color: v.optional(v.string()),
    icon: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
    applicableTo: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const hasAdmin = (await isAdmin(ctx, userId)) || (await isPrimaryAdmin(ctx, userId));
    if (!hasAdmin) {
      throw new Error("Only platform administrators can manage categories.");
    }

    const cat = await ctx.db.get(args.categoryId);
    if (!cat) throw new Error("Category not found");

    const patch: any = { updatedAt: Date.now() };

    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.description !== undefined) patch.description = args.description.trim();
    if (args.color !== undefined) patch.color = args.color.trim();
    if (args.icon !== undefined) patch.icon = args.icon.trim();
    if (args.sortOrder !== undefined) patch.sortOrder = args.sortOrder;
    if (args.isActive !== undefined) patch.isActive = args.isActive;
    if (args.applicableTo !== undefined) patch.applicableTo = args.applicableTo;

    if (args.slug !== undefined) {
      const newSlug = slugify(args.slug);
      if (newSlug !== cat.slug) {
        const existing = await ctx.db
          .query("categories")
          .withIndex("by_slug", (q) => q.eq("slug", newSlug))
          .first();
        if (existing && existing._id !== cat._id) {
          throw new Error(`Slug '${newSlug}' is already in use by another category.`);
        }
        patch.slug = newSlug;
      }
    }

    await ctx.db.patch(args.categoryId, patch);
    return { success: true };
  },
});

// ── 6. Mutation: Toggle active status (Admin only) ───────────────────────────
export const toggleCategoryStatus = mutation({
  args: {
    categoryId: v.id("categories"),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const hasAdmin = (await isAdmin(ctx, userId)) || (await isPrimaryAdmin(ctx, userId));
    if (!hasAdmin) throw new Error("Only platform administrators can toggle categories.");

    await ctx.db.patch(args.categoryId, {
      isActive: args.isActive,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

// ── 7. Mutation: Delete category (Admin only) ─────────────────────────────────
export const deleteCategory = mutation({
  args: { categoryId: v.id("categories") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const hasAdmin = (await isAdmin(ctx, userId)) || (await isPrimaryAdmin(ctx, userId));
    if (!hasAdmin) throw new Error("Only platform administrators can delete categories.");

    await ctx.db.delete(args.categoryId);
    return { success: true };
  },
});

// ── 8. Mutation: Seed default baseline medical categories ─────────────────────
export const seedDefaultCategories = mutation({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const existingCount = (await ctx.db.query("categories").collect()).length;
    if (existingCount > 0) {
      return { message: "Categories already initialized", count: existingCount };
    }

    const BASELINE_CATEGORIES = [
      {
        name: "General Health",
        slug: "general-health",
        description: "Primary care, health checklists, preventative wellness & checkups",
        color: "#00E600",
        icon: "medkit",
        sortOrder: 1,
      },
      {
        name: "Men's Health",
        slug: "mens-health",
        description: "Male wellness, prostate care, fitness, and men's mental health",
        color: "#559EFD",
        icon: "male",
        sortOrder: 2,
      },
      {
        name: "Women's Health",
        slug: "womens-health",
        description: "Reproductive care, maternal wellness, prenatal health & menopause",
        color: "#FFB800",
        icon: "female",
        sortOrder: 3,
      },
      {
        name: "Kids Health",
        slug: "kids-health",
        description: "Pediatrics, childhood growth, immunization, and parent guidance",
        color: "#D60A1D",
        icon: "happy-outline",
        sortOrder: 4,
      },
      {
        name: "Heart Check-up | Chest Pain",
        slug: "heart-checkup-chest-pain",
        description: "Palpitations | Blood Pressure, Heart Rhythm, Cholesterol & Risk",
        color: "#EF4444",
        icon: "heart",
        sortOrder: 5,
      },
      {
        name: "Mental & Emotional Wellness",
        slug: "mental-health",
        description: "Anxiety, depression, psychological therapy & peer support",
        color: "#8B5CF6",
        icon: "fitness-outline",
        sortOrder: 6,
      },
      {
        name: "Food & Nutrition",
        slug: "nutrition-wellness",
        description: "Dietary habits, clinical nutrition, metabolic control & wellness",
        color: "#10B981",
        icon: "nutrition",
        sortOrder: 7,
      },
      {
        name: "Sexual & Reproductive Health",
        slug: "sexual-reproductive-health",
        description: "Safe health practices, family planning, STI care & fertility",
        color: "#EC4899",
        icon: "shield-checkmark-outline",
        sortOrder: 8,
      },
    ];

    const now = Date.now();
    for (const cat of BASELINE_CATEGORIES) {
      await ctx.db.insert("categories", {
        ...cat,
        isActive: true,
        applicableTo: ["circles", "content", "bookings"],
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { message: "Baseline categories seeded successfully", count: BASELINE_CATEGORIES.length };
  },
});
