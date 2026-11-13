/**
 * Learn Tab
 * Course-centric content feed.
 *
 * Matches the For You tab design:
 *   - Background: ImageBackground with @/assets/images/bg.png
 *   - Header structure: TopNav (variant="feed", feedLabel="LEARN") with 3 category pills:
 *       "All content", "My Courses", "Enrolled"
 *   - Feed: ContentCard (same signature card used in for-you.tsx)
 *   - Custom empty states with responsive doctor illustrations (learnbg1, learnbg2, learnbg3)
 *
 * Gated content opens ContentPaywallSheet inline.
 * Payment auto-enrolls the user into the associated course (handled in payments.ts).
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  FlatList,
  TouchableOpacity,
  StyleSheet,
  View as RNView,
  Image,
  ImageBackground,
  Modal,
} from "react-native";
import { View, Text } from "tamagui";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useAction } from "convex/react";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { useCardInsets } from "@/components/MobileCard";
import { TopNav } from "@/components/TopNav";
import { ContentCard } from "@/components/stream/ContentCard";
import { LoadingSpinner } from "@/components/stream/LoadingSpinner";
import { ContentPaywallSheet } from "@/components/ContentPaywallSheet";
import { Colors } from "@/constants/Colors";
import { useColors } from "@/hooks/useColors";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";
import { useTabBarHeight } from "@/utils/useDeviceClass";

// ─── Assets ───────────────────────────────────────────────────────────────────
const LEARN_BG_1 = require("@/assets/images/learnbg1.png"); // Male doctor (My Courses)
const LEARN_BG_2 = require("@/assets/images/learnbg2.png"); // Female doctor (All content)
const LEARN_BG_3 = require("@/assets/images/learnbg3.png"); // Both doctors (Enrolled)

// ─── Types ────────────────────────────────────────────────────────────────────
type ViewMode = "all" | "my-courses" | "enrolled";

interface PaywallTarget {
  articleId: string;
  title: string;
  price: number;
  currency: string;
  creatorName?: string;
}

const EMPTY_STATES: Record<ViewMode, { image: any; title: string; subtitle: string }> = {
  all: {
    image: LEARN_BG_2,
    title: "No content yet",
    subtitle: "Articles and reels assigned\nto a course will appear here.",
  },
  "my-courses": {
    image: LEARN_BG_1,
    title: "No course content yet",
    subtitle: "Articles and reels assigned\nto a course will appear here.",
  },
  enrolled: {
    image: LEARN_BG_3,
    title: "No enrolled courses yet",
    subtitle: "Articles and reels assigned\nto a course will appear here.",
  },
};

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function LearnScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const C = useColors();
  const cardInsets = useCardInsets();

  const [viewMode, setViewMode] = useState<ViewMode>("all");
  const [showManageSheet, setShowManageSheet] = useState(false);
  const [paywallTarget, setPaywallTarget] = useState<PaywallTarget | null>(null);

  // ── AI feed state (same pattern as for-you.tsx) ───────────────────────────
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const [debugVisible, setDebugVisible] = useState(false);
  const [debugTab, setDebugTab] = useState<"status" | "items">("status");
  const [lastGenResult, setLastGenResult] = useState<any>(null);
  const [lastGenError, setLastGenError] = useState<string | null>(null);
  const hasTriggeredGeneration = useRef(false);

  // ── Queries ───────────────────────────────────────────────────────────────
  // AI feed (unified, course-filtered below — matches for-you.tsx)
  const aiFeedResult = useQuery(api.feedAI.listUnifiedFeedAI, { limit: 50, useAI: true });

  // Courses list for the manage sheet
  const myCourses = useQuery(api.courses.getMyCourses, { limit: 50 });

  // Current user
  const currentUser = useQuery(api.users.viewer);
  const { isApprovedProvider } = useIsApprovedProvider();

  // AI action
  const generateRecommendations = useAction(api.feedAI.generateFeedRecommendations);
  const clearFeedCache = useMutation(api.aiRecommendations.clearFeedRecommendationCache);

  // ── Unwrap AI feed (same logic as for-you.tsx) ────────────────────────────
  const aiFeedRaw = aiFeedResult as any;
  const aiFeedItems: any[] | undefined = aiFeedResult === undefined
    ? undefined
    : Array.isArray(aiFeedRaw)
      ? aiFeedRaw
      : aiFeedRaw?.items ?? [];
  const aiIsPersonalised = !Array.isArray(aiFeedRaw) && aiFeedRaw?.useAI === true;

  // ── Filter helper: keep only items that belong to a course ────────────────
  function onlyCourseContent(items: any[] | undefined): any[] {
    if (!items) return [];
    return items.filter((item) => item.courseInfo != null);
  }

  // ── Derived feed array (course-filtered) ─────────────────────────────────
  const allTabFeed = React.useMemo(() => onlyCourseContent(aiFeedItems), [aiFeedItems]);

  const isLoading = viewMode !== "all"
    ? false
    : aiFeedResult === undefined;

  // ── My Courses / Enrolled query ──────────────────────────────────────────
  const feedData = useQuery(
    api.courses.getCourseRelatedContent,
    viewMode !== "all" ? { limit: 50, viewMode } : "skip"
  );

  const otherFeedItems: any[] = React.useMemo(() => {
    if (viewMode === "all" || !feedData) return [];
    const articles = (feedData.articles ?? []).map((a: any) => ({ ...a, contentType: "article" as const }));
    const reels    = (feedData.reels    ?? []).map((r: any) => ({ ...r, contentType: "reel"    as const }));
    return [...articles, ...reels].sort((a, b) => b.createdAt - a.createdAt);
  }, [feedData, viewMode]);

  // ── On-demand AI ranking ──────────────────────────────────────────────────
  useEffect(() => {
    if (
      viewMode === "all" &&
      !aiIsPersonalised &&
      !hasTriggeredGeneration.current &&
      currentUser?._id &&
      aiFeedResult !== undefined
    ) {
      hasTriggeredGeneration.current = true;
      setIsGeneratingAI(true);
      setAiUnavailable(false);
      setLastGenResult(null);
      setLastGenError(null);
      generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ })
        .then((result) => {
          setLastGenResult(result);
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
        })
        .finally(() => setIsGeneratingAI(false));
    }
  }, [viewMode, aiIsPersonalised, currentUser?._id, aiFeedResult]);

  // ── Gated article tap handler ─────────────────────────────────────────────
  function handleGatedArticlePress(articleId: string) {
    const activeFeed = viewMode === "all"
      ? allTabFeed
      : otherFeedItems;
    const item = activeFeed.find((f) => f._id === articleId);
    if (!item) return;

    if (currentUser && (item as any).authorId === currentUser._id) {
      history.push("/(tabs)/learn");
      router.push({ pathname: "/(tabs)/article-viewer" as any, params: { articleId } });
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

  const handleArticlePress = useCallback(
    (articleId: string) => {
      history.push("/(tabs)/learn");
      router.push({ pathname: "/(tabs)/article-viewer" as any, params: { articleId } });
    },
    [router, history]
  );

  const handleReelPress = useCallback(
    (reelId: string) => {
      history.push("/(tabs)/learn");
      router.push({ pathname: "/(tabs)/reel-viewer" as any, params: { reelId } });
    },
    [router, history]
  );

  const handleManageCoursePress = useCallback(
    (courseId: string) => {
      setShowManageSheet(false);
      history.push("/(tabs)/learn");
      router.push({ pathname: "/(tabs)/edit-course" as any, params: { courseId } });
    },
    [router, history]
  );

  const renderItem = useCallback(
    ({ item }: { item: any }) => (
      <ContentCard
        item={item}
        currentUserId={currentUser?._id}
        onArticlePress={handleArticlePress}
        onPulsePress={handleReelPress}
        onGatedArticlePress={handleGatedArticlePress}
        onDeleteSuccess={() => {}}
      />
    ),
    [handleArticlePress, handleReelPress, currentUser?._id, paywallTarget]
  );

  // FAB offsets matching for-you.tsx
  const fabBottom = tabBarHeight + insets.bottom + 16;
  const feedPaddingBottom = tabBarHeight + insets.bottom + 44 + 32;

  // Active empty state configuration
  const emptyConfig = EMPTY_STATES[viewMode];

  return (
    <AppBackground>
      <View style={styles.patternBg}>
        <View style={styles.cardContainer}>
          {/* ── Sticky header chrome ── */}
          <View style={styles.headerInner}>
            <TopNav
              variant="feed"
              feedLabel="LEARN"
            />

            {/* ── View Mode Pills (All content | My Courses | Enrolled) ── */}
            <RNView style={styles.viewModeStrip}>
              <TouchableOpacity
                style={[
                  styles.viewModeTab,
                  viewMode === "all" ? styles.viewModeTabActive : styles.viewModeTabInactive,
                ]}
                onPress={() => setViewMode("all")}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: viewMode === "all" }}
              >
                <Text
                  style={[
                    styles.viewModeText,
                    viewMode === "all" ? styles.viewModeTextActive : styles.viewModeTextInactive,
                  ]}
                >
                  All content
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.viewModeTab,
                  viewMode === "my-courses" ? styles.viewModeTabActive : styles.viewModeTabInactive,
                ]}
                onPress={() => setViewMode("my-courses")}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: viewMode === "my-courses" }}
              >
                <Text
                  style={[
                    styles.viewModeText,
                    viewMode === "my-courses" ? styles.viewModeTextActive : styles.viewModeTextInactive,
                  ]}
                >
                  My Courses
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.viewModeTab,
                  viewMode === "enrolled" ? styles.viewModeTabActive : styles.viewModeTabInactive,
                ]}
                onPress={() => setViewMode("enrolled")}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: viewMode === "enrolled" }}
              >
                <Text
                  style={[
                    styles.viewModeText,
                    viewMode === "enrolled" ? styles.viewModeTextActive : styles.viewModeTextInactive,
                  ]}
                >
                  Enrolled
                </Text>
              </TouchableOpacity>
            </RNView>

            {/* ── Dev AI Inspector Panel (__DEV__ only) ── */}
            {__DEV__ && debugVisible && viewMode === "all" && (
              <RNView style={styles.debugPanel}>
                <RNView style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <Text style={styles.debugTitle}>🐛 Learn Feed Debug</Text>
                  <TouchableOpacity onPress={() => setDebugVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="close" size={16} color="rgba(255,255,255,0.6)" />
                  </TouchableOpacity>
                </RNView>

                {/* Tab Switcher */}
                <RNView style={styles.debugTabRow}>
                  {(["status", "items"] as const).map((tab) => (
                    <TouchableOpacity
                      key={tab}
                      style={[styles.debugTabBtn, debugTab === tab && styles.debugTabBtnActive]}
                      onPress={() => setDebugTab(tab)}
                    >
                      <Text style={[styles.debugTabLabel, debugTab === tab && styles.debugTabLabelActive]}>
                        {tab === "status" ? "Status" : `Course Content (${allTabFeed.length})`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </RNView>

                {/* STATUS TAB */}
                {debugTab === "status" && (
                  <RNView>
                    <Text style={styles.debugLine}>
                      aiFeedResult shape:{" "}
                      <Text style={styles.debugVal}>
                        {aiFeedResult === undefined
                          ? "⏳ loading"
                          : Array.isArray(aiFeedResult)
                            ? "array (fallback)"
                            : `object (source: ${(aiFeedResult as any)?.source})`}
                      </Text>
                    </Text>
                    <Text style={styles.debugLine}>aiIsPersonalised: <Text style={styles.debugVal}>{String(aiIsPersonalised)}</Text></Text>
                    <Text style={styles.debugLine}>isGeneratingAI: <Text style={styles.debugVal}>{String(isGeneratingAI)}</Text></Text>
                    <Text style={styles.debugLine}>aiUnavailable: <Text style={styles.debugVal}>{String(aiUnavailable)}</Text></Text>
                    <Text style={styles.debugLine}>allTabFeed (course-filtered): <Text style={styles.debugVal}>{allTabFeed.length}</Text></Text>
                    <Text style={styles.debugLine}>userId: <Text style={[styles.debugVal, { fontSize: 9 }]}>{currentUser?._id ?? "—"}</Text></Text>

                    {lastGenResult !== null && (
                      <RNView style={styles.debugResultBox}>
                        <Text style={styles.debugLine}>Last gen result:</Text>
                        <Text style={[styles.debugVal, { fontSize: 10 }]}>{JSON.stringify(lastGenResult, null, 2)}</Text>
                      </RNView>
                    )}
                    {lastGenError !== null && (
                      <RNView style={[styles.debugResultBox, { borderColor: "#f87171" }]}>
                        <Text style={[styles.debugLine, { color: "#f87171" }]}>Last gen ERROR:</Text>
                        <Text style={[styles.debugVal, { fontSize: 10, color: "#f87171" }]}>{lastGenError}</Text>
                      </RNView>
                    )}

                    <TouchableOpacity
                      style={styles.debugButton}
                      onPress={() => {
                        if (!currentUser?._id) return;
                        hasTriggeredGeneration.current = false;
                        setIsGeneratingAI(true);
                        setLastGenResult(null);
                        setLastGenError(null);
                        setAiUnavailable(false);
                        generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ })
                          .then((r) => {
                            setLastGenResult(r);
                            const apiFailureReasons = ["no_nova_key", "empty_ranker_response"];
                            if (r && r.success === false && apiFailureReasons.includes(r.reason ?? "")) {
                              setAiUnavailable(true);
                            }
                          })
                          .catch((e) => { setLastGenError(String(e)); setAiUnavailable(true); })
                          .finally(() => setIsGeneratingAI(false));
                      }}
                    >
                      <Text style={styles.debugButtonText}>{isGeneratingAI ? "⏳ Ranking…" : "⚡ Force Re-rank Now"}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.debugButton, styles.debugButtonDanger]}
                      onPress={() => {
                        if (!currentUser?._id) return;
                        setIsClearingCache(true);
                        setAiUnavailable(false);
                        setLastGenResult(null);
                        setLastGenError(null);
                        clearFeedCache()
                          .then(() => {
                            hasTriggeredGeneration.current = false;
                            setIsGeneratingAI(true);
                            return generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ });
                          })
                          .then((r) => {
                            setLastGenResult(r);
                            const apiFailureReasons = ["no_nova_key", "empty_ranker_response"];
                            if (r && r.success === false && apiFailureReasons.includes(r.reason ?? "")) {
                              setAiUnavailable(true);
                            }
                          })
                          .catch((e) => { setLastGenError(String(e)); setAiUnavailable(true); })
                          .finally(() => { setIsClearingCache(false); setIsGeneratingAI(false); });
                      }}
                    >
                      <Text style={styles.debugButtonText}>{isClearingCache ? "⏳ Clearing & Ranking…" : "🗑 Clear Cache + Re-rank"}</Text>
                    </TouchableOpacity>
                  </RNView>
                )}

                {/* ITEMS TAB */}
                {debugTab === "items" && (
                  <RNView>
                    <Text style={styles.debugLine}>
                      Raw items: {aiFeedItems?.length ?? 0} — After course filter: {allTabFeed.length}
                    </Text>
                    {allTabFeed.map((item: any, i: number) => (
                      <RNView key={item._id} style={styles.debugItemRow}>
                        <Text style={styles.debugItemIndex}>{i + 1}</Text>
                        <RNView style={{ flex: 1 }}>
                          <Text style={styles.debugItemTitle} numberOfLines={1}>
                            [{item.contentType}] {item.title || item.caption || "(no title)"}
                          </Text>
                          <Text style={styles.debugItemMeta}>id: {item._id}</Text>
                          <Text style={styles.debugItemMeta}>course: {item.courseInfo?.courseTitle ?? "—"}</Text>
                          <Text style={styles.debugItemMeta}>author: {item.author?.username ?? item.author?.name ?? item.authorId}</Text>
                        </RNView>
                      </RNView>
                    ))}
                  </RNView>
                )}
              </RNView>
            )}
          </View>

          {/* ── Content Feed ── */}
          {viewMode === "all" ? (
            /* ── ALL TAB: unified feed, course-filtered ── */
            aiUnavailable && !aiIsPersonalised ? (
              <RNView style={styles.aiUnavailableContainer}>
                <Ionicons name="cloud-offline-outline" size={48} color={C.textMuted} style={{ marginBottom: 16 }} />
                <Text style={[styles.aiUnavailableTitle, { color: C.textPrimary }]}>AI is currently not available</Text>
                <Text style={[styles.aiUnavailableSubtitle, { color: C.textMuted }]}>Please try again later</Text>
                <TouchableOpacity
                  style={[styles.aiRetryButton, { backgroundColor: C.blue }]}
                  onPress={() => {
                    if (!currentUser?._id) return;
                    hasTriggeredGeneration.current = false;
                    setAiUnavailable(false);
                    setIsGeneratingAI(true);
                    generateRecommendations({ userId: currentUser._id as any, isDev: __DEV__ })
                      .then((r) => {
                        const dataOnlyReasons = ["no_profile", "no_content"];
                        if (r && r.success === false && !dataOnlyReasons.includes(r.reason ?? "")) {
                          setAiUnavailable(true);
                        } else if (r && r.success === true) {
                          setAiUnavailable(false);
                        }
                      })
                      .catch(() => setAiUnavailable(true))
                      .finally(() => setIsGeneratingAI(false));
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="refresh-outline" size={15} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.aiRetryButtonText}>Try again</Text>
                </TouchableOpacity>
              </RNView>
            ) : isLoading ? (
              <LoadingSpinner label={isGeneratingAI ? "AI is ranking your feed…" : "Loading feed…"} />
            ) : (
              <FlatList
                data={allTabFeed}
                keyExtractor={(item) => item._id}
                renderItem={renderItem}
                style={styles.feedList}
                contentContainerStyle={[
                  styles.feedContent,
                  { paddingBottom: feedPaddingBottom },
                  allTabFeed.length === 0 && styles.emptyFeedContent,
                ]}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  <RNView style={styles.emptyContainer}>
                    <Image
                      source={emptyConfig.image}
                      style={styles.emptyDoctorImage}
                      resizeMode="contain"
                    />
                    <Text style={styles.emptyTitle}>{emptyConfig.title}</Text>
                    <Text style={styles.emptySubtitle}>{emptyConfig.subtitle}</Text>
                  </RNView>
                }
              />
            )
          ) : (
            /* ── MY COURSES / ENROLLED TABS ── */
            feedData === undefined ? (
              <LoadingSpinner label="Loading content…" />
            ) : (
              <FlatList
                data={otherFeedItems}
                keyExtractor={(item) => item._id}
                renderItem={renderItem}
                style={styles.feedList}
                contentContainerStyle={[
                  styles.feedContent,
                  { paddingBottom: feedPaddingBottom },
                  otherFeedItems.length === 0 && styles.emptyFeedContent,
                ]}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  <RNView style={styles.emptyContainer}>
                    <Image
                      source={emptyConfig.image}
                      style={styles.emptyDoctorImage}
                      resizeMode="contain"
                    />
                    <Text style={styles.emptyTitle}>{emptyConfig.title}</Text>
                    <Text style={styles.emptySubtitle}>{emptyConfig.subtitle}</Text>
                  </RNView>
                }
              />
            )
          )}

          {/* ── Floating Action Buttons (Inside card, bottom-right) ── */}
          {isApprovedProvider && (
            <RNView
              style={[styles.fabCluster, { bottom: fabBottom }]}
              pointerEvents="box-none"
            >
              {/* Manage Courses */}
              <TouchableOpacity
                style={[styles.fab, { backgroundColor: C.palette.green }]}
                onPress={() => setShowManageSheet(true)}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Manage courses"
              >
                <Ionicons name="settings-outline" size={20} color="#fff" />
              </TouchableOpacity>

              {/* Create Course */}
              <TouchableOpacity
                style={[styles.fab, { backgroundColor: C.palette.blue }]}
                onPress={() => {
                  history.push("/(tabs)/learn");
                  router.push("/(tabs)/create-course" as any);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Create a course"
              >
                <Ionicons name="school-outline" size={20} color="#fff" />
              </TouchableOpacity>

              {/* Write Article */}
              <TouchableOpacity
                style={[styles.fab, { backgroundColor: C.primary }]}
                onPress={() => {
                  history.push("/(tabs)/learn");
                  router.push("/(tabs)/write-article" as any);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Write an article"
              >
                <Ionicons name="create-outline" size={20} color="#fff" />
              </TouchableOpacity>

              {/* Create Pulse */}
              <TouchableOpacity
                style={[styles.fab, { backgroundColor: C.palette.purple }]}
                onPress={() => {
                  history.push("/(tabs)/learn");
                  router.push("/(tabs)/write-reel" as any);
                }}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Create a pulse"
              >
                <Ionicons name="videocam-outline" size={20} color="#fff" />
              </TouchableOpacity>
            </RNView>
          )}

          {/* ── Dev AI Debugger Floating Trigger (__DEV__ only) ── */}
          {__DEV__ && viewMode === "all" && (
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
                {debugVisible ? "Close Debug" : "AI Debug"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Manage Courses Bottom Sheet ── */}
      <ManageCoursesSheet
        visible={showManageSheet}
        courses={myCourses ?? []}
        isApprovedProvider={isApprovedProvider}
        onClose={() => setShowManageSheet(false)}
        onCreateCourse={() => {
          setShowManageSheet(false);
          history.push("/(tabs)/learn");
          router.push("/(tabs)/create-course" as any);
        }}
        onCoursePress={handleManageCoursePress}
        cardLeft={cardInsets.left}
        cardRight={cardInsets.right}
      />

      {/* ── Inline paywall for gated content ── */}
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
            history.push("/(tabs)/learn");
            router.push({ pathname: "/(tabs)/article-viewer" as any, params: { articleId } });
          }
        }}
      />
    </AppBackground>
  );
}

// ─── Manage Courses Sheet ─────────────────────────────────────────────────────
interface ManageCoursesSheetProps {
  visible: boolean;
  courses: any[];
  isApprovedProvider?: boolean;
  onClose: () => void;
  onCreateCourse: () => void;
  onCoursePress: (courseId: string) => void;
  cardLeft?: number;
  cardRight?: number;
}

function ManageCoursesSheet({
  visible,
  courses,
  isApprovedProvider = true,
  onClose,
  onCreateCourse,
  onCoursePress,
  cardLeft = 0,
  cardRight = 0,
}: ManageCoursesSheetProps) {
  const C = useColors();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.sheetOverlay}
        activeOpacity={1}
        onPress={onClose}
      />
      <View style={[styles.sheet, { left: cardLeft, right: cardRight, backgroundColor: C.surface, borderColor: C.redBorder }]}>
        {/* Sheet handle */}
        <View style={[styles.sheetHandle, { backgroundColor: C.borderDefault }]} />

        <View style={[styles.sheetHeader, { borderBottomColor: C.borderSubtle }]}>
          <Text style={[styles.sheetTitle, { color: C.textPrimary }]}>My Courses</Text>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color={C.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Create Course row */}
        {isApprovedProvider && (
          <TouchableOpacity
            style={[styles.createCourseRow, { borderBottomColor: C.borderSubtle }]}
            onPress={onCreateCourse}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Create new course"
          >
            <View style={[styles.createCourseIcon, { backgroundColor: C.blueSurface, borderColor: C.blueBorder }]}>
              <Ionicons name="add" size={20} color={C.palette.blue} />
            </View>
            <Text style={[styles.createCourseText, { color: C.palette.blue }]}>+ Create New Course</Text>
          </TouchableOpacity>
        )}

        {/* Course list */}
        <FlatList
          data={courses}
          keyExtractor={(c) => c._id}
          style={styles.sheetList}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.sheetEmpty}>
              <Text style={[styles.sheetEmptyText, { color: C.textMuted }]}>No courses yet. Create your first one!</Text>
            </View>
          }
          renderItem={({ item: course }) => (
            <TouchableOpacity
              style={[styles.courseRow, { borderBottomColor: C.borderSubtle }]}
              onPress={() => onCoursePress(course._id)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Edit course: ${course.title}`}
            >
              <View style={styles.courseRowInfo}>
                <Text style={[styles.courseRowTitle, { color: C.textPrimary }]} numberOfLines={1}>
                  {course.title}
                </Text>
                <View style={styles.courseRowMeta}>
                  <View
                    style={[
                      styles.statusBadge,
                      course.isPublished
                        ? { backgroundColor: C.statusSuccessBg, borderWidth: 1, borderColor: C.greenBorder }
                        : { backgroundColor: C.bgElevated, borderWidth: 1, borderColor: C.borderDefault },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: course.isPublished ? C.statusSuccess : C.textMuted },
                      ]}
                    >
                      {course.isPublished ? "Published" : "Draft"}
                    </Text>
                  </View>
                  <Text style={[styles.courseRowStat, { color: C.textMuted }]}>
                    {course.contentCount ?? 0} items
                  </Text>
                  {(course.enrollmentCount ?? 0) > 0 && (
                    <Text style={[styles.courseRowStat, { color: C.textMuted }]}>
                      {course.enrollmentCount} enrolled
                    </Text>
                  )}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={C.textMuted} />
            </TouchableOpacity>
          )}
        />
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  patternBg: {
    flex: 1,
    width: "100%",
  },
  cardContainer: {
    flex: 1,
    paddingVertical: 0,
  },
  card: {
    flex: 1,
  },

  // Header area
  headerInner: {
    borderBottomWidth: 0,
  },

  // View mode strip (3 tabs)
  viewModeStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
  },
  viewModeTab: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  viewModeTabActive: {
    backgroundColor: "#FFFFFF",
  },
  viewModeTabInactive: {
    backgroundColor: "#559EFD",
  },
  viewModeText: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  viewModeTextActive: {
    color: "#0B2253",
    fontWeight: "700",
  },
  viewModeTextInactive: {
    color: "#0B2253",
    fontWeight: "600",
  },

  // Feed list
  feedList: {
    flex: 1,
  },
  feedContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  emptyFeedContent: {
    flexGrow: 1,
    justifyContent: "center",
  },

  // Empty State with doctor illustrations
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
  },
  emptyDoctorImage: {
    width: "100%",
    maxWidth: 320,
    height: 320,
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  emptySubtitle: {
    fontSize: 15,
    fontWeight: "400",
    color: "rgba(255, 255, 255, 0.85)",
    textAlign: "center",
    lineHeight: 22,
  },

  // FAB cluster — stacked vertically, right-aligned, above tab bar, inside card
  fabCluster: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
    gap: 10,
  },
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

  // Dev AI Debugger Floating button (__DEV__ only)
  floatingDevBtn: {
    position: "absolute",
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(15, 23, 42, 0.88)",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(250, 204, 21, 0.4)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 99,
  },
  floatingDevBtnActive: {
    backgroundColor: "rgba(239, 68, 68, 0.9)",
    borderColor: "#ef4444",
  },
  floatingDevBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#facc15",
  },
  floatingDevBtnTextActive: {
    color: "#fff",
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

  // Debug panel — dev only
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
    overflow: "scroll" as any,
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
    backgroundColor: "#3B82F6",
    borderColor: "#3B82F6",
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
    color: "rgba(255,255,255,0.55)",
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
    borderColor: "#86efac",
    backgroundColor: "rgba(134,239,172,0.05)",
  },
  debugButton: {
    marginTop: 8,
    backgroundColor: "#3B82F6",
    borderRadius: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    alignSelf: "flex-start",
  },
  debugButtonDanger: {
    backgroundColor: "#7f1d1d",
  },
  debugButtonText: {
    fontSize: 12,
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
    width: 18,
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
    color: "rgba(255,255,255,0.4)",
  },

  // Manage sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingBottom: 40,
    maxHeight: "75%",
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 8,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  sheetList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sheetEmpty: {
    paddingVertical: 32,
    alignItems: "center",
  },
  sheetEmptyText: {
    fontSize: 14,
    textAlign: "center",
  },

  // Create course row
  createCourseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  createCourseIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  createCourseText: {
    fontSize: 15,
    fontWeight: "600",
  },

  // Course row in sheet
  courseRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  courseRowInfo: {
    flex: 1,
    gap: 5,
  },
  courseRowTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  courseRowMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 20,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  courseRowStat: {
    fontSize: 11,
  },
});
