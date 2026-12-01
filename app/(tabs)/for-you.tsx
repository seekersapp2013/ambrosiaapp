/**
 * For You Tab
 * Default landing tab (position 0).
 *
 * Layout:
 *   AppBackground (flex:1)
 *   └─ MobileCard (flex:1, centered, max-width 500)
 *      ├─ Header chrome
 *      │    ├─ TopNav
 *      │    ├─ NotificationBanner (conditional)
 *      │    └─ Search bar
 *      ├─ FlatList (flex:1 — scrolls freely) — AI-ranked feed
 *      └─ FAB cluster (position:absolute inside card, bottom-right)
 *           ├─ Write Article button
 *           └─ Create Pulse button
 *
 * The feed is AI-ranked only. On-demand ranking is triggered when the feed
 * is not yet personalised; the result is cached in Convex for 6 hours and the
 * reactive query updates automatically. When AI is unavailable and there's no
 * cached personalised feed, the backend query falls back to the chronological
 * feed so the user always sees content.
 *
 * Gated article taps open ContentPaywallSheet inline instead of navigating.
 * On payment success the user is sent to article-viewer (access now granted).
 */

import React, { useState, useEffect, useRef } from "react";
import {
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Platform,
  View as RNView,
} from "react-native";
import { View, Text } from "tamagui";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useAction } from "convex/react";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { navigateToNotificationTarget } from "@/utils/notificationNavigation";
import { ImageBackground } from "react-native";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { NotificationBanner } from "./notification/NotificationBanner";
import { ContentCard } from "@/components/stream/ContentCard";
import { AdSlotNative } from "@/components/stream/AdSlotNative";
import { LoadingSpinner } from "@/components/stream/LoadingSpinner";
import { EmptyState } from "@/components/stream/EmptyState";
import { ContentPaywallSheet } from "@/components/ContentPaywallSheet";
import { Colors } from "@/constants/Colors";
import { useColors } from "@/hooks/useColors";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";
import { HomeSearchBar, SearchCategory } from "@/components/stream/HomeSearchBar";
import { useTierAccess } from "@/hooks/useTierAccess";

// ─── Types ─────────────────────────────────────────────────────────────────
interface PaywallTarget {
  articleId: string;
  title: string;
  price: number;
  currency: string;
  creatorName?: string;
}

