import { v } from "convex/values";
import { query, mutation, internalQuery } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

function buildLocationKey(args: {
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  displayName?: string;
}): { locationKey: string; displayName: string } {
  const city = args.city?.trim();
  const region = args.region?.trim();
  const country = args.country?.trim();
  const code = args.countryCode?.trim()?.toUpperCase();

  const parts = [city, region, country || code].filter(Boolean);
  const displayName =
    args.displayName?.trim() ||
    (parts.length > 0 ? parts.join(", ") : "Unknown Location");

  const keyParts = [
    city?.toLowerCase(),
    (code || country)?.toLowerCase(),
  ].filter(Boolean);

  const locationKey =
    keyParts.length > 0
      ? keyParts.join(",")
      : displayName.toLowerCase().replace(/\s+/g, "_");

  return { locationKey, displayName };
}

/**
 * Records or updates the user's current geolocation and increments visitCount
 * for frequent-location AI recommendations.
 */
export const recordUserLocation = mutation({
  args: {
    city: v.optional(v.string()),
    region: v.optional(v.string()),
    country: v.optional(v.string()),
    countryCode: v.optional(v.string()),
    displayName: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const now = Date.now();
    const { locationKey, displayName } = buildLocationKey(args);

    // Clear previous isCurrent flags
    const currentRows = await ctx.db
      .query("userLocations")
      .withIndex("by_user_current", (q) =>
        q.eq("userId", userId).eq("isCurrent", true)
      )
      .collect();

    for (const row of currentRows) {
      if (row.locationKey !== locationKey) {
        await ctx.db.patch(row._id, { isCurrent: false });
      }
    }

    // Check if this location already exists for the user
    const existing = await ctx.db
      .query("userLocations")
      .withIndex("by_user_location_key", (q) =>
        q.eq("userId", userId).eq("locationKey", locationKey)
      )
      .first();

    if (existing) {
      // Increment visitCount if switching back or > 30 mins since last ping
      const shouldIncrement =
        !existing.isCurrent || now - existing.lastSeenAt > 30 * 60 * 1000;

      await ctx.db.patch(existing._id, {
        displayName,
        city: args.city?.trim() || existing.city,
        region: args.region?.trim() || existing.region,
        country: args.country?.trim() || existing.country,
        countryCode: args.countryCode?.trim()?.toUpperCase() || existing.countryCode,
        latitude: args.latitude ?? existing.latitude,
        longitude: args.longitude ?? existing.longitude,
        visitCount: shouldIncrement ? existing.visitCount + 1 : existing.visitCount,
        isCurrent: true,
        lastSeenAt: now,
      });

      return { success: true, locationId: existing._id, locationKey, displayName };
    }

    const locationId = await ctx.db.insert("userLocations", {
      userId,
      locationKey,
      displayName,
      city: args.city?.trim(),
      region: args.region?.trim(),
      country: args.country?.trim(),
      countryCode: args.countryCode?.trim()?.toUpperCase(),
      latitude: args.latitude,
      longitude: args.longitude,
      visitCount: 1,
      isCurrent: true,
      firstSeenAt: now,
      lastSeenAt: now,
    });

    return { success: true, locationId, locationKey, displayName };
  },
});

export const getMyLocations = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return { currentLocation: null, frequentLocations: [], allLocations: [] };
    }

    const rows = await ctx.db
      .query("userLocations")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    const currentLocation = rows.find((r) => r.isCurrent) ?? null;
    const frequentLocations = [...rows]
      .sort((a, b) => b.visitCount - a.visitCount || b.lastSeenAt - a.lastSeenAt)
      .slice(0, 5);

    return {
      currentLocation,
      frequentLocations,
      allLocations: rows.sort((a, b) => b.lastSeenAt - a.lastSeenAt),
    };
  },
});

export const clearLocationHistory = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const rows = await ctx.db
      .query("userLocations")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    for (const row of rows) {
      await ctx.db.delete(row._id);
    }

    return { success: true, deleted: rows.length };
  },
});

export const getUserGeoContextInternal = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("userLocations")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();

    const current = rows.find((r) => r.isCurrent) ?? null;
    const frequent = [...rows]
      .filter((r) => r.visitCount >= 2 || !r.isCurrent)
      .sort((a, b) => b.visitCount - a.visitCount || b.lastSeenAt - a.lastSeenAt)
      .slice(0, 5);

    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    return {
      currentLocation: current
        ? {
            displayName: current.displayName,
            city: current.city,
            region: current.region,
            country: current.country,
            countryCode: current.countryCode,
          }
        : profile?.detectedCountry
        ? {
            displayName: profile.detectedCountry,
            countryCode: profile.detectedCountry,
          }
        : null,
      frequentLocations: frequent.map((f) => ({
        displayName: f.displayName,
        city: f.city,
        country: f.country,
        countryCode: f.countryCode,
        visitCount: f.visitCount,
      })),
    };
  },
});
