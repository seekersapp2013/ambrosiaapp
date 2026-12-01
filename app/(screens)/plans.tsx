import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Switch,
  TextInput,
  Alert,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { useTierAccess } from "@/hooks/useTierAccess";
import { TIER_FEATURES } from "@/convex/tierPlansConstants";
import { CURRENCY_SYMBOLS } from "@/utils/currency";

function showFeedback(title: string, msg: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(`${title}: ${msg}`);
  } else {
    Alert.alert(title, msg);
  }
}

export default function TierPlansScreen() {
  const router = useRouter();
  const {
    isLoading,
    currentTier,
    subscription,
    pastDueSubscription,
    allTiers,
    hasFeature,
  } = useTierAccess();

  const walletData = useQuery((api as any)["wallets/getWalletBalance"].getWalletBalance, {});
  const geoData = useQuery((api as any).geoTagging.getMyLocations);

  const subscribeToTier = useMutation((api as any).tierPlans.subscribeToTier);
  const toggleAutoRenew = useMutation((api as any).tierPlans.toggleAutoRenew);
  const recordUserLocation = useMutation((api as any).geoTagging.recordUserLocation);
  const clearLocationHistory = useMutation((api as any).geoTagging.clearLocationHistory);

  const [subscribingId, setSubscribingId] = useState<string | null>(null);
  const [cityInput, setCityInput] = useState("");
  const [countryInput, setCountryInput] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);

  const balances = (walletData?.balances ?? {}) as Record<string, number>;
  const primaryCurrency = walletData?.primaryCurrency ?? "USD";
  const primaryBalance = balances[primaryCurrency] ?? 0;

  const handleSubscribe = async (tier: any) => {
    setSubscribingId(tier._id);
    try {
      const res = await subscribeToTier({
        tierId: tier._id,
        autoRenew: tier.isPaid,
      });
      showFeedback(
        "Plan Activated",
        res.chargedAmount > 0
          ? `Subscribed to ${res.tierName}. ${res.chargedAmount} ${res.currency} deducted from your wallet.`
          : `Switched to ${res.tierName} plan.`
      );
    } catch (err: any) {
      showFeedback("Subscription Failed", err?.message ?? "Unable to subscribe.");
    } finally {
      setSubscribingId(null);
    }
  };

  const handleDetectLocation = async () => {
    setGeoLoading(true);
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.geolocation) {
        await new Promise<void>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              try {
                const { latitude, longitude } = pos.coords;
                let city = "";
                let region = "";
                let country = "";
                let countryCode = "";
                try {
                  const resp = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
                  );
                  if (resp.ok) {
                    const data = await resp.json();
                    const addr = data?.address ?? {};
                    city = addr.city || addr.town || addr.village || addr.county || "";
                    region = addr.state || "";
                    country = addr.country || "";
                    countryCode = (addr.country_code || "").toUpperCase();
                  }
                } catch {
                  // Fallback to coordinates label
                }
                await recordUserLocation({
                  city: city || undefined,
                  region: region || undefined,
                  country: country || undefined,
                  countryCode: countryCode || undefined,
                  displayName:
                    [city, country].filter(Boolean).join(", ") ||
                    `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
                  latitude,
                  longitude,
                });
                resolve();
              } catch (e) {
                reject(e);
              }
            },
            (geoErr) => reject(new Error(geoErr.message)),
            { timeout: 10000 }
          );
        });
      } else {
        showFeedback(
          "Manual Entry",
          "Enter your city and country below to set your geolocation."
        );
      }
    } catch (err: any) {
      showFeedback("Location Error", err?.message ?? "Could not detect location.");
    } finally {
      setGeoLoading(false);
    }
  };

  const handleSaveManualLocation = async () => {
    if (!cityInput.trim() && !countryInput.trim()) {
      showFeedback("Validation", "Enter a city or country name.");
      return;
    }
    setGeoLoading(true);
    try {
      await recordUserLocation({
        city: cityInput.trim() || undefined,
        country: countryInput.trim() || undefined,
      });
      setCityInput("");
      setCountryInput("");
    } catch (err: any) {
      showFeedback("Error", err?.message ?? "Failed to update location");
    } finally {
      setGeoLoading(false);
    }
  };

  return (
    <AppBackground>
      <ScreenHeader
        title="Tier Plans & Billing"
        onBack={() => router.back()}
        trailing={
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/wallet" as any)}
            style={styles.walletPill}
            activeOpacity={0.85}
          >
            <Ionicons name="wallet-outline" size={14} color="#00E600" />
            <Text style={styles.walletPillText}>
              {CURRENCY_SYMBOLS[primaryCurrency as keyof typeof CURRENCY_SYMBOLS] ?? ""}
              {primaryBalance.toFixed(2)} {primaryCurrency}
            </Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Past-due warning banner */}
        {pastDueSubscription && (
          <View style={styles.warningCard}>
            <Ionicons name="warning" size={20} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.warningTitle}>Renewal Payment Failed</Text>
              <Text style={styles.warningSub}>
                {pastDueSubscription.failureReason ||
                  "Insufficient wallet balance for automatic renewal."}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/wallet" as any)}
              style={styles.fundSmallBtn}
            >
              <Text style={styles.fundSmallBtnText}>Fund</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Current Plan Summary */}
        <LinearGradient colors={["#16418F", "#0B2A63"]} style={styles.currentCard}>
          <View style={styles.currentTop}>
            <View>
              <Text style={styles.currentLabel}>CURRENT PLAN</Text>
              <Text style={styles.currentName}>
                {currentTier ? currentTier.name : "Default Access"}
              </Text>
            </View>
            <View style={styles.aiBadge}>
              <Ionicons name="sparkles" size={13} color="#00E600" />
              <Text style={styles.aiBadgeText}>
                +{currentTier?.aiVisibilityBoost ?? 0}% AI Reach
              </Text>
            </View>
          </View>

          {subscription && subscription.billingCycle !== "none" && (
            <View style={styles.subMeta}>
              <Text style={styles.subMetaText}>
                Billed {subscription.billingCycle} • Renews{" "}
                {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </Text>
              <View style={styles.autoRenewRow}>
                <Text style={styles.subMetaText}>Auto-renew from wallet</Text>
                <Switch
                  value={subscription.autoRenew}
                  onValueChange={(v) =>
                    toggleAutoRenew({ subscriptionId: subscription._id, autoRenew: v })
                  }
                  trackColor={{ false: "#374151", true: "#00E600" }}
                />
              </View>
            </View>
          )}
        </LinearGradient>

        {/* Available Tiers */}
        <Text style={styles.sectionTitle}>Available Plans (Wallet Billing)</Text>
        {isLoading ? (
          <ActivityIndicator color="#559EFD" style={{ marginVertical: 24 }} />
        ) : allTiers.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              No tier plans have been configured by the administrator yet.
            </Text>
          </View>
        ) : (
          allTiers.map((tier: any) => {
            const isCurrent = currentTier?._id === tier._id;
            const currencyBal = balances[tier.currency] ?? 0;
            const canAfford = !tier.isPaid || currencyBal >= tier.price;
            const accent = tier.color || "#559EFD";

            return (
              <View
                key={tier._id}
                style={[
                  styles.planCard,
                  isCurrent && { borderColor: "#00E600", borderWidth: 1.5 },
                ]}
              >
                <View style={styles.planHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.planTitleRow}>
                      <View style={[styles.dot, { backgroundColor: accent }]} />
                      <Text style={styles.planName}>{tier.name}</Text>
                      {isCurrent && (
                        <View style={styles.activeBadge}>
                          <Text style={styles.activeBadgeText}>ACTIVE</Text>
                        </View>
                      )}
                    </View>
                    {tier.description ? (
                      <Text style={styles.planDesc}>{tier.description}</Text>
                    ) : null}
                  </View>

                  <View style={styles.planPriceBox}>
                    <Text style={styles.planPrice}>
                      {tier.isPaid ? `${tier.price} ${tier.currency}` : "Free"}
                    </Text>
                    {tier.isPaid && (
                      <Text style={styles.planCycle}>/{tier.billingCycle}</Text>
                    )}
                  </View>
                </View>

                <View style={styles.visibilityPill}>
                  <Ionicons name="trending-up" size={14} color="#00E600" />
                  <Text style={styles.visibilityText}>
                    AI Visibility Boost: {tier.aiVisibilityBoost ?? 0}%
                  </Text>
                </View>

                {/* Features Checklist */}
                <View style={styles.featureList}>
                  {TIER_FEATURES.map((f) => {
                    const included = tier.features?.includes(f.key);
                    return (
                      <View key={f.key} style={styles.featureItem}>
                        <Ionicons
                          name={included ? "checkmark-circle" : "close-circle-outline"}
                          size={16}
                          color={included ? "#00E600" : "#6B7280"}
                        />
                        <Text
                          style={[
                            styles.featureItemText,
                            !included && { color: "#6B7280" },
                          ]}
                        >
                          {f.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {!isCurrent && (
                  <View style={{ marginTop: 14 }}>
                    {!canAfford && (
                      <Text style={styles.insufficientHint}>
                        Wallet balance: {currencyBal.toFixed(2)} {tier.currency} (need{" "}
                        {tier.price} {tier.currency})
                      </Text>
                    )}
                    <TouchableOpacity
                      disabled={subscribingId === tier._id}
                      onPress={() =>
                        canAfford
                          ? handleSubscribe(tier)
                          : router.push("/(tabs)/wallet" as any)
                      }
                      activeOpacity={0.85}
                      style={styles.subBtnWrap}
                    >
                      <LinearGradient
                        colors={canAfford ? ["#D60A1D", "#7A000A"] : ["#1C4DA0", "#0E2C6A"]}
                        style={styles.subBtn}
                      >
                        {subscribingId === tier._id ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.subBtnText}>
                            {!canAfford
                              ? `Fund ${tier.currency} Wallet`
                              : tier.isPaid
                              ? `Pay ${tier.price} ${tier.currency} from Wallet`
                              : `Switch to ${tier.name}`}
                          </Text>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* Geo-Tagging Section */}
        <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
          Geo-Tagging AI Preferences
        </Text>
        <View style={styles.geoCard}>
          {!hasFeature("geo_tagging") ? (
            <View style={styles.geoLocked}>
              <Ionicons name="location-outline" size={28} color="#9CA3AF" />
              <Text style={styles.geoLockedTitle}>Geo-Tagging Unavailable</Text>
              <Text style={styles.geoLockedSub}>
                Upgrade to a tier with Geo-Tagged Recommendations to receive AI content tailored to
                your current and frequent locations.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.geoHeader}>
                <Ionicons name="location" size={18} color="#00E600" />
                <Text style={styles.geoTitle}>Location-Aware AI Recommendations</Text>
              </View>
              <Text style={styles.geoSub}>
                AI recommends content relevant to where you currently are or frequently visit.
              </Text>

              <View style={styles.geoBox}>
                <Text style={styles.geoBoxLabel}>CURRENT GEOLOCATION</Text>
                <Text style={styles.geoBoxValue}>
                  {geoData?.currentLocation?.displayName ?? "Not set yet"}
                </Text>
              </View>

              {geoData?.frequentLocations && geoData.frequentLocations.length > 0 && (
                <View style={styles.freqWrap}>
                  <Text style={styles.geoBoxLabel}>FREQUENT LOCATIONS</Text>
                  <View style={styles.freqChips}>
                    {geoData.frequentLocations.map((loc: any) => (
                      <View key={loc._id} style={styles.freqChip}>
                        <Text style={styles.freqChipText}>
                          {loc.displayName} ({loc.visitCount}x)
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <TouchableOpacity
                onPress={handleDetectLocation}
                disabled={geoLoading}
                style={styles.detectBtn}
                activeOpacity={0.85}
              >
                {geoLoading ? (
                  <ActivityIndicator size="small" color="#001233" />
                ) : (
                  <>
                    <Ionicons name="navigate" size={15} color="#001233" />
                    <Text style={styles.detectBtnText}>Detect Current Location</Text>
                  </>
                )}
              </TouchableOpacity>

              <View style={styles.manualRow}>
                <TextInput
                  style={[styles.geoInput, { flex: 1 }]}
                  value={cityInput}
                  onChangeText={setCityInput}
                  placeholder="City (e.g. Lagos)"
                  placeholderTextColor="#6B7280"
                />
                <TextInput
                  style={[styles.geoInput, { flex: 1 }]}
                  value={countryInput}
                  onChangeText={setCountryInput}
                  placeholder="Country (e.g. Nigeria)"
                  placeholderTextColor="#6B7280"
                />
                <TouchableOpacity
                  onPress={handleSaveManualLocation}
                  disabled={geoLoading}
                  style={styles.saveGeoBtn}
                >
                  <Text style={styles.saveGeoBtnText}>Set</Text>
                </TouchableOpacity>
              </View>

              {geoData?.allLocations && geoData.allLocations.length > 0 && (
                <TouchableOpacity
                  onPress={() => clearLocationHistory({})}
                  style={styles.clearGeoBtn}
                >
                  <Text style={styles.clearGeoText}>Clear Location History</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 100, maxWidth: 560, width: "100%", alignSelf: "center" },

  walletPill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "#0E2963", paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 10, borderWidth: 1, borderColor: "rgba(85,158,253,0.4)",
  },
  walletPillText: { fontFamily: "Roboto_700Bold", fontSize: 12, color: "#FFFFFF" },

  warningCard: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: "rgba(245,158,11,0.12)", borderWidth: 1, borderColor: "#F59E0B",
    borderRadius: 12, padding: 12, marginBottom: 14,
  },
  warningTitle: { fontFamily: "Roboto_700Bold", fontSize: 13, color: "#F59E0B" },
  warningSub: { fontFamily: "Roboto_400Regular", fontSize: 11.5, color: "#FDE68A", marginTop: 2 },
  fundSmallBtn: {
    backgroundColor: "#F59E0B", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  fundSmallBtnText: { fontFamily: "Roboto_700Bold", fontSize: 12, color: "#001233" },

  currentCard: {
    borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "rgba(85,158,253,0.5)",
    marginBottom: 20,
  },
  currentTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  currentLabel: { fontFamily: "Roboto_500Medium", fontSize: 11, color: "#93C5FD", letterSpacing: 1 },
  currentName: { fontFamily: "Roboto_700Bold", fontSize: 22, color: "#FFFFFF", marginTop: 4 },
  aiBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "rgba(0,230,0,0.12)", paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1, borderColor: "rgba(0,230,0,0.35)",
  },
  aiBadgeText: { fontFamily: "Roboto_700Bold", fontSize: 11.5, color: "#00E600" },

  subMeta: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)" },
  subMetaText: { fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#D1D5DB" },
  autoRenewRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8,
  },

  sectionTitle: { fontFamily: "Roboto_700Bold", fontSize: 16, color: "#FFFFFF", marginBottom: 12 },
  emptyBox: {
    backgroundColor: "#011B45", borderRadius: 14, padding: 20, alignItems: "center",
    borderWidth: 1, borderColor: "rgba(85,158,253,0.3)",
  },
  emptyText: { fontFamily: "Roboto_400Regular", fontSize: 13, color: "#9CA3AF", textAlign: "center" },

  planCard: {
    backgroundColor: "#011B45", borderRadius: 16, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: "rgba(85,158,253,0.35)",
  },
  planHeader: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  planTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  planName: { fontFamily: "Roboto_700Bold", fontSize: 18, color: "#FFFFFF" },
  activeBadge: {
    backgroundColor: "rgba(0,230,0,0.16)", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4,
  },
  activeBadgeText: { fontFamily: "Roboto_700Bold", fontSize: 9.5, color: "#00E600" },
  planDesc: { fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#D1D5DB", marginTop: 4 },
  planPriceBox: { alignItems: "flex-end" },
  planPrice: { fontFamily: "Roboto_700Bold", fontSize: 18, color: "#00E600" },
  planCycle: { fontFamily: "Roboto_400Regular", fontSize: 11.5, color: "#9CA3AF" },

  visibilityPill: {
    flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start",
    backgroundColor: "#0E2963", paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, marginTop: 10,
  },
  visibilityText: { fontFamily: "Roboto_500Medium", fontSize: 12, color: "#FFFFFF" },

  featureList: { marginTop: 12, gap: 6 },
  featureItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  featureItemText: { fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#E5E7EB" },

  insufficientHint: {
    fontFamily: "Roboto_400Regular", fontSize: 11.5, color: "#FBBF24", marginBottom: 6,
  },
  subBtnWrap: { borderRadius: 12, overflow: "hidden" },
  subBtn: { paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  subBtnText: { fontFamily: "Roboto_700Bold", fontSize: 13.5, color: "#FFFFFF" },

  geoCard: {
    backgroundColor: "#011B45", borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: "rgba(85,158,253,0.35)",
  },
  geoLocked: { alignItems: "center", paddingVertical: 14 },
  geoLockedTitle: { fontFamily: "Roboto_700Bold", fontSize: 15, color: "#FFFFFF", marginTop: 8 },
  geoLockedSub: {
    fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#9CA3AF",
    textAlign: "center", marginTop: 4, lineHeight: 18,
  },
  geoHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  geoTitle: { fontFamily: "Roboto_700Bold", fontSize: 15, color: "#FFFFFF" },
  geoSub: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#D1D5DB", marginTop: 4 },
  geoBox: {
    backgroundColor: "#0E2963", borderRadius: 10, padding: 12, marginTop: 12,
  },
  geoBoxLabel: { fontFamily: "Roboto_500Medium", fontSize: 10.5, color: "#93C5FD", letterSpacing: 0.7 },
  geoBoxValue: { fontFamily: "Roboto_700Bold", fontSize: 14, color: "#FFFFFF", marginTop: 3 },
  freqWrap: { marginTop: 12 },
  freqChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  freqChip: {
    backgroundColor: "#0E2963", paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1, borderColor: "rgba(85,158,253,0.3)",
  },
  freqChipText: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#E5E7EB" },
  detectBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    backgroundColor: "#00E600", borderRadius: 10, paddingVertical: 11, marginTop: 14,
  },
  detectBtnText: { fontFamily: "Roboto_700Bold", fontSize: 13, color: "#001233" },
  manualRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  geoInput: {
    backgroundColor: "#E0E6ED", color: "#001233", borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 8, fontFamily: "Roboto_400Regular", fontSize: 12.5,
  },
  saveGeoBtn: {
    backgroundColor: "#559EFD", borderRadius: 8, paddingHorizontal: 14,
    justifyContent: "center", alignItems: "center",
  },
  saveGeoBtnText: { fontFamily: "Roboto_700Bold", fontSize: 12.5, color: "#001233" },
  clearGeoBtn: { alignSelf: "flex-end", marginTop: 12 },
  clearGeoText: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#EF4444" },
});
