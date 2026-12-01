/**
 * Shared constants for Admin-Defined Tier-Based Subscription Plans.
 * Used by both Convex backend and React Native frontend.
 */

export type BillingCycle = "daily" | "weekly" | "monthly" | "yearly" | "none";

export interface TierFeatureDefinition {
  key: string;
  label: string;
  description: string;
  category: "ai" | "content" | "community" | "care";
}

export const TIER_FEATURES: TierFeatureDefinition[] = [
  {
    key: "ai_feed",
    label: "AI-Personalized Feed",
    description: "Access AI-curated and ranked For You health feed",
    category: "ai",
  },
  {
    key: "geo_tagging",
    label: "Geo-Tagged Recommendations",
    description: "AI recommends content based on current and frequent geolocations",
    category: "ai",
  },
  {
    key: "priority_ai_visibility",
    label: "Boosted AI Visibility",
    description: "Higher visibility weight in AI feed recommendations for your content",
    category: "ai",
  },
  {
    key: "create_articles",
    label: "Write & Publish Articles",
    description: "Create and publish long-form health articles",
    category: "content",
  },
  {
    key: "create_pulses",
    label: "Create Pulses (Reels)",
    description: "Record and publish short-form video pulses",
    category: "content",
  },
  {
    key: "gated_content",
    label: "Monetize Gated Content",
    description: "Charge wallet payments to unlock premium articles and pulses",
    category: "content",
  },
  {
    key: "create_circles",
    label: "Create & Host Circles",
    description: "Launch health communities and host circle discussions",
    category: "community",
  },
  {
    key: "create_courses",
    label: "Create Courses",
    description: "Build and publish structured learning courses",
    category: "community",
  },
  {
    key: "book_consultations",
    label: "Book Consultations",
    description: "Schedule 1-on-1 and group sessions with providers",
    category: "care",
  },
  {
    key: "direct_messaging",
    label: "Direct Messaging & Chat",
    description: "Send direct consultation messages to providers and peers",
    category: "care",
  },
];

export const ALL_FEATURE_KEYS = TIER_FEATURES.map((f) => f.key);

export const BILLING_CYCLE_OPTIONS: Array<{
  value: BillingCycle;
  label: string;
  shortLabel: string;
  durationMs: number;
}> = [
  { value: "none", label: "Free / No Billing", shortLabel: "Free", durationMs: 0 },
  { value: "daily", label: "Daily", shortLabel: "/day", durationMs: 24 * 60 * 60 * 1000 },
  { value: "weekly", label: "Weekly", shortLabel: "/wk", durationMs: 7 * 24 * 60 * 60 * 1000 },
  { value: "monthly", label: "Monthly", shortLabel: "/mo", durationMs: 30 * 24 * 60 * 60 * 1000 },
  { value: "yearly", label: "Yearly", shortLabel: "/yr", durationMs: 365 * 24 * 60 * 60 * 1000 },
];

export function addBillingPeriod(fromMs: number, cycle: BillingCycle): number {
  const option = BILLING_CYCLE_OPTIONS.find((o) => o.value === cycle);
  if (!option || option.durationMs === 0) {
    // Free / non-expiring
    return fromMs + 100 * 365 * 24 * 60 * 60 * 1000;
  }
  return fromMs + option.durationMs;
}
