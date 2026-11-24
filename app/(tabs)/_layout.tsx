import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import { useEffect } from "react";
import { Platform, View, TouchableOpacity, Text, StyleSheet, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppLoader } from "@/components/AppLoader";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { zIndex } from "@/tokens/zIndex";
import { MOBILE_CARD_ENABLED } from "@/components/MobileCard";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useColors } from "@/hooks/useColors";

function RedirectToSignIn() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/");
  }, []);
  return null;
}

// ── Visible tabs config ───────────────────────────────────────────────────────
const TABS = [
  { name: "for-you",        label: "FOR YOU",  icon: "person"        as const, outlineIcon: "person-outline"        as const },
  { name: "learn",          label: "LEARN",    icon: "book"          as const, outlineIcon: "book-outline"          as const },
  { name: "circle",         label: "CIRCLE",   icon: "people-circle" as const, outlineIcon: "people-circle-outline" as const },
  { name: "wallet",         label: "WALLET",   icon: "wallet"        as const, outlineIcon: "wallet-outline"        as const },
  { name: "booking/index",  label: "BOOKING",  icon: "calendar"      as const, outlineIcon: "calendar-outline"      as const },
] as const;

// ── Hidden routes that should NOT show the tab bar ────────────────────────────
const HIDE_TAB_BAR_ROUTES = ["booking/live-session"];

// ── Custom tab bar that sits inside the card boundary ─────────────────────────
function CardTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  const baseHeight = useTabBarHeight();
  const C = useColors();
  const paddingBottom = Platform.OS === "android" ? insets.bottom + 4 : 8;
  const barHeight = baseHeight + (Platform.OS === "android" ? insets.bottom : 0);
  const screenWidth = Dimensions.get("window").width;

  // Hide tab bar for full-screen routes (e.g. live-session)
  const currentRoute = state.routes[state.index];
  if (HIDE_TAB_BAR_ROUTES.includes(currentRoute?.name)) {
    return null;
  }

  // Mirror the card's maxWidth + horizontal padding from MobileCard
  const cardMaxWidth = 500;
  const cardPadding = 16;
  const cardWidth = Math.min(screenWidth - cardPadding * 2, cardMaxWidth);
  const sideOffset = (screenWidth - cardWidth) / 2;

  // Theme-aware bar background + border:
  // Deep navy with subtle blue border matching the brand design guide
  const barBg          = C.isDark ? "#0A1938" : C.bgTabBar;
  const barBorderColor = C.isDark ? "rgba(44, 91, 168, 0.4)" : C.borderTabBar;
  const barShadowColor = "#000000";
  const barShadowOpacity = 0.25;

  const barStyle = [
    tabStyles.barBase,
    {
      backgroundColor:  barBg,
      borderColor:      barBorderColor,
      shadowColor:      barShadowColor,
      shadowOpacity:    barShadowOpacity,
    },
  ];

  if (!MOBILE_CARD_ENABLED) {
    return (
      <View
        style={[
          ...barStyle,
          {
            height: barHeight,
            paddingBottom,
            left: 0,
            right: 0,
            borderRadius: 0,
            borderLeftWidth: 0,
            borderRightWidth: 0,
          },
        ]}
      >
        {renderItems(state, navigation, C)}
      </View>
    );
  }

  return (
    <View
      style={[
        ...barStyle,
        {
          height: barHeight,
          paddingBottom,
          left: sideOffset,
          right: sideOffset,
          borderBottomLeftRadius: 20,
          borderBottomRightRadius: 20,
        },
      ]}
    >
      {renderItems(state, navigation, C)}
    </View>
  );
}

