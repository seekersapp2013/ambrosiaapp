import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  TextInput,
  ActivityIndicator,
  Image,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Colors } from "@/tokens/colors";
import { fontFamily, typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { PatientFlowTabs } from "@/components/booking/BookingFlowNav";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";
import { useTabBarHeight } from "@/utils/useDeviceClass";

type EventFilter = "ALL" | "LIVE_STREAM" | "AUDIO_ONLY" | "FREE" | "PAID";

const FILTER_OPTIONS: { key: EventFilter; label: string; icon?: keyof typeof Ionicons.glyphMap }[] = [
  { key: "ALL", label: "All Events" },
  { key: "LIVE_STREAM", label: "Video Live", icon: "videocam-outline" },
  { key: "AUDIO_ONLY", label: "Audio Rooms", icon: "mic-outline" },
  { key: "FREE", label: "Free" },
  { key: "PAID", label: "Paid" },
];

const EMPTY_EVENT_IMG = require("@/assets/images/learnbg2.png");

function formatEventDate(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function formatEventTime(timeStr: string): string {
  try {
    const [h, m] = timeStr.split(":").map(Number);
    const ap = h >= 12 ? "PM" : "AM";
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ap}`;
  } catch {
    return timeStr;
  }
}

function formatPrice(amount: number, currency?: string): string {
  if (!amount || amount <= 0) return "FREE";
  const curr = currency || "USD";
  const sym =
    curr === "NGN" ? "₦" : curr === "GBP" ? "£" : curr === "EUR" ? "€" : "$";
  return `${sym}${amount.toLocaleString("en-US")}`;
}

export default function BrowseEventsScreen() {
  const router = useRouter();
  const tabBarHeight = useTabBarHeight();
  const { isApprovedProvider, isLoading: roleLoading } = useIsApprovedProvider();

  const [filter, setFilter] = useState<EventFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [joiningId, setJoiningId] = useState<string | null>(null);

  // Enforce strict role separation: providers only see Provider flow
  useEffect(() => {
    if (!roleLoading && isApprovedProvider) {
      router.replace("/(tabs)/booking" as any);
    }
  }, [roleLoading, isApprovedProvider, router]);

  const eventsResult = useQuery(
    api.events.getPublicEvents,
    !roleLoading && !isApprovedProvider ? { limit: 50, offset: 0 } : "skip"
  );
  const myBookings = useQuery(
    api.bookings.getMyBookings,
    !roleLoading && !isApprovedProvider ? {} : "skip"
  );
  const createEventBooking = useMutation(api.bookings.createEventBooking);

  const bookedEventIds = useMemo(() => {
    const set = new Set<string>();
    (myBookings ?? []).forEach((b: any) => {
      if (b.eventId && b.status !== "CANCELLED") {
        set.add(String(b.eventId));
      }
    });
    return set;
  }, [myBookings]);

  const filteredEvents = useMemo(() => {
    const raw = eventsResult?.events ?? [];
    const q = searchQuery.trim().toLowerCase();

    return raw.filter((ev: any) => {
      if (filter === "LIVE_STREAM" && ev.eventType === "AUDIO_ONLY") return false;
      if (filter === "AUDIO_ONLY" && ev.eventType !== "AUDIO_ONLY") return false;
      if (filter === "FREE" && (ev.pricePerPerson ?? 0) > 0) return false;
      if (filter === "PAID" && (ev.pricePerPerson ?? 0) <= 0) return false;

      if (q) {
        const title = (ev.title ?? "").toLowerCase();
        const desc = (ev.description ?? "").toLowerCase();
        const host = (
          ev.provider?.profile?.name ??
          ev.provider?.profile?.username ??
          ""
        ).toLowerCase();
        const tags = (ev.tags ?? []).join(" ").toLowerCase();
        return (
          title.includes(q) ||
          desc.includes(q) ||
          host.includes(q) ||
          tags.includes(q)
        );
      }
      return true;
    });
  }, [eventsResult, filter, searchQuery]);

  async function handleReserveSpot(ev: any) {
    if (joiningId) return;
    setJoiningId(ev._id);
    try {
      await createEventBooking({
        eventId: ev._id,
        paymentTxHash: "wallet_payment",
      });
      Alert.alert(
        "Spot Reserved",
        `You are registered for "${ev.title}". You can manage it anytime under My Bookings.`,
        [
          { text: "Stay Here", style: "cancel" },
          {
            text: "View My Bookings",
            onPress: () => router.push("/(tabs)/booking/history" as any),
          },
        ]
      );
    } catch (err: any) {
      let message = err?.message ?? "Could not reserve a spot for this event.";
      try {
        const parsed = JSON.parse(message);
        if (parsed?.message) message = parsed.message;
      } catch {
        // plain error string
      }
      Alert.alert("Unable to Join", message);
    } finally {
      setJoiningId(null);
    }
  }

  const isLoading = roleLoading || eventsResult === undefined;

  return (
    <AppBackground>
      <View style={styles.container}>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <PatientFlowTabs active="events" />

        <FlatList
          data={filteredEvents}
          keyExtractor={(item: any) => item._id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarHeight + spacing.space6 },
          ]}
          ListHeaderComponent={
            <View>
              {/* Screen Heading */}
              <View style={styles.headerBlock}>
                <Text style={styles.title} allowFontScaling={false}>
                  Available Events
                </Text>
                <Text style={styles.subtitle} allowFontScaling={false}>
                  Join live video workshops & interactive audio rooms by verified providers
                </Text>
              </View>

              {/* Search Input (Brand Guide Phase 5) */}
              <View style={styles.searchBar}>
                <View style={styles.searchIconCircle}>
                  <Ionicons name="search" size={14} color="#FFFFFF" />
                </View>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search events, topics, or doctors..."
                  placeholderTextColor="#6B7280"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Search available events"
                  allowFontScaling={false}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSearchQuery("")}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                  >
                    <Ionicons name="close-circle" size={18} color="#6B7280" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Filter Chips */}
              <FlatList
                data={FILTER_OPTIONS}
                keyExtractor={(item) => item.key}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
                renderItem={({ item }) => {
                  const active = filter === item.key;
                  return (
                    <TouchableOpacity
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setFilter(item.key)}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      {item.icon && (
                        <Ionicons
                          name={item.icon}
                          size={13}
                          color={active ? "#FFFFFF" : "#D1D5DB"}
                        />
                      )}
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.filterChipTextActive,
                        ]}
                        allowFontScaling={false}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />

              {isLoading && (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator size="large" color={Colors.palette.electricGreen} />
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            !isLoading ? (
              <View style={styles.emptyWrap}>
                <Image
                  source={EMPTY_EVENT_IMG}
                  style={styles.emptyImage}
                  resizeMode="contain"
                />
                <Text style={styles.emptyTitle} allowFontScaling={false}>
                  No events available
                </Text>
                <Text style={styles.emptySubtitle} allowFontScaling={false}>
                  {searchQuery || filter !== "ALL"
                    ? "Try clearing your filters or searching another health topic."
                    : "Live workshops and audio rooms hosted by providers will appear here."}
                </Text>
                {(searchQuery !== "" || filter !== "ALL") && (
                  <TouchableOpacity
                    style={styles.resetBtn}
                    onPress={() => {
                      setSearchQuery("");
                      setFilter("ALL");
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.resetBtnText} allowFontScaling={false}>
                      SHOW ALL EVENTS
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : null
          }
          renderItem={({ item: ev }: { item: any }) => {
            const isAudio = ev.eventType === "AUDIO_ONLY";
            const maxP = Math.max(1, ev.maxParticipants ?? 1);
            const curP = ev.currentParticipants ?? 0;
            const spotsLeft = Math.max(0, ev.availableSpots ?? maxP - curP);
            const pct = Math.min(100, Math.round((curP / maxP) * 100));
            const isFull = spotsLeft <= 0 || ev.status === "FULL";
            const isFree = (ev.pricePerPerson ?? 0) <= 0;
            const isBooked = bookedEventIds.has(String(ev._id));
            const isJoining = joiningId === ev._id;
            const hostName =
              ev.provider?.profile?.name ??
              ev.provider?.profile?.username ??
              "Verified Provider";
            const hostTitle =
              ev.provider?.subscription?.jobTitle ?? "Healthcare Specialist";

            return (
              <View style={styles.card}>
                {/* Signature Card Header Gradient */}
                <LinearGradient
                  colors={
                    isAudio
                      ? [Colors.palette.navyElevated, Colors.palette.royalBlue]
                      : [Colors.palette.deepRed, Colors.palette.royalBlue]
                  }
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.cardHeader}
                >
                  <View style={styles.badgeRow}>
                    <View style={styles.leftBadges}>
                      <View
                        style={[
                          styles.typeBadge,
                          isAudio ? styles.typeBadgeAudio : styles.typeBadgeLive,
                        ]}
                      >
                        <Ionicons
                          name={isAudio ? "mic" : "videocam"}
                          size={11}
                          color={isAudio ? "#0B2253" : Colors.palette.navyBase}
                        />
                        <Text
                          style={[
                            styles.typeBadgeText,
                            { color: isAudio ? "#0B2253" : Colors.palette.navyBase },
                          ]}
                          allowFontScaling={false}
                        >
                          {isAudio ? "AUDIO ROOM" : "LIVE VIDEO"}
                        </Text>
                      </View>
                      {ev.isCircleExclusive && (
                        <View style={styles.circleBadge}>
                          <Text style={styles.circleBadgeText} allowFontScaling={false}>
                            CIRCLE
                          </Text>
                        </View>
                      )}
                    </View>

                    <View
                      style={[
                        styles.priceBadge,
                        isFree ? styles.priceBadgeFree : styles.priceBadgePaid,
                      ]}
                    >
                      <Text style={styles.priceBadgeText} allowFontScaling={false}>
                        {formatPrice(ev.pricePerPerson, ev.priceCurrency)}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={styles.eventTitle}
                    numberOfLines={2}
                    allowFontScaling={false}
                  >
                    {ev.title}
                  </Text>
                </LinearGradient>

                {/* Card Body */}
                <View style={styles.cardBody}>
                  <View style={styles.hostRow}>
                    <Ionicons name="medkit-outline" size={14} color="#559EFD" />
                    <Text
                      style={styles.hostText}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      Hosted by {hostName} · {hostTitle}
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Ionicons name="calendar-outline" size={14} color="#D1D5DB" />
                      <Text style={styles.metaText} allowFontScaling={false}>
                        {formatEventDate(ev.sessionDate)}
                      </Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="time-outline" size={14} color="#D1D5DB" />
                      <Text style={styles.metaText} allowFontScaling={false}>
                        {formatEventTime(ev.sessionTime)} · {ev.duration} min
                      </Text>
                    </View>
                  </View>

                  {/* Capacity Progress Bar */}
                  <View style={styles.spotsBlock}>
                    <View style={styles.spotsLabelRow}>
                      <Text style={styles.spotsMuted} allowFontScaling={false}>
                        {curP}/{maxP} registered
                      </Text>
                      <Text
                        style={[
                          styles.spotsStatus,
                          {
                            color: isFull
                              ? Colors.statusDanger
                              : pct >= 75
                              ? Colors.statusWarning
                              : Colors.palette.electricGreen,
                          },
                        ]}
                        allowFontScaling={false}
                      >
                        {isFull ? "Event Full" : `${spotsLeft} spots left`}
                      </Text>
                    </View>
                    <View style={styles.spotsTrack}>
                      <View
                        style={[
                          styles.spotsFill,
                          {
                            width: `${pct}%`,
                            backgroundColor: isFull
                              ? Colors.statusDanger
                              : pct >= 75
                              ? Colors.statusWarning
                              : Colors.palette.electricGreen,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Actions Row (Soft-Rect 12px buttons per Brand Guide Phase 4) */}
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.detailsBtn}
                      onPress={() =>
                        router.push(
                          `/(tabs)/booking/event-detail?eventId=${ev._id}` as any
                        )
                      }
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel={`View details for ${ev.title}`}
                    >
                      <Text style={styles.detailsBtnText} allowFontScaling={false}>
                        Details
                      </Text>
                    </TouchableOpacity>

                    {isBooked ? (
                      <TouchableOpacity
                        style={styles.bookedBtn}
                        onPress={() => router.push("/(tabs)/booking/history" as any)}
                        activeOpacity={0.85}
                        accessibilityRole="button"
                        accessibilityLabel="Already registered, view in My Bookings"
                      >
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={Colors.palette.navyBase}
                        />
                        <Text style={styles.bookedBtnText} allowFontScaling={false}>
                          REGISTERED
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[
                          styles.reserveBtnWrap,
                          (isFull || isJoining) && styles.btnDisabled,
                        ]}
                        disabled={isFull || isJoining}
                        onPress={() => handleReserveSpot(ev)}
                        activeOpacity={0.88}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isFull ? "Event is full" : `Reserve spot for ${ev.title}`
                        }
                      >
                        <LinearGradient
                          colors={[
                            Colors.palette.gradientPrimary[0],
                            Colors.palette.gradientPrimary[1],
                          ]}
                          start={{ x: 0.5, y: 0 }}
                          end={{ x: 0.5, y: 1 }}
                          style={styles.reserveBtnGrad}
                        >
                          {isJoining ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text
                              style={styles.reserveBtnText}
                              allowFontScaling={false}
                            >
                              {isFull ? "FULL" : "RESERVE SPOT"}
                            </Text>
                          )}
                        </LinearGradient>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            );
          }}
        />
      </View>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
  },
  listContent: {
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space1,
  },
  headerBlock: {
    marginBottom: spacing.space3,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    color: "#D1D5DB",
    lineHeight: 19,
    marginTop: 2,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E0E6ED",
    borderRadius: radius.radiusFull,
    height: 44,
    paddingHorizontal: spacing.space3,
    marginBottom: spacing.space3,
    gap: spacing.space2,
  },
  searchIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.palette.royalBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: Colors.palette.navyBase,
    paddingVertical: 0,
  },
  filterRow: {
    gap: spacing.space2,
    paddingBottom: spacing.space4,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: radius.radiusFull,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  filterChipActive: {
    backgroundColor: "rgba(214,10,29,0.24)",
    borderColor: Colors.palette.gradientPrimary[0],
  },
  filterChipText: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
    color: "#D1D5DB",
  },
  filterChipTextActive: {
    fontFamily: fontFamily.bold,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  loadingWrap: {
    paddingVertical: spacing.space10,
    alignItems: "center",
  },
  card: {
    backgroundColor: "#011B45",
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    overflow: "hidden",
    marginBottom: spacing.space4,
  },
  cardHeader: {
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
    gap: spacing.space2,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.space2,
  },
  leftBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.radiusXS,
  },
  typeBadgeLive: {
    backgroundColor: Colors.palette.electricGreen,
  },
  typeBadgeAudio: {
    backgroundColor: "#559EFD",
  },
  typeBadgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  circleBadge: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.radiusXS,
  },
  circleBadgeText: {
    fontFamily: fontFamily.medium,
    fontSize: 11,
    color: "#FFFFFF",
  },
  priceBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.radiusXS,
  },
  priceBadgeFree: {
    backgroundColor: Colors.palette.forestGreen,
  },
  priceBadgePaid: {
    backgroundColor: "rgba(0, 18, 51, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  priceBadgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  eventTitle: {
    ...typeScale.headingMD,
    fontFamily: fontFamily.bold,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  cardBody: {
    padding: spacing.space4,
    gap: spacing.space3,
  },
  hostRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  hostText: {
    flex: 1,
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: "#559EFD",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.space4,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    color: "#D1D5DB",
  },
  spotsBlock: {
    gap: 6,
  },
  spotsLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  spotsMuted: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    color: "#9CA3AF",
  },
  spotsStatus: {
    fontFamily: fontFamily.bold,
    fontSize: 11.5,
    fontWeight: "700",
  },
  spotsTrack: {
    height: 6,
    borderRadius: radius.radiusFull,
    backgroundColor: "rgba(255,255,255,0.12)",
    overflow: "hidden",
  },
  spotsFill: {
    height: "100%",
    borderRadius: radius.radiusFull,
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.space3,
    marginTop: 2,
  },
  detailsBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.radiusMD,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailsBtnText: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: "#FFFFFF",
  },
  reserveBtnWrap: {
    flex: 1.4,
    minHeight: 44,
    borderRadius: radius.radiusMD,
    overflow: "hidden",
  },
  reserveBtnGrad: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.space3,
  },
  reserveBtnText: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.4,
    color: "#FFFFFF",
  },
  bookedBtn: {
    flex: 1.4,
    minHeight: 44,
    borderRadius: radius.radiusMD,
    backgroundColor: Colors.palette.electricGreen,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  bookedBtnText: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    color: Colors.palette.navyBase,
    letterSpacing: 0.3,
  },
  btnDisabled: {
    opacity: 0.4,
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.space6,
    paddingHorizontal: spacing.space4,
  },
  emptyImage: {
    width: "100%",
    maxWidth: 260,
    height: 240,
  },
  emptyTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: spacing.space3,
    textAlign: "center",
  },
  emptySubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: 20,
    marginTop: spacing.space2,
    maxWidth: 280,
  },
  resetBtn: {
    marginTop: spacing.space4,
    minHeight: 44,
    paddingHorizontal: spacing.space5,
    borderRadius: radius.radiusMD,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(85,158,253,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  resetBtnText: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.4,
  },
});
