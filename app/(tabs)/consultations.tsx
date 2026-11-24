/**
 * Consultations Screen
 *
 * Dedicated inbox for all 1-on-1 P2P consultations (Ask conversations)
 * between users and healthcare providers, accessible from the Message icon
 * in the global TopNav header.
 */

import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Image,
  ImageBackground,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { ConsultationPaymentSheet } from "@/components/ConsultationPaymentSheet";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";

function formatRelativeTime(ts?: number): string {
  if (!ts) return "";
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getSourceLabel(contentType?: string): string {
  switch (contentType) {
    case "provider":
      return "Provider Profile";
    case "article":
      return "Article";
    case "reel":
      return "Pulse";
    case "course":
      return "Course";
    default:
      return "Consultation";
  }
}

export default function ConsultationsScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();

  const [searchQuery, setSearchQuery] = useState("");
  const [paymentSheetData, setPaymentSheetData] = useState<{
    circleId: string;
    fee: number;
    currency: string;
    expertName: string;
    specialization?: string | null;
  } | null>(null);

  const consultations = useQuery(api.consultations.getMyConsultations, { limit: 60 });
  const mySubscription = useQuery(api.bookingSubscribers.getMySubscription);
  const isProvider = Boolean(mySubscription?.isActive);

  const filteredConsultations = useMemo(() => {
    const list = (consultations as any[]) ?? [];
    const term = searchQuery.trim().toLowerCase();
    if (!term) return list;
    return list.filter((item) => {
      const name = (item.otherUser?.name ?? "").toLowerCase();
      const username = (item.otherUser?.username ?? "").toLowerCase();
      const spec = (item.otherUser?.specialization ?? item.otherUser?.jobTitle ?? "").toLowerCase();
      const msg = (item.lastMessage?.content ?? "").toLowerCase();
      return name.includes(term) || username.includes(term) || spec.includes(term) || msg.includes(term);
    });
  }, [consultations, searchQuery]);

  const handleOpenConsultation = (item: any) => {
    const isPendingPayment = !item.isActive && !item.consultationPaid;

    if (isPendingPayment) {
      if (item.isExpertView) {
        Alert.alert(
          "Awaiting Payment",
          `${item.otherUser?.name ?? "This user"} has not completed the one-time chat unlock fee yet.`
        );
        return;
      }

      setPaymentSheetData({
        circleId: item._id,
        fee: item.consultationFee ?? 0,
        currency: item.consultationCurrency ?? "USD",
        expertName: item.otherUser?.name ?? "Provider",
        specialization: item.otherUser?.specialization ?? item.otherUser?.jobTitle ?? null,
      });
      return;
    }

    router.push({
      pathname: "/(tabs)/circle-chat",
      params: { circleId: item._id },
    } as any);
  };

  const listPaddingBottom = tabBarHeight + insets.bottom + 36;
  const isLoading = consultations === undefined;

  return (
    <AppBackground>
      <ImageBackground
        source={require("@/assets/images/bg.png")}
        style={styles.patternBg}
        resizeMode="cover"
      >
        <View style={styles.overlay} pointerEvents="none" />

        <View style={styles.container}>
          {/* ── Top Header ── */}
          <TopNav
            variant="feed"
            feedLabel="CONSULTATIONS"
            showBackButton
            onBack={() => history.goBack(router, "/(tabs)/for-you")}
          />

          {/* ── Sub-header: Title + Provider Ask Settings shortcut ── */}
          <View style={styles.subHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.subTitle} allowFontScaling={false}>
                Direct Consultations
              </Text>
              <Text style={styles.subCaption} allowFontScaling={false}>
                Your private Ask conversations with providers
              </Text>
            </View>

            {isProvider && (
              <TouchableOpacity
                style={styles.settingsPill}
                onPress={() =>
                  router.push({
                    pathname: "/(tabs)/booking/settings",
                    params: { tab: "ask" },
                  } as any)
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Ask and Chat Settings"
              >
                <Ionicons name="settings-outline" size={14} color="#FFFFFF" />
                <Text style={styles.settingsPillText} allowFontScaling={false}>
                  Ask Settings
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Search Bar ── */}
          <View style={styles.searchWrap}>
            <View style={styles.searchIconCircle}>
              <Ionicons name="search" size={14} color="#FFFFFF" />
            </View>
            <TextInput
              style={styles.searchInput}
              placeholder="Search consultations..."
              placeholderTextColor="#6B7280"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color="#6B7280" />
              </TouchableOpacity>
            )}
          </View>

          {/* ── Consultations List ── */}
          {isLoading ? (
            <View style={styles.centerWrap}>
              <ActivityIndicator size="large" color="#00E600" />
              <Text style={styles.loadingText}>Loading consultations...</Text>
            </View>
          ) : (
            <FlatList
              data={filteredConsultations}
              keyExtractor={(item: any) => item._id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[styles.listContent, { paddingBottom: listPaddingBottom }]}
              renderItem={({ item }: { item: any }) => {
                const isPending = !item.isActive && !item.consultationPaid;
                const other = item.otherUser ?? {};
                const roleSub = other.specialization || other.jobTitle || (other.username ? `@${other.username}` : "");
                const previewText = item.lastMessage
                  ? item.lastMessage.messageType === "image"
                    ? "📷 Image"
                    : item.lastMessage.content
                  : isPending
                  ? item.isExpertView
                    ? "Awaiting patient's one-time unlock payment"
                    : `Tap to unlock chat (${item.consultationCurrency ?? "USD"} ${(item.consultationFee ?? 0).toFixed(2)})`
                  : "Tap to start chatting";

                return (
                  <TouchableOpacity
                    style={[styles.rowCard, isPending && styles.rowCardPending]}
                    onPress={() => handleOpenConsultation(item)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={`Consultation with ${other.name ?? "User"}`}
                  >
                    {/* Avatar */}
                    <View style={styles.avatarWrap}>
                      {other.avatar ? (
                        <Image source={{ uri: other.avatar }} style={styles.avatarImg} resizeMode="cover" />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <Ionicons name="person" size={22} color="#559EFD" />
                        </View>
                      )}
                      {isPending && (
                        <View style={styles.lockDot}>
                          <Ionicons name="lock-closed" size={10} color="#FFFFFF" />
                        </View>
                      )}
                    </View>

                    {/* Content */}
                    <View style={styles.rowBody}>
                      <View style={styles.rowTopLine}>
                        <Text style={styles.rowName} numberOfLines={1}>
                          {other.name ?? "Unknown"}
                        </Text>
                        <Text style={styles.rowTime}>
                          {formatRelativeTime(item.lastMessage?.createdAt ?? item.createdAt)}
                        </Text>
                      </View>

                      <View style={styles.rowMetaLine}>
                        {roleSub ? (
                          <Text style={styles.rowRole} numberOfLines={1}>
                            {roleSub}
                          </Text>
                        ) : null}
                        <View style={styles.sourceBadge}>
                          <Text style={styles.sourceBadgeText} allowFontScaling={false}>
                            {getSourceLabel(item.consultationContentType)}
                          </Text>
                        </View>
                        {isPending && (
                          <View style={styles.pendingBadge}>
                            <Text style={styles.pendingBadgeText} allowFontScaling={false}>
                              {item.isExpertView ? "Unpaid" : "Unlock"}
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text style={styles.rowPreview} numberOfLines={1}>
                        {previewText}
                      </Text>
                    </View>

                    <Ionicons name="chevron-forward" size={18} color="#93C5FD" />
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <View style={styles.emptyIconCircle}>
                    <Ionicons name="chatbubble-ellipses-outline" size={38} color="#559EFD" />
                  </View>
                  <Text style={styles.emptyTitle}>No consultations yet</Text>
                  <Text style={styles.emptySubtitle}>
                    {searchQuery.trim()
                      ? `No consultations matched "${searchQuery.trim()}".`
                      : "Use the Ask button on a provider's profile, article, or pulse to start a private consultation."}
                  </Text>
                </View>
              }
            />
          )}
        </View>

        {/* Payment Unlock Sheet for Pending Consultations */}
        {paymentSheetData && (
          <ConsultationPaymentSheet
            visible={!!paymentSheetData}
            circleId={paymentSheetData.circleId}
            expertName={paymentSheetData.expertName}
            specialization={paymentSheetData.specialization}
            fee={paymentSheetData.fee}
            currency={paymentSheetData.currency}
            onClose={() => setPaymentSheetData(null)}
            onSuccess={(circleId) => {
              setPaymentSheetData(null);
              router.push({
                pathname: "/(tabs)/circle-chat",
                params: { circleId },
              } as any);
            }}
          />
        )}
      </ImageBackground>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  patternBg: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(1, 27, 69, 0.72)",
  },
  container: {
    flex: 1,
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 10,
  },
  subTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  subCaption: {
    fontSize: 12,
    color: "#D1D5DB",
    marginTop: 2,
  },
  settingsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#0B3B8F",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.65)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  settingsPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E0E6ED",
    borderRadius: 22,
    height: 40,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 10,
    gap: 8,
  },
  searchIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#0B3B8F",
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: "#001233",
    paddingVertical: 0,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 10,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#051336",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    borderRadius: 16,
    padding: 12,
    gap: 12,
  },
  rowCardPending: {
    borderColor: "rgba(245, 158, 11, 0.65)",
  },
  avatarWrap: {
    width: 48,
    height: 48,
    position: "relative",
  },
  avatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: "#559EFD",
  },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#0E2963",
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  lockDot: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#F59E0B",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#051336",
  },
  rowBody: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  rowTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rowName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
    flex: 1,
  },
  rowTime: {
    fontSize: 11,
    color: "#9CA3AF",
  },
  rowMetaLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  rowRole: {
    fontSize: 11.5,
    color: "#93C5FD",
    maxWidth: 130,
  },
  sourceBadge: {
    backgroundColor: "rgba(85, 158, 253, 0.18)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sourceBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#93C5FD",
  },
  pendingBadge: {
    backgroundColor: "rgba(245, 158, 11, 0.2)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pendingBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FBBF24",
  },
  rowPreview: {
    fontSize: 12.5,
    color: "#D1D5DB",
  },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: "#D1D5DB",
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(85, 158, 253, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
  },
});
