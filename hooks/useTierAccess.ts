import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function useTierAccess() {
  const status = useQuery((api as any).tierPlans.getMyTierStatus);

  const isLoading = status === undefined;
  const tiersConfigured = Boolean(status?.tiersConfigured);
  const enabledFeatures: string[] = status?.enabledFeatures ?? [];

  const hasFeature = (featureKey: string): boolean => {
    // While loading or if admin hasn't configured tiers yet, don't block UI prematurely
    if (status === undefined || !tiersConfigured) return true;
    return enabledFeatures.includes(featureKey);
  };

  return {
    isLoading,
    tiersConfigured,
    currentTier: status?.currentTier ?? null,
    subscription: status?.subscription ?? null,
    pastDueSubscription: status?.pastDueSubscription ?? null,
    enabledFeatures,
    aiVisibilityBoost: status?.aiVisibilityBoost ?? 0,
    allTiers: status?.allTiers ?? [],
    hasFeature,
  };
}
