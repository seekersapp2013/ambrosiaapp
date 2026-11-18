import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { spacing } from "@/tokens/spacing";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import {
  CURRENCIES, Currency, CURRENCY_SYMBOLS, CURRENCY_LABELS, formatAmount,
} from "@/utils/currency";

const GREEN = "#2CE51A";
const SKY = "#559EFD";
const NAVY = "#001233";
const AMBER = "#F5A623";
const RED = "#FF6B6B";

type SearchedUser = {
  username: string;
  name?: string;
  avatarUrl?: string | null;
};

export default function TransferScreen() {
  const router = useRouter();
  const history = useNavigationHistory();

  // â”€â”€ State â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>("USD");
  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false);
  const [transferAmount, setTransferAmount] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<SearchedUser | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const searchInputRef = useRef<TextInput>(null);
  const currencySynced = useRef(false);

  // â”€â”€ Convex â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const walletBalance = useQuery(
    (api as any)["wallets/getWalletBalance"].getWalletBalance,
    { currency: selectedCurrency },
  );
  const searchResults = useQuery(
    api.profiles.searchProfiles,
    searchQuery.trim().length >= 1 && !selectedUser ? { query: searchQuery.trim() } : "skip",
  );
  const transferFunds = useMutation(
    (api as any)["wallets/transferFunds"].transferFunds,
  );

  useEffect(() => {
    if (!currencySynced.current && walletBalance?.primaryCurrency) {
      const pc = walletBalance.primaryCurrency as Currency;
      if (CURRENCIES.includes(pc)) setSelectedCurrency(pc);
      currencySynced.current = true;
    }
  }, [walletBalance?.primaryCurrency]);

  // â”€â”€ Derived â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const parsedAmount = parseFloat(transferAmount);
  const currentBalance =
    (walletBalance?.balances as Record<string, number> | undefined)?.[selectedCurrency] ?? 0;
  const hasAmount = !!parsedAmount && parsedAmount > 0;
  const hasSufficientFunds = parsedAmount <= currentBalance;
  const isValid = hasAmount && !!selectedUser && hasSufficientFunds;

  // â”€â”€ Handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleUserSelect = (user: SearchedUser) => {
    setSelectedUser(user);
    setSearchQuery(user.username);
  };

  const handleClearUser = () => {
    setSelectedUser(null);
    setSearchQuery("");
    setMessage(null);
    setTimeout(() => searchInputRef.current?.focus(), 100);
  };

  const handleTransfer = async () => {
    if (!isValid || !selectedUser) return;
    if (parsedAmount <= 0) {
      setMessage({ text: "Please enter a valid amount", isError: true });
      return;
    }

    setIsProcessing(true);
    setMessage(null);
    try {
      const result = await transferFunds({
        recipientUsername: selectedUser.username,
        amount: parsedAmount,
        currency: selectedCurrency,
        description: `Transfer to @${selectedUser.username}`,
      });

      const successText =
        `Successfully sent ${formatAmount(parsedAmount, selectedCurrency)} to @${selectedUser.username}. ` +
        `New balance: ${formatAmount(result.senderNewBalance, result.currency)}`;

      setMessage({ text: successText, isError: false });
      setTransferAmount("");
      setSelectedUser(null);
      setSearchQuery("");
      setTimeout(() => history.goBack(router, "/(tabs)/wallet"), 2000);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Transfer failed";
      setMessage({ text: `Error: ${errMsg}`, isError: true });
    } finally {
      setIsProcessing(false);
    }
  };

  const showDropdown =
    !selectedUser &&
    searchQuery.trim().length >= 1 &&
    Array.isArray(searchResults) &&
    searchResults.length > 0;


  const avatar = (u: { name?: string; username?: string }) => (
    <View style={styles.userAvatar}>
      <Text style={styles.userAvatarText}>
        {(u.name ?? u.username ?? "?")[0].toUpperCase()}
      </Text>
    </View>
  );

  return (
    <AppBackground style={{ flex: 1 }}>
      <TopNav />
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
          <TouchableOpacity
            style={styles.backRow}
            onPress={() => history.goBack(router, "/(tabs)/wallet")}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            <Text style={styles.backText}>Transfer Funds</Text>
          </TouchableOpacity>

          {walletBalance !== undefined && (
            <View style={styles.balancePill}>
              <Ionicons name="wallet-outline" size={14} color={SKY} />
              <Text style={styles.balancePillText}>
                Available:{" "}
                <Text style={styles.balancePillAmount}>
                  {formatAmount(currentBalance, selectedCurrency)}
                </Text>
              </Text>
            </View>
          )}

          {/* Recipient search */}
          <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.section}>
            <Text style={styles.sectionTitle}>Search & Select Recipient</Text>
            <Text style={styles.fieldLabel}>
              Search by username or name <Text style={{ color: GREEN }}>*</Text>
            </Text>

            <View style={styles.searchRow}>
              <Ionicons
                name={selectedUser ? "person-circle-outline" : "search-outline"}
                size={18}
                color={selectedUser ? GREEN : "#64748B"}
                style={{ marginRight: 8 }}
              />
              <TextInput
                ref={searchInputRef}
                style={styles.searchInline}
                value={searchQuery}
                onChangeText={(v) => {
                  setSearchQuery(v);
                  if (selectedUser) setSelectedUser(null);
                  setMessage(null);
                }}
                placeholder="Search by username or name..."
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isProcessing}
              />
              {selectedUser && (
                <TouchableOpacity
                  onPress={handleClearUser}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={18} color="#64748B" />
                </TouchableOpacity>
              )}
            </View>

            {showDropdown && (
              <View style={styles.dropdownList}>
                {(searchResults as any[]).slice(0, 8).map((user: any) => (
                  <TouchableOpacity
                    key={user._id ?? user.username}
                    style={styles.userItem}
                    onPress={() =>
                      handleUserSelect({
                        username: user.username,
                        name: user.name,
                        avatarUrl: user.avatarUrl,
                      })
                    }
                    activeOpacity={0.8}
                  >
                    {avatar(user)}
                    <View style={styles.userInfo}>
                      <Text style={styles.userUsername}>@{user.username}</Text>
                      {user.name ? <Text style={styles.userName}>{user.name}</Text> : null}
                    </View>
                    <Ionicons name="chevron-forward" size={14} color="#64748B" />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {!selectedUser &&
              searchQuery.trim().length >= 1 &&
              Array.isArray(searchResults) &&
              searchResults.length === 0 && (
                <Text style={styles.noResults}>No users found for "{searchQuery}"</Text>
              )}

            {selectedUser && (
              <View style={styles.selectedUserChip}>
                {avatar(selectedUser)}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.userUsername, { color: "#FFFFFF" }]}>@{selectedUser.username}</Text>
                  {selectedUser.name ? (
                    <Text style={[styles.userName, { color: "#D6E6FF" }]}>{selectedUser.name}</Text>
                  ) : null}
                </View>
                <Ionicons name="checkmark-circle" size={18} color={GREEN} />
              </View>
            )}
          </LinearGradient>

          {/* Currency */}
          <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.section}>
            <Text style={styles.sectionTitle}>Currency</Text>
            <TouchableOpacity
              style={styles.dropdownBtn}
              onPress={() => setCurrencyDropdownOpen((v) => !v)}
              activeOpacity={0.85}
              disabled={isProcessing}
            >
              <Text style={styles.dropdownBtnText}>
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
          </LinearGradient>

          {/* Amount */}
          <LinearGradient colors={["#1B4FA8", "#0B2A63"]} style={styles.section}>
            <Text style={styles.sectionTitle}>Amount ({CURRENCY_SYMBOLS[selectedCurrency]})</Text>
            <TextInput
              style={[
                styles.amountInput,
                hasAmount && !hasSufficientFunds ? { borderWidth: 1.5, borderColor: RED } : null,
              ]}
              value={transferAmount}
              onChangeText={(v) => { setTransferAmount(v); setMessage(null); }}
              placeholder="0.00"
              placeholderTextColor="#64748B"
              keyboardType="decimal-pad"
              returnKeyType="done"
              editable={!isProcessing}
            />
            {hasAmount && !hasSufficientFunds ? (
              <Text style={[styles.hint, { color: RED }]}>Insufficient balance</Text>
            ) : walletBalance ? (
              <Text style={styles.hint}>
                Available: {formatAmount(currentBalance, selectedCurrency)}
              </Text>
            ) : null}
          </LinearGradient>

          {/* Status message */}
          {message && (
            <View
              style={[
                styles.messageCard,
                { borderColor: message.isError ? AMBER : GREEN },
              ]}
            >
              <Ionicons
                name={message.isError ? "alert-circle-outline" : "checkmark-circle-outline"}
                size={16}
                color={message.isError ? AMBER : GREEN}
              />
              <Text style={styles.messageText}>{message.text}</Text>
            </View>
          )}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleTransfer}
            disabled={!isValid || isProcessing}
            style={[styles.primaryBtn, (!isValid || isProcessing) && { opacity: 0.5 }]}
          >
            {isProcessing ? (
              <ActivityIndicator color={NAVY} />
            ) : (
              <>
                <Ionicons name="swap-horizontal" size={20} color={NAVY} />
                <Text style={styles.primaryBtnText}>
                  {hasAmount && selectedUser ? `Transfer ${selectedCurrency}` : "Transfer"}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    paddingHorizontal: 18, marginTop: 8, gap: 14,
    paddingBottom: spacing.scrollBottomPadding,
  },
  backRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  backText: { fontFamily: "Roboto_400Regular", fontSize: 14, color: "#FFFFFF" },

  balancePill: {
    flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start",
    borderRadius: 18, borderWidth: 1, borderColor: SKY,
    backgroundColor: "rgba(10,30,80,0.55)",
    paddingHorizontal: 12, paddingVertical: 7,
  },
  balancePillText: { fontFamily: "Roboto_400Regular", fontSize: 13, color: "#FFFFFF" },
  balancePillAmount: { fontFamily: "Roboto_700Bold", color: "#FFFFFF" },

  section: {
    borderRadius: 14, borderWidth: 1, borderColor: "rgba(120,190,255,0.7)",
    padding: 16,
  },
  sectionTitle: {
    fontFamily: "Roboto_700Bold", fontSize: 15, color: "#FFFFFF", marginBottom: 12,
  },
  fieldLabel: {
    fontFamily: "Roboto_400Regular", fontSize: 13, color: "#FFFFFF", marginBottom: 6,
  },

  searchRow: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#FFFFFF", borderRadius: 10, height: 42,
    paddingHorizontal: 12,
  },
  searchInline: {
    flex: 1, height: "100%", color: NAVY,
    fontFamily: "Roboto_400Regular", fontSize: 14,
  },

  dropdownList: {
    backgroundColor: "#FFFFFF", borderRadius: 10, overflow: "hidden", marginTop: 6,
    elevation: 8,
  },
  userItem: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 14, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: "#E2E8F0",
  },
  userAvatar: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: "#E6F0FF", borderWidth: 1, borderColor: SKY,
    justifyContent: "center", alignItems: "center",
  },
  userAvatarText: { fontFamily: "Roboto_700Bold", fontSize: 14, color: NAVY },
  userInfo: { flex: 1 },
  userUsername: { fontFamily: "Roboto_500Medium", fontSize: 14, color: NAVY },
  userName: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#64748B", marginTop: 1 },

  noResults: {
    fontFamily: "Roboto_400Regular", fontSize: 13, color: "#D6E6FF",
    marginTop: 8, textAlign: "center",
  },

  selectedUserChip: {
    flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10,
    backgroundColor: "rgba(10,30,80,0.55)", borderWidth: 1, borderColor: SKY,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
  },

  dropdownBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#FFFFFF", borderRadius: 10, height: 42, paddingHorizontal: 12,
  },
  dropdownBtnText: { fontFamily: "Roboto_500Medium", fontSize: 14, color: NAVY },
  dropdownItem: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 14, paddingVertical: 11,
    borderBottomWidth: 1, borderBottomColor: "#E2E8F0",
  },
  dropdownItemActive: { backgroundColor: "#E6F0FF" },
  dropdownItemSymbol: {
    fontFamily: "Roboto_700Bold", fontSize: 15, color: NAVY, width: 24, textAlign: "center",
  },
  dropdownItemInfo: { flex: 1 },
  dropdownItemCode: { fontFamily: "Roboto_500Medium", fontSize: 14, color: NAVY },
  dropdownItemName: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#64748B", marginTop: 1 },

  amountInput: {
    backgroundColor: "#FFFFFF", borderRadius: 10, height: 42, paddingHorizontal: 12,
    color: NAVY, fontFamily: "Roboto_400Regular", fontSize: 15,
  },
  hint: { fontFamily: "Roboto_400Regular", fontSize: 12, color: "#D6E6FF", marginTop: 6 },

  messageCard: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    borderRadius: 12, padding: 14, borderWidth: 1,
    backgroundColor: "rgba(10,30,80,0.55)",
  },
  messageText: {
    flex: 1, fontFamily: "Roboto_400Regular", fontSize: 13, lineHeight: 18, color: "#FFFFFF",
  },

  primaryBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: GREEN, borderRadius: 10, height: 46, marginTop: 4,
  },
  primaryBtnText: { fontFamily: "Roboto_700Bold", fontSize: 15, color: NAVY },
});
