import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  ActivityIndicator,
  Image,
  Alert,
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
import { OTPInput } from "@/components/ui/Input";
import { formatAmount } from "@/utils/currency";
import { getBankLogoUrl } from "@/utils/paystackBanking";
import { verifyPin } from "@/utils/pinHash";

const GREEN = "#2CE51A";
const SKY = "#559EFD";
const NAVY = "#001233";
const AMBER = "#F5A623";
const DANGER = "#FF6B6B";

export default function WithdrawScreen() {
  const router = useRouter();
  const history = useNavigationHistory();

  // ── Convex ────────────────────────────────────────────────────────────────
  const walletData = useQuery(
    (api as any)["wallets/getWalletBalance"].getWalletBalance,
    {},
  );
  const linkedAccounts = useQuery(
    (api as any)["wallets/bankAccounts"].getWithdrawalBankAccounts,
  );
  const profile = useQuery(api.profiles.getMyProfile);
  const processWithdrawal = useAction(
    (api as any)["wallets/withdrawFunds"].processWithdrawal,
  );

  // ── Form state ────────────────────────────────────────────────────────────
  const [amount, setAmount] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // ── PIN modal state ───────────────────────────────────────────────────────
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pin, setPin] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  // ── Derived ───────────────────────────────────────────────────────────────
  const ngnBalance =
    (walletData?.balances as Record<string, number> | undefined)?.NGN ?? 0;
  const parsedAmount = parseFloat(amount);
  const hasAmount = !!parsedAmount && parsedAmount > 0;
  const hasSufficientFunds = parsedAmount <= ngnBalance;
  const selectedAccount =
    Array.isArray(linkedAccounts)
      ? linkedAccounts.find((a: any) => a._id === selectedAccountId)
      : null;
  const canProceed =
    hasAmount && hasSufficientFunds && !!selectedAccount && !isProcessing;

  // PIN validation — only active once all 4 digits are entered
  const pinComplete = pin.length === 4;
  const pinValid = pinComplete && !!profile?.pinHash && verifyPin(pin, profile.pinHash);
  const pinInvalid = pinComplete && !pinValid;

  // ── Handlers ──────────────────────────────────────────────────────────────

  // Step 1: validate form, open PIN modal
  const handlePressWithdraw = () => {
    if (!hasAmount) {
      Alert.alert("Invalid Amount", "Please enter a valid amount greater than zero.");
      return;
    }
    if (!hasSufficientFunds) {
      Alert.alert("Insufficient Balance", "You don't have enough NGN in your wallet.");
      return;
    }
    if (!selectedAccount) {
      Alert.alert(
        "No Account Selected",
        "Please select a bank account to withdraw to, or link one first.",
      );
      return;
    }
    setPin("");
    setPinModalVisible(true);
  };

  // Step 2: PIN already verified reactively — just call action
  const handleConfirmPin = async () => {
    if (!pinValid || !selectedAccount) return;

    setPinModalVisible(false);
    setIsProcessing(true);
    try {
      await processWithdrawal({
        amount: parsedAmount,
        currency: "NGN",
        bankAccountId: selectedAccount._id,
        pin,
      });
      Alert.alert(
        "Withdrawal Submitted",
        `Your withdrawal of ${formatAmount(parsedAmount, "NGN")} has been submitted to ${selectedAccount.bankName}. Processing may take a few hours.`,
        [{ text: "OK", onPress: () => history.goBack(router, "/(tabs)/wallet") }],
      );
      setAmount("");
      setSelectedAccountId(null);
    } catch (err: any) {
      Alert.alert("Withdrawal Failed", err.message || "Something went wrong. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancelPin = () => {
    setPinModalVisible(false);
    setPin("");
  };

  const submitLabel = isProcessing
    ? "Processing..."
    : hasAmount && canProceed
    ? `Withdraw ${formatAmount(parsedAmount, "NGN")}`
    : "Withdraw NGN";

  return (
    <AppBackground>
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
              <Text style={styles.backText}>Withdraw Funds</Text>
            </TouchableOpacity>

            {/* ── Balance pill ─────────────────────────────────────────── */}
            {walletData !== undefined && (
              <View style={styles.balancePill}>
                <Ionicons name="wallet-outline" size={14} color={SKY} />
                <Text style={styles.balancePillText}>
                  NGN Balance:{" "}
                  <Text style={styles.balancePillAmount}>
                    {formatAmount(ngnBalance, "NGN")}
                  </Text>
                </Text>
              </View>
            )}

            {/* ── Info banner ──────────────────────────────────────────── */}
            <View style={styles.infoCard}>
              <Ionicons name="information-circle-outline" size={16} color={AMBER} />
              <Text style={styles.infoText}>
                Withdrawals are processed in Nigerian Naira (NGN) only and typically
                arrive within 1–3 business days.
              </Text>
            </View>

            {/* ── Amount ───────────────────────────────────────────────── */}
            <Text style={styles.label}>Amount (₦)</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={(v) => setAmount(v)}
              placeholder="0.00"
              placeholderTextColor="#64748B"
              keyboardType="decimal-pad"
              returnKeyType="done"
              editable={!isProcessing}
              autoFocus
            />
            {hasAmount && !hasSufficientFunds ? (
              <Text style={styles.errorText}>Insufficient NGN balance</Text>
            ) : walletData !== undefined ? (
              <Text style={styles.hintText}>
                Available: {formatAmount(ngnBalance, "NGN")}
              </Text>
            ) : null}

            {/* ── Bank Account Selection ───────────────────────────────── */}
            <View style={styles.sectionRow}>
              <Text style={[styles.label, { marginTop: 0, marginBottom: 0 }]}>Withdraw To</Text>
              <TouchableOpacity
                onPress={() => router.push("/auth/ManageBankAccountsScreen" as any)}
                style={styles.manageBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="pencil-outline" size={14} color={SKY} />
                <Text style={styles.manageBtnText}>Manage</Text>
              </TouchableOpacity>
            </View>

            {linkedAccounts === undefined ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.hintText}>Loading accounts...</Text>
              </View>
            ) : linkedAccounts.length === 0 ? (
              <TouchableOpacity
                onPress={() => router.push("/auth/ManageBankAccountsScreen" as any)}
                style={styles.emptyAccountBtn}
              >
                <Ionicons name="add-circle-outline" size={24} color={SKY} />
                <Text style={styles.emptyAccountTitle}>Link a Bank Account</Text>
                <Text style={styles.emptyAccountSub}>
                  You need to link a bank account before withdrawing
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.accountList}>
                {linkedAccounts.map((acc: any) => {
                  const isSelected = selectedAccountId === acc._id;
                  return (
                    <TouchableOpacity
                      key={acc._id}
                      onPress={() => setSelectedAccountId(acc._id)}
                      activeOpacity={0.88}
                    >
                      <LinearGradient
                        colors={["#1B4FA8", "#0B2A63"]}
                        style={[styles.accountRow, isSelected && styles.accountRowSelected]}
                      >
                        <BankLogo slug={acc.bankSlug} size={36} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.accountName}>{acc.bankName}</Text>
                          <Text style={styles.accountSub}>
                            {acc.accountNumber} · {acc.accountName}
                          </Text>
                        </View>
                        {isSelected && (
                          <Ionicons name="checkmark-circle" size={22} color={GREEN} />
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* ── Summary ──────────────────────────────────────────────── */}
            {canProceed && (
              <View style={styles.summaryCard}>
                <Ionicons name="checkmark-circle-outline" size={16} color={GREEN} />
                <Text style={styles.summaryText}>
                  Withdrawing{" "}
                  <Text style={styles.summaryHighlight}>
                    {formatAmount(parsedAmount, "NGN")}
                  </Text>{" "}
                  to{" "}
                  <Text style={styles.summaryHighlight}>{selectedAccount.bankName}</Text>.
                  Remaining balance:{" "}
                  <Text style={styles.summaryHighlight}>
                    {formatAmount(ngnBalance - parsedAmount, "NGN")}
                  </Text>
                  .
                </Text>
              </View>
            )}

            {/* ── Submit ───────────────────────────────────────────────── */}
            <TouchableOpacity
              style={[styles.primaryBtn, (!canProceed || isProcessing) && styles.btnDisabled]}
              onPress={handlePressWithdraw}
              disabled={!canProceed}
              activeOpacity={0.85}
            >
              {isProcessing ? (
                <ActivityIndicator size="small" color={NAVY} />
              ) : (
                <Ionicons name="cash-outline" size={20} color={NAVY} />
              )}
              <Text style={styles.primaryBtnText}>{submitLabel}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── PIN Confirmation Modal ─────────────────────────────────────────── */}
      <Modal
        visible={pinModalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCancelPin}
      >
        <View style={styles.modalOverlay}>
          <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.pinSheet}>
            {/* Header */}
            <View style={styles.pinSheetHeader}>
              <View style={styles.pinIconWrap}>
                <Ionicons name="lock-closed" size={24} color={SKY} />
              </View>
              <Text style={styles.pinTitle}>Confirm Withdrawal</Text>
              <Text style={styles.pinSubtitle}>
                Enter your 4-digit transaction PIN to authorise this withdrawal
              </Text>
            </View>

            {/* PIN input */}
            <OTPInput
              value={pin}
              onChange={(v) => setPin(v)}
              length={4}
              error={pinInvalid}
              success={pinValid}
              containerStyle={styles.pinInput}
            />

            {/* Inline PIN status */}
            {pinComplete && (
              <View style={styles.pinStatusRow}>
                <Ionicons
                  name={pinValid ? "checkmark-circle" : "close-circle"}
                  size={16}
                  color={pinValid ? GREEN : DANGER}
                />
                <Text style={[styles.pinStatusText, { color: pinValid ? GREEN : DANGER }]}>
                  {pinValid ? "PIN correct" : "Incorrect PIN — try again"}
                </Text>
              </View>
            )}

            {/* Actions */}
            <View style={styles.pinActions}>
              <TouchableOpacity
                onPress={handleCancelPin}
                style={styles.pinCancelBtn}
                activeOpacity={0.85}
              >
                <LinearGradient colors={["#1C4DA0", "#0E2C6A"]} style={styles.pinBtnFill}>
                  <Text style={styles.pinCancelText}>Cancel</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmPin}
                disabled={!pinValid}
                style={[styles.pinConfirmBtn, !pinValid && styles.btnDisabled]}
                activeOpacity={0.85}
              >
                <Ionicons name="checkmark" size={18} color={NAVY} />
                <Text style={styles.primaryBtnText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>
    </AppBackground>
  );
}

// ── BankLogo sub-component ────────────────────────────────────────────────────

function BankLogo({ slug, size = 36 }: { slug?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!slug || failed) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 4,
          backgroundColor: "rgba(255,255,255,0.15)",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Ionicons name="business-outline" size={size * 0.55} color="#FFFFFF" />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: getBankLogoUrl(slug) }}
      style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: "#FFFFFF" }}
      onError={() => setFailed(true)}
      resizeMode="contain"
    />
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: {
    paddingBottom: spacing.scrollBottomPadding,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
  },
  pad: { paddingHorizontal: 18, marginTop: 8 },

  backRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  backText: { fontFamily: "Roboto_400Regular", fontSize: 14, color: "#FFFFFF" },

  label: {
    fontFamily: "Roboto_400Regular",
    fontSize: 15,
    color: "#FFFFFF",
    marginTop: 18,
    marginBottom: 8,
  },
  input: {
    height: 42,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: NAVY,
  },
  hintText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#FFFFFF",
    marginTop: 6,
  },
  errorText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12,
    color: DANGER,
    marginTop: 6,
  },

  // Balance pill
  balancePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "rgba(10,30,80,0.55)",
    borderWidth: 1,
    borderColor: SKY,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 12,
  },
  balancePillText: { fontFamily: "Roboto_400Regular", fontSize: 13, color: "#FFFFFF" },
  balancePillAmount: { fontFamily: "Roboto_700Bold", color: "#FFFFFF" },

  // Info banner
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "rgba(10,30,80,0.55)",
    borderWidth: 1,
    borderColor: AMBER,
    borderRadius: 18,
    padding: 14,
  },
  infoText: {
    flex: 1,
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: AMBER,
    lineHeight: 18,
  },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    marginBottom: 8,
  },

  // Manage button
  manageBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  manageBtnText: { fontFamily: "Roboto_500Medium", fontSize: 13, color: SKY },

  // Loading row
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
  },

  // Empty account prompt
  emptyAccountBtn: {
    alignItems: "center",
    gap: 6,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: SKY,
    borderStyle: "dashed",
    backgroundColor: "rgba(10,30,80,0.55)",
  },
  emptyAccountTitle: { fontFamily: "Roboto_500Medium", fontSize: 15, color: SKY },
  emptyAccountSub: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#FFFFFF",
    textAlign: "center",
  },

  // Account list
  accountList: { gap: 10 },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(120,190,255,0.7)",
  },
  accountRowSelected: { borderColor: GREEN, borderWidth: 2 },
  accountName: { fontFamily: "Roboto_500Medium", fontSize: 15, color: "#FFFFFF" },
  accountSub: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11,
    color: "#FFFFFF",
    marginTop: 2,
  },

  // Summary
  summaryCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 16,
    backgroundColor: "rgba(10,30,80,0.55)",
    borderWidth: 1,
    borderColor: SKY,
    borderRadius: 18,
    padding: 14,
  },
  summaryText: {
    flex: 1,
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#FFFFFF",
    lineHeight: 18,
  },
  summaryHighlight: { fontFamily: "Roboto_700Bold", color: "#FFFFFF" },

  // Primary button
  primaryBtn: {
    marginTop: 20,
    height: 46,
    borderRadius: 10,
    backgroundColor: GREEN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: { fontFamily: "Roboto_700Bold", fontSize: 15, color: NAVY },
  btnDisabled: { opacity: 0.5 },

  // PIN modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "flex-end",
  },
  pinSheet: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(120,190,255,0.7)",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
    gap: 16,
  },
  pinSheetHeader: { alignItems: "center", gap: 8 },
  pinIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(10,30,80,0.55)",
    borderWidth: 1,
    borderColor: SKY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  pinTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    color: "#FFFFFF",
    textAlign: "center",
  },
  pinSubtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#FFFFFF",
    textAlign: "center",
    lineHeight: 18,
  },
  pinInput: { alignSelf: "center" },
  pinStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: -8,
  },
  pinStatusText: { fontFamily: "Roboto_500Medium", fontSize: 13 },
  pinActions: { flexDirection: "row", gap: 12, marginTop: 8 },
  pinCancelBtn: { flex: 1, height: 46, borderRadius: 10, overflow: "hidden" },
  pinBtnFill: { flex: 1, alignItems: "center", justifyContent: "center" },
  pinCancelText: { fontFamily: "Roboto_500Medium", fontSize: 15, color: "#FFFFFF" },
  pinConfirmBtn: {
    flex: 2,
    height: 46,
    borderRadius: 10,
    backgroundColor: GREEN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