// ─── Screen ────────────────────────────────────────────────────────────────
export default function ForYouScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const C = useColors();

  // ── Data ──────────────────────────────────────────────────────────────────
  const aiFeedResult = useQuery(api.feedAI.listUnifiedFeedAI, { limit: 20, useAI: true });
  const followingReposts = useQuery(api.reposts.getFollowingRepostsFeed, { limit: 20 });
  const recentUnread = useQuery(api.notifications.getRecentUnreadNotifications, { limit: 5 });
  const markAsRead = useMutation(api.notifications.markAsRead);
  const currentUser = useQuery(api.users.viewer);
  const generateRecommendations = useAction(api.feedAI.generateFeedRecommendations);

  // Unwrap AI feed — handles both return shapes (fallback returns plain array)
  const aiFeedRaw = aiFeedResult as any;
  const aiFeed: any[] | undefined = aiFeedResult === undefined
    ? undefined
    : Array.isArray(aiFeedRaw)
      ? aiFeedRaw
      : aiFeedRaw?.items ?? [];
  const aiIsPersonalised = !Array.isArray(aiFeedRaw) && aiFeedRaw?.useAI === true;

  // Merge reposts (from followed providers + self) to the top of the feed without duplicating content
  const mergedFeed = React.useMemo(() => {
    if (aiFeed === undefined) return undefined;
    const baseItems = aiFeed.filter((item: any) => item.contentType !== "event");
    if (!followingReposts || followingReposts.length === 0) return baseItems;

    const repostByKey = new Map<string, any>();
    for (const r of followingReposts) {
      const key = `${r.contentType}-${r._id}`;
      if (!repostByKey.has(key)) {
        repostByKey.set(key, r);
      }
    }

    // Place reposted items at the top (most recently reposted first)
    const repostedItems = Array.from(repostByKey.values()).sort(
      (a, b) => (b.repostedAt ?? 0) - (a.repostedAt ?? 0)
    );
    const remainingItems = baseItems.filter(
      (item: any) => !repostByKey.has(`${item.contentType}-${item._id}`)
    );

    return [...repostedItems, ...remainingItems];
  }, [aiFeed, followingReposts]);

  // ── Local state ───────────────────────────────────────────────────────────
  const [dismissedNotifications, setDismissedNotifications] = useState<Set<string>>(new Set());
  const [paywallTarget, setPaywallTarget] = useState<PaywallTarget | null>(null);
  // Whether we've kicked off an on-demand AI ranking for this session
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const hasTriggeredGeneration = useRef(false);

  // ── Dev AI Inspector state (__DEV__ only) ─────────────────────────────────
  const [debugVisible, setDebugVisible] = useState(false);
  const [debugTab, setDebugTab] = useState<"status" | "items">("status");
  const [lastGenResult, setLastGenResult] = useState<any>(null);
  const [lastGenError, setLastGenError] = useState<string | null>(null);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const clearFeedCache = useMutation(api.aiRecommendations.clearFeedRecommendationCache);
  const recordUserLocation = useMutation((api as any).geoTagging.recordUserLocation);
  const { hasFeature } = useTierAccess();
  const hasSyncedGeo = useRef(false);

  // ── Geo-Tagging sync (once per session when tier allows geo_tagging) ──────
  useEffect(() => {
    if (hasSyncedGeo.current || !currentUser?._id || !hasFeature("geo_tagging")) return;
    if (Platform.OS !== "web" || typeof navigator === "undefined" || !navigator.geolocation) return;

    hasSyncedGeo.current = true;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          let city = "";
          let region = "";
          let country = "";
          let countryCode = "";
          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
            );
            if (resp.ok) {
              const data = await resp.json();
              const addr = data?.address ?? {};
              city = addr.city || addr.town || addr.village || addr.county || "";
              region = addr.state || "";
              country = addr.country || "";
              countryCode = (addr.country_code || "").toUpperCase();
            }
          } catch {
            // ignore reverse geocode network errors
          }
          await recordUserLocation({
            city: city || undefined,
            region: region || undefined,
            country: country || undefined,
            countryCode: countryCode || undefined,
            displayName:
              [city, country].filter(Boolean).join(", ") ||
              `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
            latitude,
            longitude,
          });
        } catch {
          // silent non-blocking sync
        }
      },
      () => {
        // user declined or geolocation unavailable
      },
      { timeout: 8000 }
    );
  }, [currentUser?._id, hasFeature]);

  // ── Search State ──────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [selectedSearchCategory, setSelectedSearchCategory] = useState<SearchCategory>("all");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const isSearchActive = debouncedSearchQuery.trim().length > 0;

  const searchResults = useQuery(
    api.search.searchUnifiedFeed,
    isSearchActive
      ? {
          query: debouncedSearchQuery,
          category: selectedSearchCategory,
          feedMode: "ai",
          limit: 30,
        }
      : "skip"
  );

  // ── On-demand AI ranking ──────────────────────────────────────────────────
  // Triggered when the feed isn't personalised yet. Runs once per session —
  // the result is cached in Convex for 6 hours and the reactive query
  // (aiFeedResult) updates automatically when the cache lands.
  // In dev (__DEV__): uses VITE_NOVA_API_KEY. In prod (!__DEV__): uses NOVA_API_KEY.
  useEffect(() => {
    if (
      !aiIsPersonalised &&
      !hasTriggeredGeneration.current &&
      currentUser?._id &&
      aiFeedResult !== undefined // query has resolved (not still loading)
    ) {
      hasTriggeredGeneration.current = true;
      setIsGeneratingAI(true);
      setAiUnavailable(false);
      setLastGenResult(null);
      setLastGenError(null);
      generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ })
        .then((result) => {
          setLastGenResult(result);
          // Flag AI unavailable if ranking explicitly failed (no key, invalid key, rate limit, error)
          const dataOnlyReasons = ["no_profile", "no_content"];
          if (result && result.success === false && !dataOnlyReasons.includes(result.reason ?? "")) {
            setAiUnavailable(true);
          } else if (result && result.success === true) {
            setAiUnavailable(false);
          }
        })
        .catch((err) => {
          setLastGenError(String(err));
          setAiUnavailable(true);
          console.warn("[AI feed] generation failed:", err);
        })
        .finally(() => setIsGeneratingAI(false));
    }
  }, [aiIsPersonalised, currentUser?._id, aiFeedResult]);

  const visibleNotifications = recentUnread
    ? recentUnread.filter((n) => !dismissedNotifications.has(n._id))
    : [];

  const { isApprovedProvider } = useIsApprovedProvider();

  // FABs sit this far above the bottom of the screen
  const fabBottom = tabBarHeight + insets.bottom + 16;

  // Feed content bottom padding: clear FABs (44px button + 16 gap) + tab bar
  const feedPaddingBottom = tabBarHeight + insets.bottom + 44 + 32;

  // ── Gated article tap handler ─────────────────────────────────────────────
  function handleGatedArticlePress(articleId: string) {
    const item = (aiFeed ?? []).find((f) => f._id === articleId);
    if (!item) return;

    // Content creator can always access their own content — bypass paywall
    if (currentUser && (item as any).authorId === currentUser._id) {
      router.push({
        pathname: "/(tabs)/article-viewer",
        params: { articleId },
      });
      return;
    }

    setPaywallTarget({
      articleId,
      title:       (item as any).title ?? "",
      price:       (item as any).priceAmount ?? 0,
      currency:    (item as any).priceToken  ?? "USD",
      creatorName: (item as any).author?.name ?? (item as any).author?.username,
    });
  }

  return (
    <AppBackground>
      <View style={styles.patternBg}>
      <View style={styles.cardContainer}>

        {/* ── Sticky header chrome ──────────────────────────────────── */}
        <View style={styles.headerInner}>
          {/* Shared top nav — feed variant: logo + Welcome {name} + green FOR YOU */}
          <TopNav
            variant="feed"
            feedLabel="FOR YOU"
          />

          {/* ── Dev AI Inspector Panel (__DEV__ only) ───────────── */}
          {__DEV__ && debugVisible && (
            <RNView style={styles.debugPanel}>
              <RNView style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <Text style={styles.debugTitle}>🤖 AI Feed Inspector</Text>
                <TouchableOpacity onPress={() => setDebugVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close" size={16} color="rgba(255,255,255,0.6)" />
                </TouchableOpacity>
              </RNView>

              {/* Tab Switcher */}
              <RNView style={styles.debugTabRow}>
                <TouchableOpacity
                  style={[styles.debugTabBtn, debugTab === "status" && styles.debugTabBtnActive]}
                  onPress={() => setDebugTab("status")}
                >
                  <Text style={[styles.debugTabLabel, debugTab === "status" && styles.debugTabLabelActive]}>
                    Status & Engine
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.debugTabBtn, debugTab === "items" && styles.debugTabBtnActive]}
                  onPress={() => setDebugTab("items")}
                >
                  <Text style={[styles.debugTabLabel, debugTab === "items" && styles.debugTabLabelActive]}>
                    Ranked Items ({aiFeed?.length ?? 0})
                  </Text>
                </TouchableOpacity>
              </RNView>

              {/* Tab 1: Status */}
              {debugTab === "status" && (
                <RNView>
                  <Text style={styles.debugLine}>User ID: <Text style={styles.debugVal}>{currentUser?._id ?? "not loaded"}</Text></Text>
                  <Text style={styles.debugLine}>
                    Target Env Key: <Text style={styles.debugVal}>{__DEV__ ? "VITE_NOVA_API_KEY (Dev)" : "NOVA_API_KEY (Prod)"}</Text>
                  </Text>
                  <Text style={styles.debugLine}>
                    Active Key Source: <Text style={styles.debugVal}>{lastGenResult?.keySource ?? (aiIsPersonalised ? "from cache" : "not run yet")}</Text>
                  </Text>
                  <Text style={styles.debugLine}>AI Personalised: <Text style={styles.debugVal}>{String(aiIsPersonalised)}</Text></Text>
                  <Text style={styles.debugLine}>
                    Feed Source: <Text style={styles.debugVal}>{(aiFeedResult as any)?.source ?? (Array.isArray(aiFeedResult) ? "array/fallback" : "none")}</Text>
                  </Text>
                  <Text style={styles.debugLine}>Generating Now: <Text style={styles.debugVal}>{String(isGeneratingAI)}</Text></Text>
                  <Text style={styles.debugLine}>AI Unavailable Screen: <Text style={[styles.debugVal, { color: aiUnavailable ? "#f87171" : "#86efac" }]}>{String(aiUnavailable)}</Text></Text>

                  {lastGenResult && (
                    <RNView style={styles.debugResultBox}>
                      <Text style={[styles.debugLine, { color: lastGenResult.success ? "#86efac" : "#f87171", fontWeight: "700" }]}>
                        {lastGenResult.success ? "✓ Last Rank: SUCCESS" : `✗ Last Rank: FAILED (${lastGenResult.reason ?? "unknown"})`}
                      </Text>
                      {lastGenResult.count != null && (
                        <Text style={styles.debugLine}>Ranked: {lastGenResult.count} items ({lastGenResult.discoveryCount ?? 0} discovery)</Text>
                      )}
                      {lastGenResult.error && (
                        <Text style={[styles.debugLine, { color: "#f87171" }]}>Error: {lastGenResult.error}</Text>
                      )}
                      {lastGenResult.statusCode && (
                        <Text style={styles.debugLine}>HTTP Status: {lastGenResult.statusCode}</Text>
                      )}
                    </RNView>
                  )}

                  {lastGenError && (
                    <RNView style={[styles.debugResultBox, { borderColor: "#f87171" }]}>
                      <Text style={[styles.debugLine, { color: "#f87171" }]}>Error: {lastGenError}</Text>
                    </RNView>
                  )}

                  {/* Action Buttons */}
                  <RNView style={{ flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <TouchableOpacity
                      style={styles.debugButton}
                      disabled={isGeneratingAI}
                      onPress={() => {
                        if (!currentUser?._id) return;
                        hasTriggeredGeneration.current = false;
                        setIsGeneratingAI(true);
                        setLastGenResult(null);
                        setLastGenError(null);
                        generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ })
                          .then((r) => {
                            setLastGenResult(r);
                            const dataOnlyReasons = ["no_profile", "no_content"];
                            if (r && r.success === false && !dataOnlyReasons.includes(r.reason ?? "")) {
                              setAiUnavailable(true);
                            } else if (r && r.success === true) {
                              setAiUnavailable(false);
                            }
                          })
                          .catch((e) => {
                            setLastGenError(String(e));
                            setAiUnavailable(true);
                          })
                          .finally(() => setIsGeneratingAI(false));
                      }}
                    >
                      <Text style={styles.debugButtonText}>
                        {isGeneratingAI ? "⏳ Ranking…" : "⚡ Force Re-rank"}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.debugButton, styles.debugButtonDanger]}
                      disabled={isClearingCache || isGeneratingAI}
                      onPress={() => {
                        if (!currentUser?._id) return;
                        setIsClearingCache(true);
                        clearFeedCache()
                          .then(() => {
                            hasTriggeredGeneration.current = false;
                            setIsGeneratingAI(true);
                            setLastGenResult(null);
                            setLastGenError(null);
                            return generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ });
                          })
                          .then((r) => {
                            setLastGenResult(r);
                            const dataOnlyReasons = ["no_profile", "no_content"];
                            if (r && r.success === false && !dataOnlyReasons.includes(r.reason ?? "")) {
                              setAiUnavailable(true);
                            } else if (r && r.success === true) {
                              setAiUnavailable(false);
                            }
                          })
                          .catch((e) => {
                            setLastGenError(String(e));
                            setAiUnavailable(true);
                          })
                          .finally(() => {
                            setIsClearingCache(false);
                            setIsGeneratingAI(false);
                          });
                      }}
                    >
                      <Text style={styles.debugButtonText}>
                        {isClearingCache ? "⏳ Clearing…" : "🗑 Clear Cache + Re-rank"}
                      </Text>
                    </TouchableOpacity>
                  </RNView>
                </RNView>
              )}

              {/* Tab 2: Ranked Items */}
              {debugTab === "items" && (
                <RNView style={{ maxHeight: 260 }}>
                  <Text style={[styles.debugLine, { marginBottom: 6 }]}>
                    Order rendered by AI (Position #1 to #{aiFeed?.length ?? 0}):
                  </Text>
                  <FlatList
                    data={aiFeed ?? []}
                    keyExtractor={(item) => item._id}
                    showsVerticalScrollIndicator={true}
                    style={{ maxHeight: 220 }}
                    renderItem={({ item, index }) => (
                      <RNView style={styles.debugItemRow}>
                        <Text style={styles.debugItemIndex}>#{index + 1}</Text>
                        <RNView style={{ flex: 1 }}>
                          <Text style={styles.debugItemTitle} numberOfLines={1}>
                            [{item.contentType ?? "article"}] {item.title || item.caption || "(no title)"}
                          </Text>
                          <Text style={styles.debugItemMeta}>id: {item._id}</Text>
                          <Text style={styles.debugItemMeta}>
                            author: {item.author?.username || item.author?.name || item.authorId || "—"}
                          </Text>
                          {item.courseInfo && (
                            <Text style={[styles.debugItemMeta, { color: "#86efac" }]}>
                              course: {item.courseInfo.courseTitle}
                            </Text>
                          )}
                        </RNView>
                      </RNView>
                    )}
                  />
                </RNView>
              )}
            </RNView>
          )}

          {/* Notification banner */}
          {visibleNotifications.length > 0 && (
            <NotificationBanner
              notifications={visibleNotifications}
              onNotificationClick={(id) => {
                setDismissedNotifications((prev) => new Set([...prev, id]));
                const notif = recentUnread?.find((n) => n._id === id);
                if (notif) {
                  navigateToNotificationTarget(router, notif as any, undefined, (notifId) => {
                    markAsRead({ notificationId: notifId as Id<"notifications"> }).catch(() => {});
                  });
                } else {
                  router.push({
                    pathname: "/(tabs)/notification",
                    params: { highlightId: id },
                  });
                }
              }}
              onNotificationDismiss={(id) =>
                setDismissedNotifications((prev) => new Set([...prev, id]))
              }
              onDismiss={() => router.push("/(tabs)/notification")}
            />
          )}

          {/* General Search Bar */}
          <HomeSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            onClear={() => setSearchQuery("")}
            selectedCategory={selectedSearchCategory}
            onSelectCategory={setSelectedSearchCategory}
          />
        </View>

        {/* ── Scrollable feed / Search Results ───────────────────────── */}
        {isSearchActive ? (
          <FlatList
            data={searchResults ?? []}
            keyExtractor={(item: any) => `${item.contentType}-${item._id}`}
            renderItem={({ item, index }) => (
              <>
                <ContentCard
                  item={item as any}
                  currentUserId={currentUser?._id}
                  onArticlePress={(articleId) =>
                    router.push({
                      pathname: "/(tabs)/article-viewer",
                      params: { articleId },
                    })
                  }
                  onPulsePress={(reelId) =>
                    router.push({
                      pathname: "/(tabs)/reel-viewer",
                      params: { reelId },
                    })
                  }
                  onGatedArticlePress={handleGatedArticlePress}
                />
                {(index + 1) % 5 === 0 && (
                  <AdSlotNative zoneId="feed_between_posts" />
                )}
              </>
            )}
            ListEmptyComponent={
              searchResults === undefined ? (
                <LoadingSpinner label="Searching content…" />
              ) : (
                <EmptyState
                  icon="search-outline"
                  title="No results found"
                  subtitle={`No matching content found for "${debouncedSearchQuery}"`}
                />
              )
            }
            showsVerticalScrollIndicator={false}
            style={styles.feedList}
            contentContainerStyle={[
              styles.feedContent,
              { paddingBottom: feedPaddingBottom },
            ]}
          />
        ) : aiUnavailable ? (
          /* ── AI unavailable screen ─────────────────────────────────── */
          <RNView style={[styles.aiUnavailableContainer, { backgroundColor: C.bgBase }]}>
            <Ionicons name="cloud-offline-outline" size={48} color={C.textMuted} style={{ marginBottom: 16 }} />
            <Text style={[styles.aiUnavailableTitle, { color: C.textPrimary }]}>Feed is currently not available</Text>
            <Text style={[styles.aiUnavailableSubtitle, { color: C.textMuted }]}>Please try again later</Text>
            <TouchableOpacity
              style={styles.aiRetryButton}
              onPress={() => {
                if (!currentUser?._id) return;
                hasTriggeredGeneration.current = false;
                setAiUnavailable(false);
                setIsGeneratingAI(true);
                setLastGenResult(null);
                setLastGenError(null);
                generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ })
                  .then((r) => {
                    setLastGenResult(r);
                    const dataOnlyReasons = ["no_profile", "no_content"];
                    if (r && r.success === false && !dataOnlyReasons.includes(r.reason ?? "")) {
                      setAiUnavailable(true);
                    } else if (r && r.success === true) {
                      setAiUnavailable(false);
                    }
                  })
                  .catch((e) => {
                    setLastGenError(String(e));
                    setAiUnavailable(true);
                  })
                  .finally(() => setIsGeneratingAI(false));
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh-outline" size={15} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.aiRetryButtonText}>Try again</Text>
            </TouchableOpacity>
          </RNView>
        ) : (
          /* ── AI-ranked feed + followed provider reposts ────────────── */
          <FlatList
            data={mergedFeed ?? []}
            keyExtractor={(item) => `${item.contentType}-${item._id}`}
            renderItem={({ item, index }) => (
              <>
                <ContentCard
                  item={item as any}
                  currentUserId={currentUser?._id}
                  onArticlePress={(articleId) =>
                    router.push({
                      pathname: "/(tabs)/article-viewer",
                      params: { articleId },
                    })
                  }
                  onPulsePress={(reelId) =>
                    router.push({
                      pathname: "/(tabs)/reel-viewer",
                      params: { reelId },
                    })
                  }
                  onGatedArticlePress={handleGatedArticlePress}
                  onDeleteSuccess={(_id) => {}}
                />
                {(index + 1) % 5 === 0 && (
                  <AdSlotNative zoneId="feed_between_posts" />
                )}
              </>
            )}
            ListEmptyComponent={
              aiFeedResult === undefined || isGeneratingAI ? (
                <LoadingSpinner label={isGeneratingAI ? "Ranking your feed…" : "Loading feed…"} />
              ) : (
                <EmptyState
                  icon="newspaper-outline"
                  title="Nothing here yet"
                  subtitle="Be the first to share something with the community."
                  ctaLabel={isApprovedProvider ? "Write an article" : undefined}
                  onCta={isApprovedProvider ? () => router.push("/(tabs)/write-article") : undefined}
                />
              )
            }
            ListFooterComponent={<AdSlotNative zoneId="feed_bottom" />}
            showsVerticalScrollIndicator={false}
            style={styles.feedList}
            contentContainerStyle={[
              styles.feedContent,
              { paddingBottom: feedPaddingBottom },
            ]}
          />
        )}

        {/* ── Floating action buttons — inside card, bottom-right ───── */}
        {isApprovedProvider && (
          <RNView
            style={[styles.fabCluster, { bottom: fabBottom }]}
            pointerEvents="box-none"
          >
            {/* Write Article */}
            <TouchableOpacity
              style={[styles.fab, { backgroundColor: C.primary }]}
              onPress={() => router.push("/(tabs)/write-article")}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Write an article"
            >
              <Ionicons name="create-outline" size={20} color="#fff" />
            </TouchableOpacity>

            {/* Create Pulse */}
            <TouchableOpacity
              style={[styles.fab, { backgroundColor: C.purple }]}
              onPress={() => router.push("/(tabs)/write-reel")}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Create a pulse"
            >
              <Ionicons name="videocam-outline" size={20} color="#fff" />
            </TouchableOpacity>
          </RNView>
        )}

        {/* ── Dev AI Debugger Floating Trigger (__DEV__ only) ── */}
        {__DEV__ && (
          <TouchableOpacity
            style={[
              styles.floatingDevBtn,
              { bottom: fabBottom },
              debugVisible && styles.floatingDevBtnActive,
            ]}
            onPress={() => setDebugVisible((v) => !v)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Toggle AI Debugger"
          >
            <Ionicons
              name={debugVisible ? "close-circle" : "bug"}
              size={16}
              color={debugVisible ? "#fff" : "#facc15"}
            />
            <Text style={[styles.floatingDevBtnText, debugVisible && styles.floatingDevBtnTextActive]}>
              {debugVisible ? "Close AI Debug" : "AI Debug"}
            </Text>
          </TouchableOpacity>
        )}

      </View>
      </View>

      {/* ── Inline paywall for gated articles ────────────────────────── */}
      <ContentPaywallSheet
        visible={paywallTarget !== null}
        contentType="article"
        contentId={paywallTarget?.articleId ?? ""}
        price={paywallTarget?.price ?? 0}
        currency={paywallTarget?.currency ?? "USD"}
        title={paywallTarget?.title ?? ""}
        creatorName={paywallTarget?.creatorName}
        onClose={() => setPaywallTarget(null)}
        onSuccess={(_paymentId) => {
          const articleId = paywallTarget?.articleId;
          setPaywallTarget(null);
          if (articleId) {
            // Access is now granted — navigate to the viewer
            router.push({
              pathname: "/(tabs)/article-viewer",
              params: { articleId },
            });
          }
        }}
      />
    </AppBackground>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Full-screen health-icon pattern background behind the feed
  patternBg: {
    flex: 1,
    width: "100%",
  },
  // Outer card fills full height, no vertical padding so the background
  // extends seamlessly behind the header
  cardContainer: {
    flex: 1,
    paddingVertical: 0,
  },
  card: {
    flex: 1,
  },

  // Header area — transparent so the pattern background shows through
  headerInner: {
    borderBottomWidth: 0,
  },

  // Feed
  feedList: {
    flex: 1,
  },
  feedContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
  },

  // FAB cluster — stacked vertically, right-aligned, above tab bar, inside card
  fabCluster: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
    gap: 10,
  },

  // Individual FAB — 44×44 circle
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },

  // AI unavailable screen
  aiUnavailableContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingBottom: 120,
    gap: 4,
  },
  aiUnavailableTitle: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },
  aiUnavailableSubtitle: {
    fontSize: 13,
    textAlign: "center",
    marginBottom: 20,
  },
  aiRetryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.blue,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginTop: 4,
  },
  aiRetryButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#fff",
  },

  // Dev AI Inspector styles (__DEV__ only)
  debugTrigger: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  debugPanel: {
    backgroundColor: "rgba(10,10,20,0.96)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(250,204,21,0.35)",
    marginHorizontal: 12,
    marginTop: 6,
    marginBottom: 8,
    padding: 10,
    maxHeight: 380,
  },
  debugTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#facc15",
  },
  debugTabRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 8,
  },
  debugTabBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  debugTabBtnActive: {
    backgroundColor: Colors.blue,
    borderColor: Colors.blue,
  },
  debugTabLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "rgba(255,255,255,0.5)",
  },
  debugTabLabelActive: {
    color: "#fff",
  },
  debugLine: {
    fontSize: 11,
    color: "rgba(255,255,255,0.65)",
    marginBottom: 2,
  },
  debugVal: {
    color: "#86efac",
    fontWeight: "600",
  },
  debugResultBox: {
    marginTop: 6,
    marginBottom: 4,
    padding: 6,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  debugButton: {
    backgroundColor: Colors.blue,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignSelf: "flex-start",
  },
  debugButtonDanger: {
    backgroundColor: "#7f1d1d",
  },
  debugButtonText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#fff",
  },
  debugItemRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)",
  },
  debugItemIndex: {
    fontSize: 10,
    fontWeight: "700",
    color: "#facc15",
    width: 22,
    paddingTop: 1,
  },
  debugItemTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 1,
  },
  debugItemMeta: {
    fontSize: 9,
    color: "rgba(255,255,255,0.45)",
  },

  // Floating Dev AI Debugger button (__DEV__ only)
  floatingDevBtn: {
    position: "absolute",
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(15, 23, 42, 0.95)",
    borderWidth: 1.5,
    borderColor: "#facc15",
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
    zIndex: 999,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 6,
  },
  floatingDevBtnActive: {
    backgroundColor: "#7f1d1d",
    borderColor: "#f87171",
  },
  floatingDevBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#facc15",
  },
  floatingDevBtnTextActive: {
    color: "#fff",
  },
});
