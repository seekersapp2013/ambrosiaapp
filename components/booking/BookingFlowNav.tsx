import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Palette } from "@/tokens/colors";
import { fontFamily } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";

export type PatientFlowKey = "find" | "events" | "my-bookings" | "referrals";
export type ProviderFlowKey = "dashboard" | "events" | "referrals" | "settings";

interface PillItem<T extends string> {
  key: T;
  label: string;
  route: string;
  badgeCount?: number;
  badgeVariant?: "alert" | "live";
}

function FlowPillBar<T extends string>({
  items,
  active,
}: {
  items: PillItem<T>[];
  active: T;
}) {
  const router = useRouter();

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {items.map((item) => {
          const isActive = item.key === active;
          return (
            <TouchableOpacity
              key={item.key}
              style={[styles.pill, isActive ? styles.pillActive : styles.pillInactive]}
              onPress={() => {
                if (!isActive) {
                  router.push(item.route as any);
                }
              }}
              activeOpacity={0.85}
              hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={item.label}
            >
              <Text
                style={[
                  styles.pillText,
                  isActive ? styles.pillTextActive : styles.pillTextInactive,
                ]}
                allowFontScaling={false}
              >
                {item.label}
              </Text>
              {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                <View
                  style={[
                    styles.badge,
                    item.badgeVariant === "live"
                      ? styles.badgeLive
                      : styles.badgeAlert,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      item.badgeVariant === "live"
                        ? styles.badgeTextLive
                        : styles.badgeTextAlert,
                    ]}
                    allowFontScaling={false}
                  >
                    {item.badgeCount > 99 ? "99+" : item.badgeCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * Patient-only booking navigation pills.
 * Rendered exclusively when the signed-in user is NOT an active provider.
 */
export function PatientFlowTabs({ active }: { active: PatientFlowKey }) {
  const publicEventsResult = useQuery(api.events.getPublicEvents, { limit: 50 });
  const patientReferrals = useQuery(api.referrals.getPatientReferrals, {});

  const activeEventsCount = publicEventsResult?.total ?? 0;
  const pendingReferralsCount = (patientReferrals ?? []).filter(
    (r: any) => r.status === "PENDING"
  ).length;

  const items: PillItem<PatientFlowKey>[] = [
    { key: "find", label: "Find Care", route: "/(tabs)/booking" },
    {
      key: "events",
      label: "Events",
      route: "/(tabs)/booking/browse-events",
      badgeCount: activeEventsCount,
      badgeVariant: "live",
    },
    { key: "my-bookings", label: "My Bookings", route: "/(tabs)/booking/history" },
    {
      key: "referrals",
      label: "Referrals",
      route: "/(tabs)/booking/referrals",
      badgeCount: pendingReferralsCount,
      badgeVariant: "alert",
    },
  ];

  return <FlowPillBar items={items} active={active} />;
}

/**
 * Provider-only booking navigation pills.
 * Rendered exclusively when the signed-in user IS an active approved provider.
 */
export function ProviderFlowTabs({ active }: { active: ProviderFlowKey }) {
  const providerBookings = useQuery(api.bookings.getProviderBookings, {});
  const pendingCount = (providerBookings ?? []).filter(
    (b: any) => b.status === "PENDING"
  ).length;

  const items: PillItem<ProviderFlowKey>[] = [
    {
      key: "dashboard",
      label: "Dashboard",
      route: "/(tabs)/booking",
      badgeCount: pendingCount,
      badgeVariant: "alert",
    },
    { key: "events", label: "My Events", route: "/(tabs)/booking/events" },
    { key: "referrals", label: "Referrals", route: "/(tabs)/booking/referrals" },
    { key: "settings", label: "Settings", route: "/(tabs)/booking/settings" },
  ];

  return <FlowPillBar items={items} active={active} />;
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: spacing.space1,
    paddingBottom: spacing.space3,
  },
  scrollContent: {
    paddingHorizontal: spacing.space4,
    gap: spacing.space2,
    alignItems: "center",
  },
  pill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pillActive: {
    backgroundColor: "#FFFFFF",
  },
  pillInactive: {
    backgroundColor: "#559EFD",
  },
  pillText: {
    fontSize: 13,
    lineHeight: 16,
  },
  pillTextActive: {
    fontFamily: fontFamily.bold,
    fontWeight: "700",
    color: "#0B2253",
  },
  pillTextInactive: {
    fontFamily: fontFamily.medium,
    fontWeight: "500",
    color: "#0B2253",
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: radius.radiusFull,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeAlert: {
    backgroundColor: Palette.gradientPrimary[0],
  },
  badgeLive: {
    backgroundColor: Palette.navyBase,
  },
  badgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: "700",
  },
  badgeTextAlert: {
    color: "#FFFFFF",
  },
  badgeTextLive: {
    color: Palette.electricGreen,
  },
});
