import React, { useState, useEffect } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, TextInput,
  Alert, KeyboardAvoidingView, Platform, Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { useAction, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { spacing } from "@/tokens/spacing";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import {
  CURRENCIES, Currency, CURRENCY_SYMBOLS, CURRENCY_LABELS,
} from "@/utils/currency";

const GREEN = "#2CE51A";
const SKY = "#559EFD";
const NAVY = "#001233";
const AMBER = "#F5A524";

export default function DepositScreen() {
  const router = useRouter();
  const history = useNavigationHistory();

  // â”€â”€ Data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const profile = useQuery(api.profiles.getMyProfile);
  const initializePayment = useAction(api.ercasPayActions.initializeDepositPayment);

  // â”€â”€ Form state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>("NGN");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const profileName  = (profile?.name ?? (profile?.user as any)?.name ?? "").trim();
  const profileEmail = ((profile?.user as any)?.email ?? "").trim();
  const profilePhone = ((profile as any)?.phoneNumber ?? (profile?.user as any)?.phone ?? "").trim();

  useEffect(() => {
    if (profile?.primaryCurrency && CURRENCIES.includes(profile.primaryCurrency as Currency)) {
      setSelectedCurrency(profile.primaryCurrency as Currency);
    }
  }, [profile?.primaryCurrency]);

  const customerName  = profileName  || manualName.trim();
  const customerEmail = profileEmail || manualEmail.trim();
  const phoneNumber   = profilePhone || manualPhone.trim();

  // â”€â”€ Validation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const parsedAmount = parseFloat(amount);
  const hasAmount  = !!parsedAmount && parsedAmount > 0;
  const hasPhone   = phoneNumber.length > 0;
  const hasProfile = !!customerName && !!customerEmail;
  const isValid    = hasPhone && hasAmount && hasProfile;

  // â”€â”€ Submit â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleDeposit = async () => {
    if (!isValid) return;
    if (!hasProfile) {
      Alert.alert(
        "Profile Incomplete",
        "Your name and email are required to process a deposit. Please complete your profile first.",
        [{ text: "OK" }],
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await initializePayment({
        amount: parsedAmount,
        currency: selectedCurrency,
        customerName,
        customerEmail,
        customerPhone: phoneNumber.trim(),
        paymentMethods: "card,bank-transfer,ussd,qrcode",
        description: description.trim() || `Wallet deposit — ${selectedCurrency} ${parsedAmount}`,
        feeBearer: "customer",
        redirectUrl: "https://ambrosia.app/callback",
      });

      if (result.requestSuccessful && result.responseBody?.checkoutUrl) {
        await Linking.openURL(result.responseBody.checkoutUrl);
        Alert.alert(
          "Payment Initiated",
          `Complete your payment in the browser. Your wallet will be credited automatically once payment is confirmed.\n\nRef: ${result.responseBody.transactionReference}`,
          [{ text: "Done", onPress: () => history.goBack(router, "/(tabs)/wallet") }],
        );
      } else {
        Alert.alert("Failed", result.responseMessage ?? "Could not initiate payment. Please try again.");
      }
    } catch (e: any) {
      Alert.alert("Error", e.message ?? "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const profileLoading = profile === undefined;

  const disabledSubmit = !isValid || isSubmitting;
  const fmtAmt = hasAmount
    ? parsedAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "";

  return (
    <AppBackground style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TopNav />

          <View style={styles.pad}>
            <TouchableOpacity
              style={styles.backRow}
              onPress={() => history.goBack(router, "/(tabs)/wallet")}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
              <Text style={styles.backText}>Deposit Funds</Text>
            </TouchableOpacity>

            {/* Profile incomplete warning */}
            {!profileLoading && (!customerName || !customerEmail || !phoneNumber) && (
              <View style={styles.warningCard}>
                <Ionicons name="warning-outline" size={16} color={AMBER} />
                <Text style={styles.warningText}>
                  Please fill in the missing fields below to proceed with your deposit.
                </Text>
              </View>
            )}

            {/* Customer Information */}
            <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.section}>
              <Text style={styles.sectionTitle}>Customer Information</Text>

              {profileLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" style={{ marginBottom: 12 }} />
              ) : !profileName ? (
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Full Name *</Text>
                  <TextInput
                    style={styles.input}
                    value={manualName}
                    onChangeText={setManualName}
                    placeholder="Your full name"
                    placeholderTextColor="#64748B"
                    returnKeyType="next"
                  />
                </View>
              ) : null}

              {!profileLoading && !profileEmail ? (
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Email Address *</Text>
                  <TextInput
                    style={styles.input}
                    value={manualEmail}
                    onChangeText={setManualEmail}
                    placeholder="your@email.com"
                    placeholderTextColor="#64748B"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="next"
                  />
                </View>
              ) : null}

              {!profileLoading && !profilePhone ? (
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Phone Number *</Text>
                  <TextInput
                    style={styles.input}
                    value={manualPhone}
                    onChangeText={setManualPhone}
                    placeholder="08121303854"
                    placeholderTextColor="#64748B"
                    keyboardType="phone-pad"
                    returnKeyType="done"
                  />
                </View>
              ) : null}

              {!profileLoading && profileName && profileEmail && profilePhone && (
                <View style={styles.profileConfirm}>
                  <Ionicons name="checkmark-circle" size={16} color={GREEN} />
                  <Text style={styles.profileConfirmText}>Using details from your profile</Text>
                </View>
              )}
            </LinearGradient>

            {/* Payment Details */}
            <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={[styles.section, { zIndex: 10 }]}>
              <Text style={styles.sectionTitle}>Payment Details</Text>

              <Text style={styles.fieldLabel}>Currency</Text>
              <TouchableOpacity
                style={styles.dropdownBtn}
                onPress={() => setCurrencyDropdownOpen((v) => !v)}
                activeOpacity={0.85}
              >
                <Text style={styles.dropdownBtnText} numberOfLines={1}>
                  {CURRENCY_SYMBOLS[selectedCurrency]}{"  "}{selectedCurrency} — {CURRENCY_LABELS[selectedCurrency]}
                </Text>
                <Ionicons
                  name={currencyDropdownOpen ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={NAVY}
                />
              </TouchableOpacity>

              {currencyDropdownOpen && (
                <View style={styles.dropdownList}>
                  {CURRENCIES.map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[styles.dropdownItem, selectedCurrency === c && styles.dropdownItemActive]}
                      onPress={() => { setSelectedCurrency(c); setCurrencyDropdownOpen(false); }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.dropdownItemSymbol}>{CURRENCY_SYMBOLS[c]}</Text>
                      <View style={styles.dropdownItemInfo}>
                        <Text style={styles.dropdownItemCode}>{c}</Text>
                        <Text style={styles.dropdownItemName}>{CURRENCY_LABELS[c]}</Text>
                      </View>
                      {selectedCurrency === c && (
                        <Ionicons name="checkmark" size={16} color={NAVY} />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <View style={[styles.field, { marginTop: 12 }]}>
                <Text style={styles.fieldLabel}>{`Amount (${CURRENCY_SYMBOLS[selectedCurrency]}) *`}</Text>
                <TextInput
                  style={styles.input}
                  value={amount}
                  onChangeText={setAmount}
                  placeholder="100.00"
                  placeholderTextColor="#64748B"
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </View>
            </LinearGradient>

            {/* Additional Settings */}
            <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.section}>
              <Text style={styles.sectionTitle}>Additional Settings</Text>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Description (Optional)</Text>
                <TextInput
                  style={[styles.input, styles.textarea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Payment description (optional)"
                  placeholderTextColor="#64748B"
                  multiline
                  textAlignVertical="top"
                />
              </View>
            </LinearGradient>

            {/* Summary */}
            {hasAmount && (
              <View style={styles.summaryCard}>
                <Ionicons name="information-circle-outline" size={16} color={SKY} />
                <Text style={styles.summaryText}>
                  You are depositing{" "}
                  <Text style={styles.summaryHighlight}>
                    {CURRENCY_SYMBOLS[selectedCurrency]}
                    {fmtAmt}{" "}{selectedCurrency}
                  </Text>
                  . You'll be redirected to complete payment securely via ErcasPay.
                </Text>
              </View>
            )}

            {/* Submit */}
            <TouchableOpacity
              style={[styles.submitBtn, disabledSubmit && { opacity: 0.5 }]}
              onPress={handleDeposit}
              disabled={disabledSubmit}
              activeOpacity={0.85}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={NAVY} />
              ) : (
                <>
                  <Ionicons name="add-circle-outline" size={20} color={NAVY} />
                  <Text style={styles.submitText}>
                    {hasAmount ? `Fund Wallet — ${CURRENCY_SYMBOLS[selectedCurrency]}${fmtAmt}` : "Fund Wallet"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: spacing.scrollBottomPadding },
  pad: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    paddingHorizontal: 18, gap: 14,
  },
  backRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  backText: { color: "#FFFFFF", fontFamily: "Roboto_400Regular", fontSize: 14 },

  warningCard: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: "rgba(10,30,80,0.55)",
    borderWidth: 1, borderColor: AMBER,
    borderRadius: 14, padding: 14,
  },
  warningText: {
    flex: 1, color: AMBER, fontFamily: "Roboto_400Regular", fontSize: 13, lineHeight: 18,
  },

  section: {
    borderRadius: 14, borderWidth: 1, borderColor: "rgba(120,190,255,0.7)",
    padding: 16,
  },
  sectionTitle: {
    color: "#FFFFFF", fontFamily: "Roboto_700Bold", fontSize: 16, marginBottom: 12,
  },
  field: { marginBottom: 12 },
  fieldLabel: {
    color: "#FFFFFF", fontFamily: "Roboto_500Medium", fontSize: 13, marginBottom: 6,
  },
  input: {
    backgroundColor: "#FFFFFF", borderRadius: 10, height: 42,
    paddingHorizontal: 12, color: NAVY,
    fontFamily: "Roboto_400Regular", fontSize: 14,
  },
  textarea: { height: 90, paddingTop: 10 },

  profileConfirm: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 },
  profileConfirmText: { color: GREEN, fontFamily: "Roboto_500Medium", fontSize: 13 },

  dropdownBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#FFFFFF", borderRadius: 10, height: 42,
    paddingHorizontal: 12, marginBottom: 6, gap: 8,
  },
  dropdownBtnText: {
    flex: 1, color: NAVY, fontFamily: "Roboto_400Regular", fontSize: 14,
  },
  dropdownList: {
    backgroundColor: "#FFFFFF", borderRadius: 10, overflow: "hidden", marginBottom: 6,
  },
  dropdownItem: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: "#E2E8F0",
  },
  dropdownItemActive: { backgroundColor: "#E6F0FF" },
  dropdownItemSymbol: {
    color: NAVY, fontFamily: "Roboto_700Bold", fontSize: 15, width: 24, textAlign: "center",
  },
  dropdownItemInfo: { flex: 1 },
  dropdownItemCode: { color: NAVY, fontFamily: "Roboto_500Medium", fontSize: 14 },
  dropdownItemName: { color: "#64748B", fontFamily: "Roboto_400Regular", fontSize: 12, marginTop: 1 },

  summaryCard: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    borderRadius: 18, borderWidth: 1, borderColor: SKY,
    backgroundColor: "rgba(10,30,80,0.55)", padding: 14,
  },
  summaryText: {
    flex: 1, color: "#FFFFFF", fontFamily: "Roboto_400Regular", fontSize: 13, lineHeight: 18,
  },
  summaryHighlight: { color: "#FFFFFF", fontFamily: "Roboto_700Bold" },

  submitBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: GREEN, borderRadius: 10, height: 46, marginTop: 4,
  },
  submitText: { color: NAVY, fontFamily: "Roboto_700Bold", fontSize: 15 },
});