function renderItems(state: any, navigation: any, C: ReturnType<typeof useColors>) {
  const visibleRoutes = state.routes.filter((r: any) =>
    TABS.some((t) => t.name === r.name)
  );

  const history = useNavigationHistory();
  const activeColor = "#FFFFFF";
  const inactiveColor = "#559EFD"; // Sky blue per brand design guide
  const currentRoute = state.routes[state.index];

  return visibleRoutes.map((route: any) => {
    const tabConfig = TABS.find((t) => t.name === route.name)!;
    const isDirectlyFocused = currentRoute?.name === route.name;
    const isFocused = isDirectlyFocused || history.activeTab === route.name;

    const onPress = () => {
      const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
      if (!event.defaultPrevented) {
        if (!isDirectlyFocused) {
          history.clear();
          navigation.navigate(route.name);
        }
      }
    };

    return (
      <TouchableOpacity
        key={route.key}
        onPress={onPress}
        style={tabStyles.tabItem}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={tabConfig.label}
        accessibilityState={{ selected: isFocused }}
      >
        {isFocused && (
          <View
            style={[
              tabStyles.activeBlock,
              { backgroundColor: "#0E2963" },
            ]}
          />
        )}
        <Ionicons
          name={tabConfig.icon}
          size={22}
          color={isFocused ? activeColor : inactiveColor}
          style={{ zIndex: 1 }}
        />
        <Text
          style={[
            tabStyles.label,
            {
              color: isFocused ? activeColor : inactiveColor,
              fontWeight: isFocused ? "700" : "600",
            },
          ]}
        >
          {tabConfig.label}
        </Text>
      </TouchableOpacity>
    );
  });
}

const tabStyles = StyleSheet.create({
  barBase: {
    position:      "absolute",
    bottom:        0,
    flexDirection: "row",
    alignItems:    "center",
    borderTopWidth:   1,
    borderLeftWidth:  1,
    borderRightWidth: 1,
    // shadow values set dynamically per-render (light vs dark)
    shadowOffset:  { width: 0, height: -6 },
    shadowRadius:  16,
    elevation:     10,
    zIndex:        zIndex.header,
    paddingTop:    8,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    position: "relative",
    paddingVertical: 4,
    borderRadius: 10,
  },
  // Navy elevated block that sits behind the active tab's icon + label
  activeBlock: {
    position:     "absolute",
    top:          0,
    left:         4,
    right:        4,
    bottom:       0,
    borderRadius: 10,
    zIndex:       0,
  },
  label: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.8,
    zIndex: 1,
    // color set dynamically
  },
});

// ── Layout ────────────────────────────────────────────────────────────────────
export default function TabsLayout() {
  return (
    <>
      <AuthLoading>
        <AppLoader />
      </AuthLoading>
      <Unauthenticated>
        <RedirectToSignIn />
      </Unauthenticated>
      <Authenticated>
        <Tabs
          tabBar={(props) => <CardTabBar {...props} />}
          screenOptions={{
            headerShown: false,
          }}
        >
          <Tabs.Screen name="for-you"       options={{ title: "For You" }} />
          <Tabs.Screen name="learn"         options={{ title: "Learn" }} />
          <Tabs.Screen name="circle"        options={{ title: "Circle" }} />
          <Tabs.Screen name="wallet"        options={{ title: "Wallet" }} />
          <Tabs.Screen name="booking/index" options={{ title: "Booking" }} />
          {/* Previously visible — now hidden */}
          <Tabs.Screen name="home"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="pulse"   options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="profile" options={{ href: null, headerShown: false }} />
          {/* Hidden booking sub-routes */}
          <Tabs.Screen name="booking/history"         options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/new"             options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/providers"       options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/categories"      options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/settings"        options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/provider-signup" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/events"          options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/browse-events"   options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/provider-dashboard" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/my-sessions"     options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/booking-detail"  options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/[id]"            options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/live-session"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/event-detail"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/recordings"      options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/referrals"        options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="booking/referral-detail" options={{ href: null, headerShown: false }} />
          {/* Hidden routes */}
          <Tabs.Screen name="deposit"      options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="bank-transfer" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="transfer"     options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="withdraw"     options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="reel-viewer"  options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="reel-comments" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="write-reel"   options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="admin"        options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="notification" options={{ href: null, headerShown: false }} />
          {/* Circle sub-screens */}
          <Tabs.Screen name="create-circle"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="circle-detail"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="circle-chat"      options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="circle-members"   options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="circle-settings"  options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="circle-events"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="consultations"    options={{ href: null, headerShown: false }} />
          {/* Learn sub-screens */}
          <Tabs.Screen name="create-course"           options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="edit-course"             options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="course-content-manager"  options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="course-viewer"           options={{ href: null, headerShown: false }} />
          {/* Shared content sub-screens */}
          <Tabs.Screen name="write-article"    options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="article-viewer"   options={{ href: null, headerShown: false }} />
        </Tabs>
      </Authenticated>
    </>
  );
}
