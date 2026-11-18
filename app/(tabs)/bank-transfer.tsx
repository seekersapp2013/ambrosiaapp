import React, { useState, useEffect, useMemo } from "react";
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator,
  Alert, KeyboardAvoidingView, Platform, TouchableOpacity,
} from "react-native";
import { useRouter } from "expo-router";
import { useAction, useQuery } from "convex/react";
import * as Clipboard from "expo-clipboard";
import { api } from "@/convex/_generated/api";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useColors } from "@/hooks/useColors";
import { spacing } from "@/tokens/spacing";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { AppInput } from "@/components/ui/Input";

const COOLDOWN_SECONDS = 60;

export default function BankTransferScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const C = useColors();

  // â”€â”€ Data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const account = useQuery(
    (api as any)["wallets/dedicatedAccounts"].getMyDedicatedAccount,
    {},
  );
  const profile = useQuery(api.profiles.getMyProfile);
  const provision = useAction((api as any).paystackDva.provisionDedicatedAccount);
  const reconcile = useAction((api as any).paystackDva.reconcileDedicatedDeposits);

  // â”€â”€ Profile prefill â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const profileName = (profile?.name ?? (profile?.user as any)?.name ?? "").trim();
  const profileEmail = ((profile?.user as any)?.email ?? "").trim();
  const profilePhone = ((profile as any)?.phoneNumber ?? (profile?.user as any)?.phone ?? "").trim();

  const [firstFromProfile, lastFromProfile] = useMemo(() => {
    if (!profileName) return ["", ""];
    const parts = profileName.split(/\s+/);
    return [parts[0] ?? "", parts.slice(1).join(" ")];
  }, [profileName]);

  // â”€â”€ KYC form state (only for fields we don't already have) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bvn, setBvn] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // â”€â”€ Manual reconcile state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const resolvedFirst = firstFromProfile || firstName.trim();
  const resolvedLast = lastFromProfile || lastName.trim();
  const resolvedEmail = profileEmail || email.trim();
  const resolvedPhone = profilePhone || phone.trim();

  const bvnValid = /^\d{11}$/.test(bvn.trim());
  const kycValid =
    !!resolvedFirst && !!resolvedLast && !!resolvedEmail && !!resolvedPhone && bvnValid;

  const handleProvision = async () => {
    if (!kycValid) {
      Alert.alert("Missing details", "Please complete all fields. BVN must be 11 digits.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await provision({
        bvn: bvn.trim(),
        firstName: resolvedFirst,
        lastName: resolvedLast,
        phone: resolvedPhone,
        email: resolvedEmail,
      });
      // Clear the BVN from memory as soon as the request completes.
      setBvn("");
      Alert.alert(
        "Account Setup Started",
        result?.message ??
          "Your dedicated bank account is being created. It will appear here shortly.",
      );
    } catch (e: any) {
      Alert.alert("Could not create account", e?.message ?? "Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckPayment = async () => {
    if (cooldown > 0 || checking) return;
    setChecking(true);
    try {
      const result = await reconcile({});
      if (result?.status === "cooldown") {
        setCooldown(result.retryAfterSeconds ?? COOLDOWN_SECONDS);
        Alert.alert("Please wait", result.message);
      } else if (result?.status === "no_account") {
        Alert.alert("Not ready", result.message);
      } else {
        setCooldown(COOLDOWN_SECONDS);
        Alert.alert(
          result?.credited > 0 ? "Wallet Updated" : "No New Payments",
          result?.message ?? "",
        );
      }
    } catch (e: any) {
      Alert.alert("Check failed", e?.message ?? "Please try again shortly.");
    } finally {
      setChecking(false);
    }
  };

  const copy = async (value: string, label: string) => {
    await Clipboard.setStringAsync(value);
    Alert.alert("Copied", `${label} copied to clipboard.`);
  };

  // â”€â”€ Loading â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (account === undefined || profile === undefined) {
    return (
      <AppBackground style={{ flex: 1 }}>
        <View style={styles.center}>
          <ActivityIndicator color={C.actionPrimary} />
        </View>
      </AppBackground>
    );
  }

  const isActive = account && account.status === "active" && account.accountNumber;
  const isPending = account && account.status === "pending";

  return (
    <AppBackground>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TopNav />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity
            style={styles.backRow}
            onPress={() => history.goBack(router, "/(tabs)/wallet")}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            <Text style={styles.backText}>Bank Transfer</Text>
          </TouchableOpacity>

          {isActive ? (
            <>
              <LinearGradient
                colors={["#16418F", "#0B2A63"]}
                style={styles.bankCard}
              >
                <View style={styles.cardHeader}>
                  <Ionicons name="business" size={22} color="#559EFD" />
                  <Text style={styles.cardTitle}>Bank Transfer</Text>
                </View>
                <Text style={styles.hint}>Add money via mobile or internet banking</Text>

                <Text style={styles.smallLabel}>Wallet Account Number</Text>
                <View style={styles.numberRow}>
                  <Text style={styles.accountNumber}>{account.accountNumber}</Text>
                  <TouchableOpacity
                    style={styles.copyPill}
                    onPress={() => copy(account.accountNumber, "Account number")}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.copyPillText}>Copy Number</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.divider} />

                <Text style={styles.smallLabel}>Account Name</Text>
                <View style={styles.numberRow}>
                  <Text style={styles.detailValue}>{account.accountName}</Text>
                  <TouchableOpacity
                    style={styles.copyIcon}
                    onPress={() => copy(account.accountName, "Account name")}
                    hitSlop={8}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="copy-outline" size={18} color="#559EFD" />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.smallLabel, { marginTop: 12 }]}>Bank</Text>
                <Text style={styles.detailValue}>{account.bankName}</Text>
              </LinearGradient>

              <View style={styles.infoBanner}>
                <Ionicons name="information-circle-outline" size={16} color="#559EFD" />
                <Text style={styles.infoText}>
                  Transfer money to this account from any Nigerian bank. Your NGN wallet
                  is credited automatically once the transfer is received.
                </Text>
              </View>

              <View style={styles.submitWrap}>
                <TouchableOpacity
                  style={[styles.primaryBtn, (cooldown > 0 || checking) && styles.btnDisabled]}
                  onPress={handleCheckPayment}
                  disabled={cooldown > 0 || checking}
                  activeOpacity={0.85}
                >
                  {checking ? (
                    <ActivityIndicator color="#0B2253" />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={18} color="#0B2253" />
                      <Text style={styles.primaryBtnText}>
                        {cooldown > 0
                          ? `I have made Payment (${cooldown}s)`
                          : "I have made Payment"}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
                <Text style={styles.helperText}>
                  Already sent money? Tap to check for your deposit. Payments usually
                  arrive automatically within a minute.
                </Text>
              </View>
            </>
          ) : isPending ? (
            <View style={styles.panel}>
              <View style={styles.pendingWrap}>
                <ActivityIndicator color="#559EFD" />
                <Text style={styles.pendingTitle}>Setting up your account</Text>
                <Text style={styles.pendingText}>
                  We're creating your dedicated bank account with Paystack. This usually
                  takes a few seconds — your account details will appear here
                  automatically.
                </Text>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.infoBanner}>
                <Ionicons name="shield-checkmark-outline" size={16} color="#559EFD" />
                <Text style={styles.infoText}>
                  We'll create a dedicated NGN bank account for you to receive deposits.
                  Your BVN is sent securely to Paystack for verification and is never
                  stored by us.
                </Text>
              </View>

              <View style={styles.panel}>
                <Text style={styles.sectionTitle}>Verify Your Identity</Text>

                {!firstFromProfile && (
                  <AppInput
                    label="First Name *"
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="First name"
                    returnKeyType="next"
                  />
                )}
                {!lastFromProfile && (
                  <AppInput
                    label="Last Name *"
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Last name"
                    returnKeyType="next"
                  />
                )}
                {!profileEmail && (
                  <AppInput
                    label="Email Address *"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="your@email.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="next"
                  />
                )}
                {!profilePhone && (
                  <AppInput
                    label="Phone Number *"
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="08121303854"
                    keyboardType="phone-pad"
                    returnKeyType="next"
                  />
                )}

                <AppInput
                  label="BVN (Bank Verification Number) *"
                  value={bvn}
                  onChangeText={(t) => setBvn(t.replace(/\D/g, "").slice(0, 11))}
                  placeholder="11-digit BVN"
                  keyboardType="number-pad"
                  returnKeyType="done"
                  hint="Dial *565*0# on your registered line to get your BVN."
                  error={bvn.length > 0 && !bvnValid ? "BVN must be 11 digits" : undefined}
                />

                {(firstFromProfile || profileEmail || profilePhone) && (
                  <View style={styles.profileConfirm}>
                    <Ionicons name="checkmark-circle" size={16} color="#2CE51A" />
                    <Text style={styles.profileConfirmText}>Using details from your profile</Text>
                  </View>
                )}
              </View>

              <View style={styles.submitWrap}>
                <TouchableOpacity
                  style={[styles.primaryBtn, (!kycValid || submitting) && styles.btnDisabled]}
                  onPress={handleProvision}
                  disabled={!kycValid || submitting}
                  activeOpacity={0.85}
                >
                  {submitting ? (
                    <ActivityIndicator color="#0B2253" />
                  ) : (
                    <>
                      <Ionicons name="business-outline" size={18} color="#0B2253" />
                      <Text style={styles.primaryBtnText}>Create Bank Account</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    paddingHorizontal: 18, paddingTop: 8, gap: 14,
    paddingBottom: spacing.scrollBottomPadding,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  backRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  backText: { color: "#FFFFFF", fontFamily: "Roboto_400Regular", fontSize: 14 },

  bankCard: {
    borderRadius: 14, borderWidth: 1, borderColor: "rgba(120,190,255,0.7)", padding: 16,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { color: "#FFFFFF", fontFamily: "Roboto_700Bold", fontSize: 16 },
  hint: {
    color: "rgba(255,255,255,0.75)", fontFamily: "Roboto_400Regular",
    fontSize: 12, marginTop: 4, marginBottom: 16,
  },
  smallLabel: { color: "#FFFFFF", fontFamily: "Roboto_400Regular", fontSize: 12, marginBottom: 4 },
  numberRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  accountNumber: {
    color: "#FFFFFF", fontFamily: "Roboto_700Bold", fontSize: 18, letterSpacing: 1, flex: 1,
  },
  copyPill: {
    backgroundColor: "#2CE51A", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6,
  },
  copyPillText: { color: "#0B2253", fontFamily: "Roboto_700Bold", fontSize: 11 },
  copyIcon: { padding: 4 },
  divider: { height: 1, backgroundColor: "rgba(120,190,255,0.3)", marginVertical: 14 },
  detailValue: { color: "#FFFFFF", fontFamily: "Roboto_500Medium", fontSize: 14, flex: 1 },

  infoBanner: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    borderWidth: 1, borderRadius: 18, padding: 14,
    borderColor: "#559EFD", backgroundColor: "rgba(10,30,80,0.55)",
  },
  infoText: {
    flex: 1, color: "rgba(255,255,255,0.85)", fontFamily: "Roboto_400Regular",
    fontSize: 12, lineHeight: 18,
  },

  panel: {
    borderRadius: 18, borderWidth: 1, borderColor: "#559EFD",
    backgroundColor: "rgba(10,30,80,0.55)", padding: 16,
  },
  sectionTitle: {
    color: "#FFFFFF", fontFamily: "Roboto_700Bold", fontSize: 16, marginBottom: 12,
  },

  profileConfirm: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 },
  profileConfirmText: { color: "#2CE51A", fontFamily: "Roboto_500Medium", fontSize: 12 },

  pendingWrap: { alignItems: "center", gap: 12, paddingVertical: 16 },
  pendingTitle: { color: "#FFFFFF", fontFamily: "Roboto_700Bold", fontSize: 16 },
  pendingText: {
    color: "rgba(255,255,255,0.8)", fontFamily: "Roboto_400Regular",
    fontSize: 12, textAlign: "center", lineHeight: 18,
  },

  submitWrap: { gap: 12 },
  primaryBtn: {
    height: 44, borderRadius: 10, backgroundColor: "#2CE51A",
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  primaryBtnText: { color: "#0B2253", fontFamily: "Roboto_700Bold", fontSize: 14 },
  btnDisabled: { opacity: 0.5 },
  helperText: {
    color: "rgba(255,255,255,0.75)", fontFamily: "Roboto_400Regular",
    fontSize: 12, textAlign: "center", lineHeight: 18,
  },
});
