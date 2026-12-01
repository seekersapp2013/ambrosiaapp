import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from "react-native";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useColors } from "@/hooks/useColors";
import { spacing } from "@/tokens/spacing";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { AppLoader } from "@/components/AppLoader";
import { EmptyStateCard } from "@/components/ui/Card";
import { useRouter } from "expo-router";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useTierAccess } from "@/hooks/useTierAccess";
import {
  CURRENCIES, Currency, CURRENCY_SYMBOLS, CURRENCY_LABELS, formatAmount,
} from "@/utils/currency";

const GREEN = "#2CE51A";
const SKY = "#559EFD";
const NAVY = "#001233";

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

export default function WalletScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const C = useColors();
  const walletData = useQuery((api as any)["wallets/getWalletBalance"].getWalletBalance, {});
  const transactions = useQuery(
    (api as any)["wallets/getTransactionHistory"].getTransactionHistory,
    { limit: 50 },
  );

  const [selectedCurrency, setSelectedCurrency] = useState<Currency | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [view, setView] = useState<"main" | "fund">("main");
  const [showAll, setShowAll] = useState(false);
  const { currentTier, subscription, pastDueSubscription } = useTierAccess();

  const balances = walletData?.balances as Record<string, number> | undefined;
  const primaryCurrency = (walletData?.primaryCurrency ?? "USD") as Currency;
  const activeCurrency: Currency = selectedCurrency ?? primaryCurrency;

  React.useEffect(() => {
    if (walletData?.primaryCurrency && !selectedCurrency) {
      setSelectedCurrency(walletData.primaryCurrency as Currency);
    }
  }, [walletData?.primaryCurrency]);

  if (walletData === undefined) return <AppLoader />;

  const go = (path: string) => {
    history.push("/(tabs)/wallet");
    router.push(path as any);
  };

  const txList = (transactions as any[] | undefined) ?? [];
  const visibleTx = showAll ? txList : txList.slice(0, 3);

  return (
    <AppBackground>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <TopNav />

        {view === "fund" ? (
          /* ───────────── Fund Wallet options ───────────── */
          <View style={styles.pad}>
            <TouchableOpacity style={styles.backRow} onPress={() => setView("main")} activeOpacity={0.8}>
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
              <Text style={styles.backText}>Fund Wallet</Text>
            </TouchableOpacity>

            <TouchableOpacity activeOpacity={0.88} onPress={() => go("/(tabs)/bank-transfer")}>
              <LinearGradient
                colors={["#16418F", "#0B2A63"]}
                style={styles.fundCard}
              >
                <View style={styles.fundCardHead}>
                  <Ionicons name="business" size={30} color={SKY} />
                  <Text style={styles.fundCardTitle}>Bank Transfer</Text>
                  <Text style={styles.fundCardHint} numberOfLines={2}>
                    Add money via mobile or internet banking
                  </Text>
                  <Ionicons name="arrow-forward" size={22} color="#FFFFFF" />
                </View>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity activeOpacity={0.88} onPress={() => go("/(tabs)/deposit")} style={styles.topUpCard}>
              <View style={styles.topUpIcon}>
                <Ionicons name="card" size={26} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.topUpTitle}>Top-up with Card/Account</Text>
                <Text style={styles.topUpSub}>Add money directly from your bank card or account</Text>
              </View>
              <Ionicons name="arrow-forward" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          /* ───────────── Main wallet ───────────── */
          <View style={styles.pad}>
            <Text style={styles.tagline}>Simple secure payments for your healthcare needs</Text>
            <Text style={styles.currencyLabel}>Currency</Text>

            <View style={{ zIndex: 10 }}>
              <TouchableOpacity
                style={styles.dropdownBtn}
                onPress={() => setDropdownOpen((v) => !v)}
                activeOpacity={0.85}
              >
                <Text style={styles.dropdownBtnText}>
                  {CURRENCY_SYMBOLS[activeCurrency]}{"  "}{activeCurrency} — {CURRENCY_LABELS[activeCurrency]}
                </Text>
                <Ionicons name={dropdownOpen ? "chevron-up" : "chevron-down"} size={18} color={NAVY} />
              </TouchableOpacity>

              {dropdownOpen && (
                <View style={styles.dropdownList}>
                  {CURRENCIES.map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[styles.dropdownItem, activeCurrency === c && { backgroundColor: "#E8F0FE" }]}
                      onPress={() => { setSelectedCurrency(c); setDropdownOpen(false); }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.dropdownItemSymbol}>{CURRENCY_SYMBOLS[c]}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.dropdownItemCode}>{c}</Text>
                        <Text style={styles.dropdownItemName}>{CURRENCY_LABELS[c]}</Text>
                      </View>
                      {activeCurrency === c && <Ionicons name="checkmark" size={16} color="#16A34A" />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Balance card */}
            <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.balanceCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.balanceLabel}>Wallet Balance</Text>
                <Text style={styles.balanceAmount} numberOfLines={1} adjustsFontSizeToFit>
                  {CURRENCY_SYMBOLS[activeCurrency]}
                  {(balances?.[activeCurrency] ?? 0).toLocaleString("en-US", {
                    minimumFractionDigits: 2, maximumFractionDigits: 2,
                  })}
                </Text>
              </View>
              <View style={styles.balanceRight}>
                <TouchableOpacity style={styles.fundPill} onPress={() => setView("fund")} activeOpacity={0.85}>
                  <Text style={styles.fundPillText}>+ Fund Wallet</Text>
                </TouchableOpacity>
                <Ionicons name="wallet" size={64} color="#2F6FE0" style={styles.walletArt} />
              </View>
            </LinearGradient>

            {/* Action buttons */}
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.actionOuter} onPress={() => go("/(tabs)/withdraw")} activeOpacity={0.85}>
                <LinearGradient colors={["#1C4DA0", "#0E2C6A"]} style={styles.actionBtn}>
                  <Text style={styles.actionText}>Withdraw</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionOuter} onPress={() => go("/(tabs)/transfer")} activeOpacity={0.85}>
                <LinearGradient colors={["#1C4DA0", "#0E2C6A"]} style={styles.actionBtn}>
                  <Text style={styles.actionText}>Transfer</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionOuter, { flex: 1.35 }]}
                onPress={() => go("/(tabs)/deposit")}
                activeOpacity={0.85}
              >
                <View style={[styles.actionBtn, { backgroundColor: GREEN }]}>
                  <Text style={[styles.actionText, { color: NAVY, fontFamily: "Roboto_700Bold" }]}>Make Payment</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Subscription Tier Plan Banner */}
            <TouchableOpacity
              onPress={() => go("/(screens)/plans")}
              activeOpacity={0.85}
              style={{
                marginTop: 18,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: pastDueSubscription ? "#F59E0B" : "rgba(85,158,253,0.45)",
                backgroundColor: "#0E2963",
                paddingHorizontal: 14,
                paddingVertical: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                <Ionicons
                  name={pastDueSubscription ? "warning" : "layers"}
                  size={20}
                  color={pastDueSubscription ? "#F59E0B" : "#00E600"}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: "Roboto_700Bold", fontSize: 13.5, color: "#FFFFFF" }}>
                    {currentTier ? `${currentTier.name} Plan` : "Tier Plans"}
                  </Text>
                  <Text style={{ fontFamily: "Roboto_400Regular", fontSize: 11.5, color: "#D1D5DB" }}>
                    {pastDueSubscription
                      ? "Renewal payment failed — tap to renew"
                      : subscription && subscription.billingCycle !== "none"
                      ? `Active (${subscription.billingCycle}) • Tap to manage`
                      : "Upgrade tier or manage wallet billing"}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#559EFD" />
            </TouchableOpacity>

            {/* Recent transactions */}
            <View style={styles.txHeader}>
              <Text style={styles.txHeaderText}>Recent Transactions</Text>
              {txList.length > 3 && (
                <TouchableOpacity onPress={() => setShowAll((v) => !v)} hitSlop={8}>
                  <Text style={styles.seeAll}>{showAll ? "Show Less" : "See All"}</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.txCard}>
              {transactions === undefined ? (
                <ActivityIndicator color={SKY} style={{ marginVertical: 24 }} />
              ) : txList.length === 0 ? (
                <EmptyStateCard
                  icon="receipt-outline"
                  title="No transactions yet"
                  subtitle="Your transaction history will appear here"
                />
              ) : (
                visibleTx.map((tx) => {
                  const incoming = tx.type === "deposit" || tx.isIncoming;
                  const done = tx.status === "completed";
                  const counterparty = tx.isIncoming
                    ? (tx.fromUser?.username ? `From: @${tx.fromUser.username}` : undefined)
                    : (tx.toUser?.username ? `To: @${tx.toUser.username}` : undefined);
                  return (
                    <View key={tx._id} style={styles.txRow}>
                      <View style={[styles.txDot, { backgroundColor: incoming ? GREEN : "#D60A1D" }]} />
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.txTitle} numberOfLines={2}>{tx.description}</Text>
                        {counterparty ? <Text style={styles.txSub} numberOfLines={1}>{counterparty}</Text> : null}
                        <Text style={styles.txSub}>{formatDate(tx.createdAt)}</Text>
                      </View>
                      <View style={styles.txRight}>
                        <Text style={[styles.txAmount, { color: done ? GREEN : "#FBBF24" }]}>
                          {incoming ? "+" : "-"}{formatAmount(tx.amount, tx.currency)}
                        </Text>
                        <Text style={[styles.txStatus, { color: done ? GREEN : "#FBBF24" }]}>
                          {done ? "successful" : String(tx.status).toLowerCase()}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: spacing.scrollBottomPadding, width: "100%", maxWidth: 460, alignSelf: "center" },
  pad: { paddingHorizontal: 18, marginTop: 8 },

  tagline: { fontFamily: "Roboto_400Regular", fontSize: 12.5, color: "#FFFFFF", marginTop: 8 },
  currencyLabel: { fontFamily: "Roboto_400Regular", fontSize: 15, color: "#FFFFFF", marginTop: 6, marginBottom: 12 },

  dropdownBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    height: 40, borderRadius: 10, backgroundColor: "#FFFFFF", paddingHorizontal: 16,
  },
  dropdownBtnText: { fontFamily: "Roboto_400Regular", fontSize: 14, color: NAVY },
  dropdownList: {
    position: "absolute", top: 46, left: 0, right: 0, zIndex: 100,
    backgroundColor: "#FFFFFF", borderRadius: 10, overflow: "hidden",
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
  dropdownItem: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 16, paddingVertical: 11,
    borderBottomWidth: 1, borderBottomColor: "#E5E7EB",
  },
  dropdownItemSymbol: { fontFamily: "Roboto_700Bold", fontSize: 16, color: NAVY, width: 24, textAlign: "center" },
  dropdownItemCode: { fontFamily: "Roboto_500Medium", fontSize: 14, color: NAVY },
  dropdownItemName: { fontFamily: "Roboto_400Regular", fontSize: 11.5, color: "#64748B" },

  balanceCard: {
    marginTop: 26, borderRadius: 14, borderWidth: 1, borderColor: "rgba(120,190,255,0.7)",
    flexDirection: "row", padding: 16, minHeight: 112, overflow: "hidden",
  },
  balanceLabel: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#FFFFFF" },
  balanceAmount: { fontFamily: "Roboto_700Bold", fontSize: 28, color: "#FFFFFF", marginTop: 12 },
  balanceRight: { alignItems: "flex-end", justifyContent: "space-between", minWidth: 120 },
  fundPill: {
    backgroundColor: "#0A1E48", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7,
  },
  fundPillText: { fontFamily: "Roboto_500Medium", fontSize: 11.5, color: "#FFFFFF" },
  walletArt: { marginTop: 4 },

  actionRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  actionOuter: {
    flex: 1, borderRadius: 10, overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(85,158,253,0.3)",
  },
  actionBtn: { height: 40, justifyContent: "center", alignItems: "center" },
  actionText: { fontFamily: "Roboto_500Medium", fontSize: 13.5, color: "#FFFFFF" },

  txHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginTop: 28, marginBottom: 10,
  },
  txHeaderText: { fontFamily: "Roboto_400Regular", fontSize: 15, color: "#FFFFFF" },
  seeAll: { fontFamily: "Roboto_400Regular", fontSize: 14, color: SKY },
  txCard: {
    borderRadius: 18, borderWidth: 1, borderColor: SKY,
    backgroundColor: "rgba(10,30,80,0.55)", paddingHorizontal: 14, paddingVertical: 12, minHeight: 120,
  },
  txRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9 },
  txDot: { width: 24, height: 24, borderRadius: 12, marginRight: 12 },
  txTitle: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#FFFFFF" },
  txSub: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#E5E7EB" },
  txRight: { alignItems: "flex-end" },
  txAmount: { fontFamily: "Roboto_400Regular", fontSize: 12 },
  txStatus: { fontFamily: "Roboto_400Regular", fontSize: 11.5 },

  backRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  backText: { fontFamily: "Roboto_400Regular", fontSize: 14, color: "#FFFFFF" },
  fundCard: {
    borderRadius: 14, borderWidth: 1, borderColor: "rgba(120,190,255,0.7)",
    padding: 16, minHeight: 90, justifyContent: "center",
  },
  fundCardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  fundCardTitle: { fontFamily: "Roboto_500Medium", fontSize: 17, color: "#FFFFFF" },
  fundCardHint: { flex: 1, fontFamily: "Roboto_400Regular", fontSize: 10, color: "#FFFFFF", textAlign: "right" },
  topUpCard: {
    marginTop: 18, flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "#3B63B3", borderRadius: 8, borderWidth: 1, borderColor: "rgba(160,205,255,0.8)",
    paddingHorizontal: 14, paddingVertical: 14,
  },
  topUpIcon: {
    width: 42, height: 34, borderRadius: 4, backgroundColor: "#C7D2E5",
    justifyContent: "center", alignItems: "center",
  },
  topUpTitle: { fontFamily: "Roboto_700Bold", fontSize: 14.5, color: "#FFFFFF" },
  topUpSub: { fontFamily: "Roboto_400Regular", fontSize: 11, color: "#FFFFFF", marginTop: 2 },
});
