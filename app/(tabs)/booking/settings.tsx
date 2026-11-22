/**
 * settings.tsx  —  Provider Settings
 * Reached via the gear icon on My Sessions.
 *
 * Tab 1 — Profile:  job title · work hours · pricing · bio · social links
 *                   (DynamicKYCForm with updateSubscriber)
 * Tab 2 — Bookings: confirmation type · buffer time · cancellation policy
 *                   (BookingSettingsForm)
 */

import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Switch,
  TextInput,
  Alert,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Colors } from "@/tokens/colors";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";
import { AppBackground } from "@/components/AppBackground";
import { MobileCard } from "@/components/MobileCard";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { BookingSettingsForm } from "@/components/booking/BookingSettingsForm";
import { DynamicKYCForm } from "@/components/ui/DynamicKYCForm";
import { PrimaryButton } from "@/components/ui/Button";
import { useKYCConfig } from "@/hooks/useKYCConfig";

type TabKey = "profile" | "bookings" | "ask";

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "profile",  label: "Profile",  icon: "person-circle-outline" },
  { key: "bookings", label: "Bookings", icon: "calendar-outline" },
  { key: "ask",      label: "Ask & Chat", icon: "chatbubbles-outline" },
];

export default function ProviderSettingsScreen() {
  const router       = useRouter();
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const subscription = useQuery(api.bookingSubscribers.getMySubscription);
  const isProvider   = !!subscription?.isActive;

  const { config: providerConfig, loading: loadingConfig } = useKYCConfig('provider');
  const updateSubscriber = useMutation(api.bookingSubscribers.updateSubscriber);
  const updateConsultationFee = useMutation(api.consultations.updateConsultationFee);

  const [activeTab,   setActiveTab]   = useState<TabKey>(
    initialTab === "ask" ? "ask" : initialTab === "bookings" ? "bookings" : "profile"
  );
  const [savedBanner, setSavedBanner] = useState(false);

  // Ask & Chat Settings state
  const [askEnabled, setAskEnabled] = useState(true);
  const [chatFeeEnabled, setChatFeeEnabled] = useState(false);
  const [chatFeeAmount, setChatFeeAmount] = useState("");
  const [savingAsk, setSavingAsk] = useState(false);

  useEffect(() => {
    if (initialTab === "ask" || initialTab === "bookings" || initialTab === "profile") {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (subscription) {
      setAskEnabled((subscription as any).askEnabled !== false);
      setChatFeeEnabled(Boolean((subscription as any).consultationFeeEnabled));
      const existingFee = (subscription as any).consultationFee;
      setChatFeeAmount(existingFee !== undefined && existingFee !== null ? String(existingFee) : "");
    }
  }, [subscription]);

  const providerCurrency =
    (subscription as any)?.sessionCurrency ||
    (subscription as any)?.consultationCurrency ||
    "USD";

  async function handleSaveAskSettings() {
    const parsedFee = parseFloat(chatFeeAmount);
    if (askEnabled && chatFeeEnabled && (isNaN(parsedFee) || parsedFee <= 0)) {
      Alert.alert("Invalid Amount", "Please enter a valid one-time chat unlock fee greater than 0.");
      return;
    }

    setSavingAsk(true);
    try {
      await updateConsultationFee({
        askEnabled,
        feeEnabled: askEnabled ? chatFeeEnabled : false,
        fee: askEnabled && chatFeeEnabled ? parsedFee : undefined,
        currency: providerCurrency,
      });
      showSaved();
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Could not save Ask settings.");
    } finally {
      setSavingAsk(false);
    }
  }

  function showSaved() {
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  }

  // ── Not-a-provider gate ────────────────────────────────────────────────────
  if (subscription !== undefined && !isProvider) {
    return (
      <AppBackground>
        <ScreenHeader title="Provider Settings" backFallback="/(tabs)/booking" />
        <MobileCard>
          <View style={styles.gateWrap}>
            <View style={styles.gateIconWrap}>
              <Ionicons name="settings-outline" size={44} color={Colors.iconSecondary} />
            </View>
            <Text style={styles.gateTitle} allowFontScaling={false}>
              Provider Account Required
            </Text>
            <Text style={styles.gateSub} allowFontScaling={false}>
              Provider settings are only available once you have an active provider profile.
            </Text>
            <PrimaryButton
              label="Become a Provider"
              onPress={() => router.push("/(tabs)/booking/provider-signup" as any)}
              icon={<Ionicons name="ribbon-outline" size={18} color="#FFF" />}
              style={{ marginTop: spacing.space3, width: "100%" }}
              accessibilityLabel="Set up your provider profile"
            />
          </View>
        </MobileCard>
      </AppBackground>
    );
  }

  return (
    <AppBackground>
      <ScreenHeader title="Provider Settings" backFallback="/(tabs)/booking" />

      {/* ── Saved banner ─────────────────────────────────────────── */}
      {savedBanner && (
        <View style={styles.savedBanner}>
          <Ionicons name="checkmark-circle-outline" size={16} color={Colors.statusSuccess} />
          <Text style={styles.savedBannerText} allowFontScaling={false}>
            Changes saved successfully
          </Text>
        </View>
      )}

      {/* ── Tab bar ──────────────────────────────────────────────── */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
            >
              <Ionicons
                name={tab.icon}
                size={15}
                color={active ? Colors.actionPrimary : Colors.iconDisabled}
              />
              <Text
                style={[styles.tabLabel, active && styles.tabLabelActive]}
                allowFontScaling={false}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Content ──────────────────────────────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <MobileCard>

          {/* ── Profile tab ──────────────────────────────────────── */}
          {activeTab === "profile" && (
            <>
              <View style={styles.sectionIntro}>
                <Ionicons name="person-circle-outline" size={20} color={Colors.actionPrimary} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.sectionIntroTitle} allowFontScaling={false}>
                    Provider Profile
                  </Text>
                  <Text style={styles.sectionIntroSub} allowFontScaling={false}>
                    Update your work hours, pricing, bio and social links.
                  </Text>
                </View>
              </View>

              {loadingConfig || !providerConfig ? (
                <ActivityIndicator color={Colors.actionPrimary} style={{ marginVertical: spacing.space6 }} />
              ) : (
                <DynamicKYCForm
                  config={providerConfig}
                  initialValues={{
                    jobTitle: subscription?.jobTitle,
                    specialization: subscription?.specialization,
                    sessionCurrency: (subscription as any)?.sessionCurrency || 'USD',
                    oneOnOnePrice: String(subscription?.oneOnOnePrice ?? subscription?.sessionPrice ?? ''),
                    groupSessionPrice: String(subscription?.groupSessionPrice ?? ''),
                    aboutUser: subscription?.aboutUser,
                    offerDescription: subscription?.offerDescription,
                    xLink: subscription?.xLink || '',
                    linkedInLink: subscription?.linkedInLink || '',
                    openHours: subscription?.openHours,
                  }}
                  onSubmit={async (formData) => {
                    const p1 = parseFloat(formData.oneOnOnePrice);
                    const p2 = formData.groupSessionPrice ? parseFloat(formData.groupSessionPrice) : Math.round(p1 * 0.7);
                    await updateSubscriber({
                      jobTitle: String(formData.jobTitle || '').trim(),
                      specialization: String(formData.specialization || '').trim(),
                      oneOnOnePrice: p1,
                      groupSessionPrice: p2,
                      sessionPrice: p1,
                      sessionCurrency: formData.sessionCurrency || 'USD',
                      aboutUser: String(formData.aboutUser || '').trim(),
                      offerDescription: String(formData.offerDescription || '').trim(),
                      xLink: formData.xLink ? String(formData.xLink).trim() : undefined,
                      linkedInLink: formData.linkedInLink ? String(formData.linkedInLink).trim() : undefined,
                      openHours: formData.openHours,
                    });
                    showSaved();
                  }}
                  onCancel={() => router.back()}
                  submitButtonLabel="Save Changes"
                />
              )}
            </>
          )}

          {/* ── Booking settings tab ─────────────────────────────── */}
          {activeTab === "bookings" && (
            <>
              <View style={styles.sectionIntro}>
                <Ionicons name="calendar-outline" size={20} color={Colors.actionPrimary} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.sectionIntroTitle} allowFontScaling={false}>
                    Booking Settings
                  </Text>
                  <Text style={styles.sectionIntroSub} allowFontScaling={false}>
                    Confirmation type, buffer time, cancellation policy and session instructions.
                  </Text>
                </View>
              </View>

              <BookingSettingsForm onSaved={showSaved} />
            </>
          )}

          {/* ── Ask & Chat settings tab ──────────────────────────── */}
          {activeTab === "ask" && (
            <>
              <View style={styles.sectionIntro}>
                <Ionicons name="chatbubbles-outline" size={20} color={Colors.actionPrimary} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.sectionIntroTitle} allowFontScaling={false}>
                    Ask & Consultation Chat
                  </Text>
                  <Text style={styles.sectionIntroSub} allowFontScaling={false}>
                    Control whether users can Ask you questions on your profile, articles, and pulses, and set an optional one-time chat unlock fee.
                  </Text>
                </View>
              </View>

              <View style={styles.askFormWrap}>
                {/* Master Ask Toggle */}
                <View style={styles.toggleRow}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.toggleTitle} allowFontScaling={false}>
                      Enable Ask Feature
                    </Text>
                    <Text style={styles.toggleSub} allowFontScaling={false}>
                      {askEnabled
                        ? "Users can start consultation chats from your profile, articles, and pulses."
                        : "Ask is turned off. Users cannot ask questions on your profile, articles, or pulses."}
                    </Text>
                  </View>
                  <Switch
                    value={askEnabled}
                    onValueChange={setAskEnabled}
                    trackColor={{ false: "rgba(255,255,255,0.15)", true: "#D60A1D" }}
                    thumbColor="#FFFFFF"
                    accessibilityLabel="Enable Ask feature"
                  />
                </View>

                {/* One-time Chat Unlock Fee Toggle & Amount (only when Ask is enabled) */}
                {askEnabled && (
                  <>
                    <View style={styles.toggleRow}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={styles.toggleTitle} allowFontScaling={false}>
                          Require One-Time Fee to Open Chat
                        </Text>
                        <Text style={styles.toggleSub} allowFontScaling={false}>
                          Charge a one-time fee in your currency ({providerCurrency}) for first-time contacts. Subsequent asks with the same user are free.
                        </Text>
                      </View>
                      <Switch
                        value={chatFeeEnabled}
                        onValueChange={setChatFeeEnabled}
                        trackColor={{ false: "rgba(255,255,255,0.15)", true: "#D60A1D" }}
                        thumbColor="#FFFFFF"
                        accessibilityLabel="Require one-time fee to open chat"
                      />
                    </View>

                    {chatFeeEnabled && (
                      <View style={styles.feeInputBlock}>
                        <Text style={styles.feeInputLabel} allowFontScaling={false}>
                          One-Time Chat Unlock Fee ({providerCurrency})
                        </Text>
                        <View style={styles.feeInputRow}>
                          <View style={styles.currencyBadge}>
                            <Text style={styles.currencyBadgeText} allowFontScaling={false}>
                              {providerCurrency}
                            </Text>
                          </View>
                          <TextInput
                            style={styles.feeTextInput}
                            value={chatFeeAmount}
                            onChangeText={setChatFeeAmount}
                            keyboardType="decimal-pad"
                            placeholder="0.00"
                            placeholderTextColor="#6B7280"
                            accessibilityLabel="One-time chat unlock fee amount"
                          />
                        </View>
                        <Text style={styles.feeHelperText} allowFontScaling={false}>
                          Anyone contacting you for the first time pays this amount once in {providerCurrency} before opening chat. Once paid, future asks occur without paying again.
                        </Text>
                      </View>
                    )}
                  </>
                )}

                <PrimaryButton
                  label={savingAsk ? "Saving..." : "Save Ask Settings"}
                  onPress={handleSaveAskSettings}
                  disabled={savingAsk}
                  style={{ marginTop: spacing.space2, width: "100%" }}
                  accessibilityLabel="Save Ask Settings"
                />
              </View>
            </>
          )}

        </MobileCard>
      </ScrollView>
    </AppBackground>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scrollContent: { paddingBottom: spacing.scrollBottomPadding },

  // Saved banner
  savedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space2,
    backgroundColor: Colors.statusSuccessBg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.statusSuccess,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  savedBannerText: {
    ...typeScale.labelSM,
    color: Colors.statusSuccess,
    fontWeight: "600",
  },

  // Tab bar
  tabBar: {
    flexDirection: "row",
    backgroundColor: Colors.bgBase,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    paddingHorizontal: spacing.space2,
  },
  tabItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.space3,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabItemActive: {
    borderBottomColor: Colors.actionPrimary,
  },
  tabLabel: {
    ...typeScale.labelSM,
    color: Colors.iconDisabled,
    fontSize: 12,
  },
  tabLabelActive: {
    color: Colors.actionPrimary,
    fontWeight: "600",
  },

  // Section intro
  sectionIntro: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space5,
    paddingBottom: spacing.space4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    marginBottom: spacing.space2,
  },
  sectionIntroTitle: {
    ...typeScale.headingSM,
    color: Colors.textPrimary,
    fontWeight: "700",
  },
  sectionIntroSub: {
    ...typeScale.bodySM,
    color: Colors.textMuted,
    lineHeight: 18,
  },

  // Provider gate
  gateWrap: {
    alignItems: "center",
    paddingVertical: spacing.space10,
    paddingHorizontal: spacing.space6,
    gap: spacing.space3,
  },
  gateIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.space2,
  },
  gateTitle: {
    ...typeScale.headingMD,
    color: Colors.textPrimary,
    fontWeight: "700",
    textAlign: "center",
  },
  gateSub: {
    ...typeScale.bodyMD,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 280,
  },

  // Ask & Chat Settings
  askFormWrap: {
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space3,
    paddingBottom: spacing.space6,
    gap: spacing.space4,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.space3,
    backgroundColor: Colors.bgElevated,
    borderRadius: radius.radiusMD,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: spacing.space4,
  },
  toggleTitle: {
    ...typeScale.headingSM,
    fontSize: 15,
    fontWeight: "700",
    color: Colors.textPrimary,
  },
  toggleSub: {
    ...typeScale.bodySM,
    fontSize: 12.5,
    color: Colors.textMuted,
    lineHeight: 18,
  },
  feeInputBlock: {
    backgroundColor: Colors.bgElevated,
    borderRadius: radius.radiusMD,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: spacing.space4,
    gap: spacing.space2,
  },
  feeInputLabel: {
    ...typeScale.labelMD,
    color: Colors.textPrimary,
    fontWeight: "600",
  },
  feeInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space2,
    marginTop: 4,
  },
  currencyBadge: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.radiusMD,
    backgroundColor: "#0B3B8F",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  currencyBadgeText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  feeTextInput: {
    flex: 1,
    height: 48,
    borderRadius: radius.radiusMD,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.16)",
    backgroundColor: "#E0E6ED",
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: "600",
    color: "#001233",
  },
  feeHelperText: {
    ...typeScale.caption,
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 17,
    marginTop: 4,
  },
});
