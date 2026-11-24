import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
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
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ProviderFlowTabs } from "@/components/booking/BookingFlowNav";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";
import { useTabBarHeight } from "@/utils/useDeviceClass";

type FilterKey = "ALL" | "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
];

const EMPTY_PROVIDER_IMG = require("@/assets/images/learnbg1.png");

function formatDate(d: string): string {
  try {
    return new Date(`${d}T00:00:00`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return d;
  }
}

function formatTime(t: string): string {
  try {
    const [h, m] = t.split(":").map(Number);
    const ap = h >= 12 ? "PM" : "AM";
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ap}`;
  } catch {
    return t;
  }
}

function formatMoney(amount: number, currency?: string): string {
  const curr = currency || "USD";
  const sym =
    curr === "NGN" ? "₦" : curr === "GBP" ? "£" : curr === "EUR" ? "€" : "$";
  return `${sym}${Math.round(amount).toLocaleString("en-US")}`;
}

function statusColors(status: string): { text: string; bg: string } {
  switch (status) {
    case "CONFIRMED":
      return { text: Colors.palette.electricGreen, bg: "rgba(0, 230, 0, 0.14)" };
    case "PENDING":
      return { text: Colors.statusWarning, bg: "rgba(245, 158, 11, 0.16)" };
    case "COMPLETED":
      return { text: "#559EFD", bg: "rgba(85, 158, 253, 0.16)" };
    case "CANCELLED":
    case "REJECTED":
      return { text: Colors.statusDanger, bg: "rgba(239, 68, 68, 0.16)" };
    default:
      return { text: "#D1D5DB", bg: "rgba(255, 255, 255, 0.10)" };
  }
}

export function ProviderDashboardContent() {
  const router = useRouter();
  const tabBarHeight = useTabBarHeight();
  const { subscriber } = useIsApprovedProvider();

  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [confirmTarget, setConfirmTarget] = useState<any>(null);
  const [declineTarget, setDeclineTarget] = useState<any>(null);
  const [processing, setProcessing] = useState(false);
  const [actionError, setActionError] = useState("");

  const providerBookings = useQuery(api.bookings.getProviderBookings, {});
  const providerEvents = useQuery(api.events.getProviderEvents, {});
  const tierDashboard = useQuery(api.tierDashboard.getMyTierDashboard);
  const myProfile = useQuery(api.profiles.getMyProfile, {});

  const updateStatus = useMutation(api.bookings.updateBookingStatus);
  const refundPayment = useMutation(api.bookingPayment.refundBookingPayment);

  const isLoading = providerBookings === undefined;

  const stats = useMemo(() => {
    const list = providerBookings ?? [];
    const pending = list.filter((b: any) => b.status === "PENDING").length;
    const confirmed = list.filter((b: any) => b.status === "CONFIRMED").length;
    const completed = list.filter((b: any) => b.status === "COMPLETED").length;
    const revenue = list
      .filter((b: any) => b.status === "CONFIRMED" || b.status === "COMPLETED")
      .reduce((sum: number, b: any) => sum + (b.totalAmount ?? 0), 0);
    const currency =
      subscriber?.sessionCurrency || list[0]?.currency || "USD";
    return { pending, confirmed, completed, revenue, currency };
  }, [providerBookings, subscriber]);

  const filteredBookings = useMemo(() => {
    const list = providerBookings ?? [];
    if (filter === "ALL") return list;
    return list.filter((b: any) => b.status === filter);
  }, [providerBookings, filter]);

  const activeEvents = useMemo(
    () => (providerEvents ?? []).filter((e: any) => e.status === "ACTIVE"),
    [providerEvents]
  );

  async function handleConfirm() {
    if (!confirmTarget) return;
    setProcessing(true);
    setActionError("");
    try {
      await updateStatus({ bookingId: confirmTarget._id, status: "CONFIRMED" });
      setConfirmTarget(null);
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to confirm booking.");
    } finally {
      setProcessing(false);
    }
  }

  async function handleDecline() {
    if (!declineTarget) return;
    setProcessing(true);
    setActionError("");
    try {
      if (declineTarget.paymentTxHash?.startsWith("bkp_")) {
        await refundPayment({ bookingId: declineTarget._id });
      }
      await updateStatus({ bookingId: declineTarget._id, status: "CANCELLED" });
      setDeclineTarget(null);
    } catch (err: any) {
      setActionError(err?.message ?? "Failed to decline booking.");
    } finally {
      setProcessing(false);
    }
  }

  const providerDisplayName =
    myProfile?.name ?? myProfile?.username ?? "Provider";
  const tierLabel = tierDashboard?.currentTier
    ? `${tierDashboard.currentTier.charAt(0).toUpperCase()}${tierDashboard.currentTier.slice(1)} Tier`
    : "Verified Provider";
  const prsScore =
    typeof tierDashboard?.prsScore === "number"
      ? `${Math.round(tierDashboard.prsScore)} PRS`
      : null;

  return (
    <AppBackground>
      <View style={styles.container}>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <ProviderFlowTabs active="dashboard" />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarHeight + spacing.space6 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Provider Header + Tier Badge */}
          <View style={styles.headerRow}>
            <View style={styles.headerTextCol}>
              <Text style={styles.title} allowFontScaling={false}>
                Provider Studio
              </Text>
              <Text
                style={styles.subtitle}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {providerDisplayName}
                {subscriber?.jobTitle ? ` · ${subscriber.jobTitle}` : ""}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.tierPill}
              onPress={() => router.push("/(tabs)/booking/tier-dashboard" as any)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Open Provider Tier Dashboard"
            >
              <Ionicons name="star" size={12} color={Colors.statusWarning} />
              <Text style={styles.tierPillText} allowFontScaling={false}>
                {tierLabel}
                {prsScore ? ` · ${prsScore}` : ""}
              </Text>
            </TouchableOpacity>
          </View>

          {/* 4-Metric KPI Strip */}
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text
                style={[styles.kpiValue, { color: Colors.statusWarning }]}
                allowFontScaling={false}
              >
                {stats.pending}
              </Text>
              <Text style={styles.kpiLabel} allowFontScaling={false}>
                Pending
              </Text>
            </View>
            <View style={styles.kpiCard}>
              <Text
                style={[styles.kpiValue, { color: Colors.palette.electricGreen }]}
                allowFontScaling={false}
              >
                {stats.confirmed}
              </Text>
              <Text style={styles.kpiLabel} allowFontScaling={false}>
                Confirmed
              </Text>
            </View>
            <View style={styles.kpiCard}>
              <Text
                style={[styles.kpiValue, { color: "#559EFD" }]}
                allowFontScaling={false}
              >
                {stats.completed}
              </Text>
              <Text style={styles.kpiLabel} allowFontScaling={false}>
                Done
              </Text>
            </View>
            <View style={styles.kpiCard}>
              <Text
                style={styles.kpiValue}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {formatMoney(stats.revenue, stats.currency)}
              </Text>
              <Text style={styles.kpiLabel} allowFontScaling={false}>
                Revenue
              </Text>
            </View>
          </View>

          {/* Quick Actions (Soft-Rect 12px buttons) */}
          <View style={styles.quickGrid}>
            <TouchableOpacity
              style={styles.quickPrimaryWrap}
              onPress={() =>
                router.push("/(tabs)/booking/events?action=create" as any)
              }
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Create a new event"
            >
              <LinearGradient
                colors={[Colors.palette.gradientPrimary[0], Colors.palette.gradientPrimary[1]]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.quickPrimaryGrad}
              >
                <Ionicons name="videocam-outline" size={20} color="#FFFFFF" />
                <View style={styles.quickTextCol}>
                  <Text style={styles.quickPrimaryTitle} allowFontScaling={false}>
                    + Create Event
                  </Text>
                  <Text style={styles.quickPrimarySub} allowFontScaling={false}>
                    Video or Audio Room
                  </Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickSkyBtn}
              onPress={() => router.push("/(tabs)/booking/referrals" as any)}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Manage and create referrals"
            >
              <Ionicons name="git-branch-outline" size={20} color="#0B2253" />
              <View style={styles.quickTextCol}>
                <Text style={styles.quickSkyTitle} allowFontScaling={false}>
                  + New Referral
                </Text>
                <Text style={styles.quickSkySub} allowFontScaling={false}>
                  10% commission
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Secondary Utility Row */}
          <View style={styles.utilityRow}>
            <TouchableOpacity
              style={styles.utilityChip}
              onPress={() => router.push("/(tabs)/booking/my-sessions" as any)}
              activeOpacity={0.85}
            >
              <Ionicons name="calendar-outline" size={15} color="#559EFD" />
              <Text style={styles.utilityChipText} allowFontScaling={false}>
                All Sessions
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.utilityChip}
              onPress={() => router.push("/(tabs)/booking/recordings" as any)}
              activeOpacity={0.85}
            >
              <Ionicons name="recording-outline" size={15} color="#559EFD" />
              <Text style={styles.utilityChipText} allowFontScaling={false}>
                Recordings
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.utilityChip}
              onPress={() => router.push("/(tabs)/booking/settings" as any)}
              activeOpacity={0.85}
            >
              <Ionicons name="settings-outline" size={15} color="#559EFD" />
              <Text style={styles.utilityChipText} allowFontScaling={false}>
                Settings
              </Text>
            </TouchableOpacity>
          </View>

          {/* Pending Requests Banner */}
          {stats.pending > 0 && (
            <TouchableOpacity
              style={styles.pendingBanner}
              onPress={() => setFilter("PENDING")}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Filter pending booking requests"
            >
              <View style={styles.pendingIconWrap}>
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={Colors.statusWarning}
                />
              </View>
              <View style={styles.pendingBody}>
                <Text style={styles.pendingTitle} allowFontScaling={false}>
                  {stats.pending} booking request{stats.pending > 1 ? "s" : ""}{" "}
                  awaiting approval
                </Text>
                <Text style={styles.pendingSub} allowFontScaling={false}>
                  Tap to review, confirm, or decline & refund
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={Colors.statusWarning}
              />
            </TouchableOpacity>
          )}

          {/* Client Sessions Section */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading} allowFontScaling={false}>
              Client Sessions
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/booking/my-sessions" as any)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.sectionLink} allowFontScaling={false}>
                Full View →
              </Text>
            </TouchableOpacity>
          </View>

          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <TouchableOpacity
                  key={f.key}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setFilter(f.key)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                    ]}
                    allowFontScaling={false}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={Colors.palette.electricGreen} />
            </View>
          ) : filteredBookings.length === 0 ? (
            <View style={styles.emptyCard}>
              <Image
                source={EMPTY_PROVIDER_IMG}
                style={styles.emptyImage}
                resizeMode="contain"
              />
              <Text style={styles.emptyTitle} allowFontScaling={false}>
                {filter === "ALL"
                  ? "No client sessions yet"
                  : `No ${filter.toLowerCase()} sessions`}
              </Text>
              <Text style={styles.emptySubtitle} allowFontScaling={false}>
                Incoming booking requests and confirmed consultations will appear
                here.
              </Text>
            </View>
          ) : (
            <View style={styles.sessionList}>
              {filteredBookings.slice(0, 10).map((b: any) => {
                const clientName =
                  b.client?.profile?.name ??
                  b.client?.profile?.username ??
                  "Patient";
                const badge = statusColors(b.status);
                const isPending = b.status === "PENDING";
                const isConfirmed = b.status === "CONFIRMED";

                return (
                  <TouchableOpacity
                    key={b._id}
                    style={styles.sessionCard}
                    onPress={() =>
                      router.push(
                        `/(tabs)/booking/booking-detail?bookingId=${b._id}` as any
                      )
                    }
                    activeOpacity={0.88}
                    accessibilityRole="button"
                    accessibilityLabel={`Booking with ${clientName}`}
                  >
                    <View style={styles.sessionHead}>
                      <View style={styles.avatarCircle}>
                        <Text
                          style={styles.avatarInitial}
                          allowFontScaling={false}
                        >
                          {clientName.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.sessionInfo}>
                        <Text
                          style={styles.clientName}
                          numberOfLines={1}
                          allowFontScaling={false}
                        >
                          {clientName}
                        </Text>
                        <Text
                          style={styles.sessionMetaSub}
                          allowFontScaling={false}
                        >
                          {b.sessionType === "ONE_TO_MANY"
                            ? "Group Event"
                            : b.consultationMode === "IN_PERSON"
                            ? "In-Person 1-on-1"
                            : "Online Video 1-on-1"}{" "}
                          · {b.duration} min
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: badge.bg },
                        ]}
                      >
                        <Text
                          style={[styles.statusBadgeText, { color: badge.text }]}
                          allowFontScaling={false}
                        >
                          {b.status}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metaRow}>
                      <View style={styles.metaItem}>
                        <Ionicons
                          name="calendar-outline"
                          size={13}
                          color="#D1D5DB"
                        />
                        <Text style={styles.metaText} allowFontScaling={false}>
                          {formatDate(b.sessionDate)}
                        </Text>
                      </View>
                      <View style={styles.metaItem}>
                        <Ionicons
                          name="time-outline"
                          size={13}
                          color="#D1D5DB"
                        />
                        <Text style={styles.metaText} allowFontScaling={false}>
                          {formatTime(b.sessionTime)}
                        </Text>
                      </View>
                      <View style={styles.metaItem}>
                        <Ionicons
                          name="wallet-outline"
                          size={13}
                          color={Colors.palette.electricGreen}
                        />
                        <Text
                          style={[
                            styles.metaText,
                            { color: "#FFFFFF", fontFamily: fontFamily.bold },
                          ]}
                          allowFontScaling={false}
                        >
                          {formatMoney(b.totalAmount ?? 0, b.currency)}
                        </Text>
                      </View>
                    </View>

                    {isPending && (
                      <View style={styles.cardActions}>
                        <TouchableOpacity
                          style={styles.declineBtn}
                          onPress={() => {
                            setActionError("");
                            setDeclineTarget(b);
                          }}
                          activeOpacity={0.85}
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={15}
                            color="#FFFFFF"
                          />
                          <Text
                            style={styles.declineBtnText}
                            allowFontScaling={false}
                          >
                            Decline & Refund
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.confirmBtn}
                          onPress={() => {
                            setActionError("");
                            setConfirmTarget(b);
                          }}
                          activeOpacity={0.85}
                        >
                          <Ionicons
                            name="checkmark-circle-outline"
                            size={15}
                            color={Colors.palette.navyBase}
                          />
                          <Text
                            style={styles.confirmBtnText}
                            allowFontScaling={false}
                          >
                            Confirm
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {isConfirmed && (
                      <View style={styles.confirmedFooter}>
                        <Ionicons
                          name="videocam-outline"
                          size={14}
                          color="#559EFD"
                        />
                        <Text
                          style={styles.confirmedHint}
                          allowFontScaling={false}
                        >
                          Tap to open session room, details, or refer patient
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Hosted Events Preview */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading} allowFontScaling={false}>
              Active Hosted Events ({activeEvents.length})
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/booking/events" as any)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.sectionLink} allowFontScaling={false}>
                Manage All →
              </Text>
            </TouchableOpacity>
          </View>

          {activeEvents.length === 0 ? (
            <TouchableOpacity
              style={styles.createEventPrompt}
              onPress={() =>
                router.push("/(tabs)/booking/events?action=create" as any)
              }
              activeOpacity={0.88}
            >
              <View style={styles.promptIconWrap}>
                <Ionicons
                  name="radio-outline"
                  size={20}
                  color={Colors.palette.electricGreen}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.promptTitle} allowFontScaling={false}>
                  Host a Live Video or Audio Event
                </Text>
                <Text style={styles.promptSub} allowFontScaling={false}>
                  Reach multiple patients in a paid or free group session.
                </Text>
              </View>
              <Ionicons name="add-circle" size={24} color="#559EFD" />
            </TouchableOpacity>
          ) : (
            activeEvents.slice(0, 3).map((ev: any) => (
              <TouchableOpacity
                key={ev._id}
                style={styles.miniEventCard}
                onPress={() => router.push("/(tabs)/booking/events" as any)}
                activeOpacity={0.85}
              >
                <View style={styles.miniEventIcon}>
                  <Ionicons
                    name={
                      ev.eventType === "AUDIO_ONLY"
                        ? "mic-outline"
                        : "videocam-outline"
                    }
                    size={18}
                    color={
                      ev.eventType === "AUDIO_ONLY"
                        ? "#559EFD"
                        : Colors.palette.electricGreen
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={styles.miniEventTitle}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {ev.title}
                  </Text>
                  <Text style={styles.miniEventMeta} allowFontScaling={false}>
                    {formatDate(ev.sessionDate)} · {formatTime(ev.sessionTime)} ·{" "}
                    {ev.currentParticipants}/{ev.maxParticipants} spots
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>

        {/* Confirm Booking BottomSheet */}
        <BottomSheet
          visible={!!confirmTarget}
          onClose={() => !processing && setConfirmTarget(null)}
          title="Confirm Booking"
          variant="dialog"
          dismissable={!processing}
        >
          {confirmTarget && (
            <View style={styles.dialogBody}>
              <Text style={styles.dialogMsg} allowFontScaling={false}>
                Confirm consultation with{" "}
                <Text style={styles.dialogStrong}>
                  {confirmTarget.client?.profile?.name ?? "this patient"}
                </Text>{" "}
                on {formatDate(confirmTarget.sessionDate)} at{" "}
                {formatTime(confirmTarget.sessionTime)}?
              </Text>
              {actionError !== "" && (
                <Text style={styles.dialogError} allowFontScaling={false}>
                  {actionError}
                </Text>
              )}
              <View style={styles.dialogBtnRow}>
                <TouchableOpacity
                  style={styles.dialogCancelBtn}
                  onPress={() => setConfirmTarget(null)}
                  disabled={processing}
                >
                  <Text style={styles.dialogCancelText} allowFontScaling={false}>
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dialogConfirmBtn}
                  onPress={handleConfirm}
                  disabled={processing}
                >
                  {processing ? (
                    <ActivityIndicator size="small" color={Colors.palette.navyBase} />
                  ) : (
                    <Text
                      style={styles.dialogConfirmText}
                      allowFontScaling={false}
                    >
                      Yes, Confirm
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </BottomSheet>

        {/* Decline & Refund BottomSheet */}
        <BottomSheet
          visible={!!declineTarget}
          onClose={() => !processing && setDeclineTarget(null)}
          title="Decline & Refund"
          variant="dialog"
          dismissable={!processing}
        >
          {declineTarget && (
            <View style={styles.dialogBody}>
              <View style={styles.refundCallout}>
                <Ionicons
                  name="wallet-outline"
                  size={16}
                  color={Colors.palette.electricGreen}
                />
                <Text style={styles.refundCalloutText} allowFontScaling={false}>
                  {formatMoney(
                    declineTarget.totalAmount ?? 0,
                    declineTarget.currency
                  )}{" "}
                  will be refunded to the patient's wallet immediately.
                </Text>
              </View>
              <Text style={styles.dialogMsg} allowFontScaling={false}>
                Decline the request from{" "}
                <Text style={styles.dialogStrong}>
                  {declineTarget.client?.profile?.name ?? "this patient"}
                </Text>{" "}
                on {formatDate(declineTarget.sessionDate)}?
              </Text>
              {actionError !== "" && (
                <Text style={styles.dialogError} allowFontScaling={false}>
                  {actionError}
                </Text>
              )}
              <View style={styles.dialogBtnRow}>
                <TouchableOpacity
                  style={styles.dialogCancelBtn}
                  onPress={() => setDeclineTarget(null)}
                  disabled={processing}
                >
                  <Text style={styles.dialogCancelText} allowFontScaling={false}>
                    Keep
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dialogDestructiveBtn}
                  onPress={handleDecline}
                  disabled={processing}
                >
                  {processing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text
                      style={styles.dialogDestructiveText}
                      allowFontScaling={false}
                    >
                      Decline & Refund
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </BottomSheet>
      </View>
    </AppBackground>
  );
}

export default function ProviderDashboardScreen() {
  const router = useRouter();
  const { isApprovedProvider, isLoading } = useIsApprovedProvider();

  useEffect(() => {
    if (!isLoading && !isApprovedProvider) {
      router.replace("/(tabs)/booking" as any);
    }
  }, [isLoading, isApprovedProvider, router]);

  if (isLoading || !isApprovedProvider) {
    return (
      <AppBackground>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.palette.electricGreen} />
        </View>
      </AppBackground>
    );
  }

  return <ProviderDashboardContent />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.space2,
    marginBottom: spacing.space3,
  },
  headerTextCol: {
    flex: 1,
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
    marginTop: 2,
  },
  tierPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.radiusFull,
    backgroundColor: "rgba(245, 158, 11, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.45)",
  },
  tierPillText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: "700",
    color: Colors.statusWarning,
  },
  kpiRow: {
    flexDirection: "row",
    gap: spacing.space2,
    marginBottom: spacing.space3,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: "#011B45",
    borderRadius: radius.radiusMD,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 2,
  },
  kpiValue: {
    fontFamily: fontFamily.bold,
    fontSize: 17,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  kpiLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 11,
    color: "#9CA3AF",
  },
  quickGrid: {
    flexDirection: "row",
    gap: spacing.space2,
    marginBottom: spacing.space3,
  },
  quickPrimaryWrap: {
    flex: 1,
    borderRadius: radius.radiusMD,
    overflow: "hidden",
  },
  quickPrimaryGrad: {
    minHeight: 58,
    paddingHorizontal: spacing.space3,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  quickTextCol: {
    flex: 1,
  },
  quickPrimaryTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  quickPrimarySub: {
    fontFamily: fontFamily.regular,
    fontSize: 11,
    color: "rgba(255,255,255,0.85)",
    marginTop: 1,
  },
  quickSkyBtn: {
    flex: 1,
    minHeight: 58,
    borderRadius: radius.radiusMD,
    backgroundColor: "#559EFD",
    paddingHorizontal: spacing.space3,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  quickSkyTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    color: "#0B2253",
  },
  quickSkySub: {
    fontFamily: fontFamily.regular,
    fontSize: 11,
    color: "#0B2253",
    opacity: 0.85,
    marginTop: 1,
  },
  utilityRow: {
    flexDirection: "row",
    gap: spacing.space2,
    marginBottom: spacing.space4,
  },
  utilityChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.radiusMD,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  utilityChipText: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
    color: "#FFFFFF",
  },
  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space3,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.55)",
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space3,
    marginBottom: spacing.space4,
  },
  pendingIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.radiusSM,
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  pendingBody: {
    flex: 1,
  },
  pendingTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  pendingSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    color: "#D1D5DB",
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.space2,
    marginTop: spacing.space1,
  },
  sectionHeading: {
    ...typeScale.headingSM,
    fontFamily: fontFamily.bold,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  sectionLink: {
    fontFamily: fontFamily.medium,
    fontSize: 12.5,
    color: "#559EFD",
  },
  filterRow: {
    gap: spacing.space2,
    paddingBottom: spacing.space3,
  },
  filterChip: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: radius.radiusFull,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  filterChipActive: {
    backgroundColor: "rgba(214, 10, 29, 0.24)",
    borderColor: Colors.palette.gradientPrimary[0],
  },
  filterChipText: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
    color: "#D1D5DB",
  },
  filterChipTextActive: {
    fontFamily: fontFamily.bold,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  loadingWrap: {
    paddingVertical: spacing.space10,
    alignItems: "center",
  },
  sessionList: {
    gap: spacing.space3,
    marginBottom: spacing.space4,
  },
  sessionCard: {
    backgroundColor: "#011B45",
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    padding: spacing.space4,
    gap: spacing.space3,
  },
  sessionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space3,
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  sessionInfo: {
    flex: 1,
    gap: 2,
  },
  clientName: {
    fontFamily: fontFamily.bold,
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  sessionMetaSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    color: "#559EFD",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.radiusXS,
  },
  statusBadgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: "700",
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
  cardActions: {
    flexDirection: "row",
    gap: spacing.space2,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    paddingTop: spacing.space3,
  },
  declineBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.radiusMD,
    backgroundColor: Colors.statusDanger,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  declineBtnText: {
    fontFamily: fontFamily.bold,
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  confirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.radiusMD,
    backgroundColor: Colors.palette.electricGreen,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  confirmBtnText: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    fontWeight: "700",
    color: Colors.palette.navyBase,
  },
  confirmedFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    paddingTop: spacing.space2,
  },
  confirmedHint: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: 12,
    color: "#9CA3AF",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: spacing.space5,
    paddingHorizontal: spacing.space4,
    marginBottom: spacing.space4,
  },
  emptyImage: {
    width: "100%",
    maxWidth: 220,
    height: 200,
  },
  emptyTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: spacing.space2,
    textAlign: "center",
  },
  emptySubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: 13.5,
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: 20,
    marginTop: spacing.space1,
    maxWidth: 270,
  },
  createEventPrompt: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space3,
    backgroundColor: "#011B45",
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    padding: spacing.space4,
    marginBottom: spacing.space4,
  },
  promptIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.radiusMD,
    backgroundColor: "rgba(0, 230, 0, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  promptTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  promptSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 2,
  },
  miniEventCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space3,
    backgroundColor: "#011B45",
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.4)",
    padding: spacing.space3,
    marginBottom: spacing.space2,
  },
  miniEventIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.radiusSM,
    backgroundColor: "#0E2963",
    alignItems: "center",
    justifyContent: "center",
  },
  miniEventTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  miniEventMeta: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 2,
  },
  dialogBody: {
    gap: spacing.space3,
    paddingTop: spacing.space2,
  },
  dialogMsg: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: "#D1D5DB",
    textAlign: "center",
    lineHeight: 21,
  },
  dialogStrong: {
    fontFamily: fontFamily.bold,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  dialogError: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: Colors.statusDanger,
    textAlign: "center",
  },
  refundCallout: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space2,
    backgroundColor: "rgba(0, 230, 0, 0.12)",
    borderRadius: radius.radiusMD,
    borderWidth: 1,
    borderColor: "rgba(0, 230, 0, 0.45)",
    padding: spacing.space3,
  },
  refundCalloutText: {
    flex: 1,
    fontFamily: fontFamily.medium,
    fontSize: 12.5,
    color: Colors.palette.electricGreen,
    lineHeight: 18,
  },
  dialogBtnRow: {
    flexDirection: "row",
    gap: spacing.space3,
    marginTop: spacing.space2,
  },
  dialogCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.radiusMD,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  dialogCancelText: {
    fontFamily: fontFamily.medium,
    fontSize: 14,
    color: "#FFFFFF",
  },
  dialogConfirmBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.radiusMD,
    backgroundColor: Colors.palette.electricGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogConfirmText: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: "700",
    color: Colors.palette.navyBase,
  },
  dialogDestructiveBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.radiusMD,
    backgroundColor: Colors.statusDanger,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogDestructiveText: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
