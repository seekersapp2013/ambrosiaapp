/**
 * TopNav — Shared top navigation header used across ALL screens in Ambrosia.
 *
 * Implements the unified "For You / Learn" header architecture globally:
 * - Transparent background allowing the deep navy & health-pattern background to show through.
 * - Left: Ambrosia logo + "Welcome \n {firstName}" (or back chevron if navigating a sub-route).
 * - Center: Centered bold electric green (#00E600) uppercase screen label (e.g. FOR YOU, LEARN, CIRCLES, WALLET, BOOKING).
 * - Right: Unified PNG icons for theme toggle (light.png), notification bell (notification.png) with unread badge, and avatar (profile.png).
 */

import React from "react";
import {
  TouchableOpacity,
  StyleSheet,
  View as RNView,
  Image,
} from "react-native";
import { View, Text } from "tamagui";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useSegments } from "expo-router";
import { useQuery } from "convex/react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { AppLogo } from "@/components/AppLogo";
import { useAppTheme } from "@/context/ThemeContext";
import { useColors } from "@/hooks/useColors";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";

// ─── Segment → human-readable label map ──────────────────────────────────────
const SEGMENT_LABELS: Record<string, string> = {
  "for-you":                "FOR YOU",
  home:                     "FOR YOU",
  pulse:                    "PULSE",
  wallet:                   "WALLET",
  deposit:                  "WALLET",
  withdraw:                 "WALLET",
  transfer:                 "WALLET",
  "bank-transfer":          "WALLET",
  ManageBankAccountsScreen: "WALLET",
  learn:                    "LEARN",
  "course-viewer":          "LEARN",
  "create-course":          "LEARN",
  "edit-course":            "LEARN",
  "course-content-manager": "LEARN",
  circle:                   "CIRCLES",
  "create-circle":          "CIRCLES",
  "circle-detail":          "CIRCLES",
  "circle-chat":            "CIRCLES",
  "circle-members":         "CIRCLES",
  "circle-settings":        "CIRCLES",
  "circle-events":          "CIRCLES",
  profile:                  "PROFILE",
  booking:                  "BOOKING",
  community:                "COMMUNITY",
  notification:             "NOTIFICATIONS",
  "write-article":          "WRITE ARTICLE",
  "write-reel":             "CREATE PULSE",
  "article-viewer":         "ARTICLE",
  "reel-viewer":            "PULSE",
  "reel-comments":          "PULSE",
  admin:                    "ADMIN",
};

function useRouteTitle(): string {
  const segments = useSegments() as string[];
  if (segments.some((s) => s === "booking")) {
    return "BOOKING";
  }
  if (segments.some((s) => s === "notification")) {
    return "NOTIFICATIONS";
  }
  const last = [...segments].reverse().find((s) => !s.startsWith("(") && s !== "index");
  if (!last) return "AMBROSIA";
  return (
    SEGMENT_LABELS[last] ??
    last.replace(/-/g, " ").toUpperCase()
  );
}

// Fixed dimensions for the full logo mark
const FEED_LOGO_WIDTH  = 80;
const FEED_LOGO_HEIGHT = Math.round(FEED_LOGO_WIDTH * 0.62); // ≈ 50px

// Feed-header PNG icons (provided by design guide).
const IC_LIGHT = require("@/assets/images/light.png");
const IC_NOTIFICATION = require("@/assets/images/notification.png");
const IC_PROFILE = require("@/assets/images/profile.png");

// ─── Props ────────────────────────────────────────────────────────────────────
interface TopNavProps {
  title?:             string;
  hideNotifications?: boolean;
  hideProfile?:       boolean;
  trailing?:          React.ReactNode;
  variant?:           "default" | "feed";
  /** Centered electric green accent label (defaults to route title in uppercase). */
  feedLabel?:         string;
  showBackButton?:    boolean;
  onBack?:            () => void;
}

// ─── Component ───────────────────────────────────────────────────────────────
export function TopNav({
  title,
  hideNotifications = false,
  hideProfile       = false,
  trailing,
  feedLabel,
  showBackButton,
  onBack,
}: TopNavProps) {
  const router   = useRouter();
  const defaultLabel = useRouteTitle();
  const activeLabel  = (feedLabel || title || defaultLabel).toUpperCase();
  const history  = useNavigationHistory();
  const { isDark, toggleTheme } = useAppTheme();
  const C        = useColors();
  const insets   = useSafeAreaInsets();

  const unreadCount     = useQuery(api.notifications.getUnreadCount);
  const viewer          = useQuery(api.users.viewer) as
    | { displayName?: string | null; username?: string | null; name?: string | null } | null | undefined;
  const profile         = useQuery(api.profiles.getMyProfile) as
    | { avatar?: string | null } | null | undefined;
  const profilePictureUrl = useQuery(
    api.profiles.getProfilePictureUrl,
    profile?.avatar ? { storageId: profile.avatar } : "skip"
  );

  const shouldShowBack = showBackButton === true;
  const handleBack = onBack ?? (() => history.goBack(router));
  const firstName = (viewer?.displayName ?? viewer?.name ?? viewer?.username ?? "")
    .trim()
    .split(/\s+/)[0];

  return (
    <View
      backgroundColor="transparent"
      borderBottomWidth={0}
      paddingTop={Math.max(insets.top, 10)}
      paddingBottom="$2"
      paddingHorizontal="$4"
    >
      <View flexDirection="row" alignItems="center" gap="$2">

        {/* ── Left Slot: Back Button (if history or requested) + Logo + Welcome ── */}
        <View flexDirection="row" alignItems="center">
          {shouldShowBack && (
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          <AppLogo width={shouldShowBack ? 75 : FEED_LOGO_WIDTH} height={shouldShowBack ? 46 : FEED_LOGO_HEIGHT} />

          {!shouldShowBack && (
            <View justifyContent="center" marginLeft="$1">
              <Text color="#D1D5DB" fontSize={11} fontWeight="400" letterSpacing={0.3}>
                Welcome
              </Text>
              <Text color="#FFFFFF" fontSize={14} fontWeight="700" numberOfLines={1}>
                {firstName || "there"}
              </Text>
            </View>
          )}
        </View>

        {/* ── Center Slot: Bold Electric Green Feed Label ── */}
        <View flex={1} alignItems="center" justifyContent="center" paddingHorizontal="$1">
          <Text
            color="#00E600" // Electric Green (#00E600)
            fontSize={13}
            fontWeight="900"
            letterSpacing={1}
            numberOfLines={1}
            textAlign="center"
          >
            {activeLabel}
          </Text>
        </View>

        {/* ── Trailing Slot (optional) ── */}
        {trailing}

        {/* ── Right Slot: Theme Toggle (light.png) ── */}
        <TouchableOpacity
          onPress={toggleTheme}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          <Image source={IC_LIGHT} style={styles.pngIcon} resizeMode="contain" />
        </TouchableOpacity>

        {/* ── Notification Bell (notification.png + badge) ── */}
        {!hideNotifications && (
          <TouchableOpacity
            onPress={() => {
              router.push("/(tabs)/notification");
            }}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Image source={IC_NOTIFICATION} style={styles.pngIcon} resizeMode="contain" />
            {(unreadCount ?? 0) > 0 && (
              <RNView style={styles.bellBadge}>
                <Text color="#fff" fontSize={9} fontWeight="700" allowFontScaling={false}>
                  {(unreadCount ?? 0) > 99 ? "99+" : unreadCount}
                </Text>
              </RNView>
            )}
          </TouchableOpacity>
        )}

        {/* ── Profile Avatar (profile.png or user photo) ── */}
        {!hideProfile && (
          <TouchableOpacity
            onPress={() => {
              (router.push as any)("/(tabs)/profile");
            }}
            style={styles.avatarBtn}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            {profilePictureUrl ? (
              <Image source={{ uri: profilePictureUrl }} style={styles.avatarImg} accessible={false} />
            ) : (
              <Image source={IC_PROFILE} style={styles.avatarImg} resizeMode="cover" accessible={false} />
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  backBtn: {
    width: 32,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 2,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  pngIcon: {
    width: 22,
    height: 22,
  },
  bellBadge: {
    position: "absolute",
    top: 3,
    right: 3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#C62229",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  avatarBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: "hidden",
  },
  avatarImg: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
});
