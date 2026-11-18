/**
 * Circle Tab — Community Circles Hub
 *
 * Implements the 4-phase user workflow:
 * 1. Initial Hub View: Two primary buttons: "My Circles" & "Discover Circles".
 * 2. Discover Categories Step (Image 1): Multi-select category screen with stacked rectangular cards.
 * 3. Discover Circles Listing (Image 2): Results feed with horizontal colored category filter pills.
 * 4. My Circles View: Shows ONLY circles the user has joined, also filtered by categories.
 */

import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Image,
  ImageBackground,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useColors } from "@/hooks/useColors";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { CircleDiscoverCard } from "@/components/stream/CircleDiscoverCard";
import { MyCirclesRow } from "@/components/stream/MyCirclesRow";
import { getContrastTextColor } from "@/components/CategoryMultiSelect";

type ViewMode = "hub" | "discover-categories" | "discover-listing" | "my-circles";

// Fallback baseline medical categories matching design
const FALLBACK_CATEGORIES = [
  { name: "General Health", color: "#00E600", description: "Primary care, health checklists & checkups" },
  { name: "Men's Health", color: "#559EFD", description: "Male wellness, prostate care, fitness & mental health" },
  { name: "Women's Health", color: "#FFB800", description: "Reproductive care, prenatal health & menopause" },
  { name: "Kids Health", color: "#D60A1D", description: "Pediatrics, childhood growth & immunization" },
  { name: "Heart Check-up | Chest Pain", color: "#EF4444", description: "Palpitations | Blood Pressure, Heart Rhythm & Risk" },
  { name: "Mental & Emotional Wellness", color: "#8B5CF6", description: "Anxiety, depression, psychological therapy & peer support" },
  { name: "Food & Nutrition", color: "#10B981", description: "Dietary habits, clinical nutrition & metabolic control" },
  { name: "Sexual & Reproductive Health", color: "#EC4899", description: "Safe health practices, family planning & STI care" },
];

export default function CircleScreen() {
  const router = useRouter();
  const { initialView } = useLocalSearchParams<{ initialView?: string }>();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const C = useColors();

  // ── Navigation & View State ────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<ViewMode>("hub");

  useEffect(() => {
    if (
      initialView === "hub" ||
      initialView === "discover-categories" ||
      initialView === "discover-listing" ||
      initialView === "my-circles"
    ) {
      setViewMode(initialView);
    }
  }, [initialView]);

  // Selected categories from the multi-select screen (Image 1)
  const [selectedDiscoverCategories, setSelectedDiscoverCategories] = useState<string[]>([]);
  // Active inline filter pill in discover listing (Image 2)
  const [activeInlineCategory, setActiveInlineCategory] = useState<string | null>(null);

  // Active filter for My Circles view
  const [selectedMyCategory, setSelectedMyCategory] = useState<string | null>(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // ── Data Queries ───────────────────────────────────────────────────────────
  const dbCategories = useQuery((api as any).categories.listCategories, { activeOnly: true });

  const categories = useMemo(() => {
    if (dbCategories && dbCategories.length > 0) {
      return dbCategories;
    }
    return FALLBACK_CATEGORIES;
  }, [dbCategories]);

  // Categories to pass to getPublicCircles:
  // If active inline category pill is selected, filter by that.
  // Otherwise filter by user's multi-selected categories.
  const queryCategories = useMemo(() => {
    if (activeInlineCategory) return [activeInlineCategory];
    if (selectedDiscoverCategories.length > 0) return selectedDiscoverCategories;
    return undefined;
  }, [activeInlineCategory, selectedDiscoverCategories]);

  // In Discover Listing, show ONLY 'All' and the specific categories chosen by user
  const discoverListingCategories = useMemo(() => {
    if (selectedDiscoverCategories.length > 0) {
      return categories.filter((cat: any) =>
        selectedDiscoverCategories.some(
          (sc) => sc.toLowerCase() === cat.name.toLowerCase()
        )
      );
    }
    return categories;
  }, [categories, selectedDiscoverCategories]);

  const publicCirclesResult = useQuery(
    api.circles.getPublicCircles,
    viewMode === "discover-listing"
      ? {
          limit: 40,
          categories: queryCategories,
          searchTerm: debouncedSearch.trim() || undefined,
        }
      : "skip"
  );

  const myCircles = useQuery(
    api.circles.getMyCircles,
    {
      categories: selectedMyCategory ? [selectedMyCategory] : undefined,
    }
  );

  const joinedCircles = useMemo(() => {
    return ((myCircles as any[]) ?? []).filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [myCircles]);

  const rawBrowseCircles = publicCirclesResult?.circles ?? [];
  const isLoadingBrowse = viewMode === "discover-listing" && publicCirclesResult === undefined;
  const isLoadingMy = myCircles === undefined;

  const joinedCount = joinedCircles.length;

  // FAB and padding positioning
  const fabBottom = tabBarHeight + insets.bottom + 16;
  const listPaddingBottom = tabBarHeight + insets.bottom + 48;

  // ── Navigation Handlers ────────────────────────────────────────────────────
  const handleCirclePress = useCallback(
    (circleId: string) => {
      router.push({
        pathname: "/(tabs)/circle-detail",
        params: { circleId },
      } as any);
    },
    [router]
  );

  const toggleDiscoverCategory = (catName: string) => {
    setSelectedDiscoverCategories((prev) => {
      const exists = prev.some((c) => c.toLowerCase() === catName.toLowerCase());
      if (exists) {
        return prev.filter((c) => c.toLowerCase() !== catName.toLowerCase());
      } else {
        return [...prev, catName];
      }
    });
  };

  const handleProceedToDiscoverListing = () => {
    setActiveInlineCategory(null);
    setViewMode("discover-listing");
  };

  return (
    <AppBackground>
      <View style={styles.patternBg}>
        {/* Blue overlay specifically for My Circles per design */}
        {viewMode === "my-circles" && (
          <View style={styles.myCirclesBlueOverlay} pointerEvents="none" />
        )}
        <View style={styles.cardContainer}>
          {/* ── Fixed TopNav ──────────────────────────────────────────────── */}
          <View style={styles.headerInner}>
            <TopNav variant="feed" feedLabel="CIRCLES" />
          </View>

          {/* ══════════════════════════════════════════════════════════════════
              VIEW 1: HUB VIEW (Two Primary Buttons: "My Circles" & "Discover Circles")
          ══════════════════════════════════════════════════════════════════ */}
          {viewMode === "hub" && (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={[styles.hubContent, { paddingBottom: listPaddingBottom }]}
              showsVerticalScrollIndicator={false}
            >
              {/* Hero Banner */}
              <View style={styles.hubHero}>
                <View style={styles.hubBadge}>
                  <Ionicons name="people-circle" size={16} color="#00E600" />
                  <Text style={styles.hubBadgeText}>COMMUNITY HUBS</Text>
                </View>
                <Text style={styles.hubTitle}>Ambrosia Circles</Text>
                <Text style={styles.hubSubtitle}>
                  Join conversations, learn from verified healthcare experts, and be healthier together.
                </Text>
              </View>

              {/* ── The 2 Primary Action Cards ── */}
              <View style={styles.hubButtonsContainer}>
                {/* 1. Discover Circles Button */}
                <TouchableOpacity
                  style={[styles.primaryActionCard, styles.discoverActionCard]}
                  onPress={() => setViewMode("discover-categories")}
                  activeOpacity={0.88}
                >
                  <LinearGradient
                    colors={["rgba(0, 230, 0, 0.16)", "rgba(11, 34, 83, 0.90)"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardGradient}
                  >
                    <View style={styles.actionCardLeft}>
                      <View style={[styles.actionIconWrap, { backgroundColor: "rgba(0, 230, 0, 0.22)" }]}>
                        <Ionicons name="compass" size={26} color="#00E600" />
                      </View>
                      <View style={styles.actionTextWrap}>
                        <Text style={styles.actionCardTitle}>Discover Circles</Text>
                        <Text style={styles.actionCardDesc}>
                          Explore health categories & join new healthcare communities
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.actionArrowWrap, { backgroundColor: "#00E600" }]}>
                      <Ionicons name="arrow-forward" size={18} color="#0B2253" />
                    </View>
                  </LinearGradient>
                </TouchableOpacity>

                {/* 2. My Circles Button */}
                <TouchableOpacity
                  style={[styles.primaryActionCard, styles.myCirclesActionCard]}
                  onPress={() => setViewMode("my-circles")}
                  activeOpacity={0.88}
                >
                  <LinearGradient
                    colors={["rgba(85, 158, 253, 0.16)", "rgba(11, 34, 83, 0.90)"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardGradient}
                  >
                    <View style={styles.actionCardLeft}>
                      <View style={[styles.actionIconWrap, { backgroundColor: "rgba(85, 158, 253, 0.22)" }]}>
                        <Ionicons name="chatbubbles" size={24} color="#559EFD" />
                      </View>
                      <View style={styles.actionTextWrap}>
                        <View style={styles.myTitleRow}>
                          <Text style={styles.actionCardTitle}>My Circles</Text>
                          {joinedCount > 0 && (
                            <View style={styles.countBadge}>
                              <Text style={styles.countBadgeText}>{joinedCount}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.actionCardDesc}>
                          View and participate in circles you have already joined
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.actionArrowWrap, { backgroundColor: "#559EFD" }]}>
                      <Ionicons name="arrow-forward" size={18} color="#0B2253" />
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              {/* Tagline / Value Proposition */}
              <View style={styles.valuePropsWrap}>
                <View style={styles.propItem}>
                  <Ionicons name="shield-checkmark" size={18} color="#00E600" />
                  <Text style={styles.propText}>Verified medical practitioners & creators</Text>
                </View>
                <View style={styles.propItem}>
                  <Ionicons name="lock-closed" size={18} color="#559EFD" />
                  <Text style={styles.propText}>Safe peer discussions & curated content</Text>
                </View>
                <View style={styles.propItem}>
                  <Ionicons name="videocam" size={18} color="#FFB800" />
                  <Text style={styles.propText}>Live streaming sessions & exclusive pulses</Text>
                </View>
              </View>
            </ScrollView>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              VIEW 2: DISCOVER STEP 1 — MULTI-SELECT CATEGORIES SCREEN (Image 1)
          ══════════════════════════════════════════════════════════════════ */}
          {viewMode === "discover-categories" && (
            <View style={styles.flex1}>
              {/* Back to Hub Header */}
              <View style={styles.subScreenHeader}>
                <TouchableOpacity
                  style={styles.backBtn}
                  onPress={() => setViewMode("hub")}
                  activeOpacity={0.7}
                >
                  <Ionicons name="arrow-back" size={20} color="#559EFD" />
                  <Text style={styles.backBtnText}>Hub</Text>
                </TouchableOpacity>
                <Text style={styles.subScreenTitle}>Explore Topics</Text>
                <View style={{ width: 60 }} />
              </View>

              {/* Instruction Banner */}
              <View style={styles.selectIntroWrap}>
                <Text style={styles.selectIntroTitle}>What health topics interest you?</Text>
                <Text style={styles.selectIntroSub}>
                  Select one or more categories below to customize your circle discovery:
                </Text>
              </View>

              {/* Categories Stacked Option Rows (Image 1) */}
              <ScrollView
                style={styles.flex1}
                contentContainerStyle={styles.categoryCardsList}
                showsVerticalScrollIndicator={false}
              >
                {categories.map((cat: any) => {
                  const isSelected = selectedDiscoverCategories.some(
                    (c) => c.toLowerCase() === cat.name.toLowerCase()
                  );
                  const catColor = cat.color || "#559EFD";
                  const textColor = isSelected
                    ? getContrastTextColor(catColor)
                    : "#FFFFFF";

                  return (
                    <TouchableOpacity
                      key={cat._id || cat.name}
                      style={[
                        styles.image1CategoryCard,
                        isSelected
                          ? {
                              backgroundColor: catColor,
                              borderColor: catColor,
                              transform: [{ scale: 1.01 }],
                            }
                          : {
                              backgroundColor: "rgba(85, 158, 253, 0.15)",
                              borderColor: "rgba(85, 158, 253, 0.40)",
                            },
                      ]}
                      onPress={() => toggleDiscoverCategory(cat.name)}
                      activeOpacity={0.82}
                    >
                      <View style={styles.catCardLeft}>
                        {/* Dot indicator */}
                        <View
                          style={[
                            styles.catCardDot,
                            { backgroundColor: isSelected ? textColor : catColor },
                          ]}
                        />
                        <View style={styles.catCardTextGroup}>
                          <Text
                            style={[
                              styles.catCardName,
                              { color: isSelected ? textColor : "#FFFFFF" },
                            ]}
                          >
                            {cat.name}
                          </Text>
                          {cat.description ? (
                            <Text
                              style={[
                                styles.catCardDesc,
                                { color: isSelected ? textColor : "rgba(255, 255, 255, 0.70)" },
                              ]}
                              numberOfLines={1}
                            >
                              {cat.description}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      {/* Right selection check + Arrow (Image 1 style) */}
                      <View style={styles.catCardRight}>
                        {isSelected && (
                          <Ionicons
                            name="checkmark-circle"
                            size={20}
                            color={textColor}
                            style={styles.selectedCheckIcon}
                          />
                        )}
                        <Ionicons
                          name="arrow-forward"
                          size={20}
                          color={isSelected ? textColor : "#559EFD"}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Bottom Sticky Action Button (positioned cleanly above bottom tab bar) */}
              <View style={[styles.bottomStickyBar, { paddingBottom: tabBarHeight + insets.bottom + 12 }]}>
                <TouchableOpacity
                  style={styles.explorePrimaryBtn}
                  onPress={handleProceedToDiscoverListing}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={["#00E600", "#07501C"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={styles.exploreGradient}
                  >
                    <Text style={styles.exploreBtnTitle}>
                      {selectedDiscoverCategories.length > 0
                        ? `Explore Circles (${selectedDiscoverCategories.length} selected)`
                        : "Explore All Circles"}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              VIEW 3: DISCOVER LISTING (Results with Image 2 Category Filter Bar)
          ══════════════════════════════════════════════════════════════════ */}
          {viewMode === "discover-listing" && (
            <View style={styles.flex1}>
              {/* Back to Categories + Search Bar */}
              <View style={styles.listingTopBar}>
                <TouchableOpacity
                  style={styles.filterBackBtn}
                  onPress={() => setViewMode("discover-categories")}
                  activeOpacity={0.7}
                >
                  <Ionicons name="options-outline" size={16} color="#559EFD" />
                  <Text style={styles.filterBackText}>
                    Categories ({selectedDiscoverCategories.length || "All"})
                  </Text>
                </TouchableOpacity>

                <View style={styles.searchBarWrap}>
                  <Ionicons name="search" size={14} color="#8A9BB8" style={styles.searchIcon} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search circles & topics..."
                    placeholderTextColor="#8A9BB8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    returnKeyType="search"
                    autoCapitalize="none"
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery("")}>
                      <Ionicons name="close-circle" size={16} color="#8A9BB8" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Category Filter Pills (Image 2) */}
              <View style={styles.image2FilterSection}>
                <Text style={styles.filterHeaderLabel}>Categories</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterPillsScroll}
                >
                  {/* All Pill */}
                  <TouchableOpacity
                    style={[
                      styles.image2Pill,
                      {
                        backgroundColor: !activeInlineCategory ? "#FFFFFF" : "rgba(85, 158, 253, 0.2)",
                        borderColor: !activeInlineCategory ? "#FFFFFF" : "#559EFD",
                      },
                    ]}
                    onPress={() => setActiveInlineCategory(null)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.image2PillText,
                        { color: !activeInlineCategory ? "#0B2253" : "#FFFFFF" },
                      ]}
                    >
                      All
                    </Text>
                  </TouchableOpacity>

                  {/* Dynamic Category Pills — Only chosen categories */}
                  {discoverListingCategories.map((cat: any) => {
                    const isSelected = activeInlineCategory?.toLowerCase() === cat.name.toLowerCase();
                    const catColor = cat.color || "#559EFD";
                    const textColor = getContrastTextColor(catColor);

                    return (
                      <TouchableOpacity
                        key={cat._id || cat.name}
                        style={[
                          styles.image2Pill,
                          {
                            backgroundColor: catColor,
                            borderColor: isSelected ? "#FFFFFF" : catColor,
                            borderWidth: isSelected ? 2 : 1,
                            transform: [{ scale: isSelected ? 1.05 : 1 }],
                          },
                        ]}
                        onPress={() =>
                          setActiveInlineCategory((prev) =>
                            prev?.toLowerCase() === cat.name.toLowerCase() ? null : cat.name
                          )
                        }
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.image2PillText, { color: textColor }]}>
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Circles Listing Feed */}
              <FlatList
                data={rawBrowseCircles}
                renderItem={({ item }) => (
                  <CircleDiscoverCard
                    circle={item}
                    onPress={() => handleCirclePress(item._id)}
                    onExplore={() => handleCirclePress(item._id)}
                  />
                )}
                keyExtractor={(item) => item._id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: listPaddingBottom, paddingTop: 10 }}
                ListEmptyComponent={
                  isLoadingBrowse ? (
                    <View style={styles.loadingWrap}>
                      <ActivityIndicator color="#00E600" size="large" />
                      <Text style={styles.loadingText}>Loading circles...</Text>
                    </View>
                  ) : (
                    <View style={styles.emptyWrap}>
                      <Image
                        source={require("@/assets/images/circle2.png")}
                        style={styles.emptyIllustration}
                        resizeMode="contain"
                      />
                      <Text style={styles.emptyTitle}>No circles found</Text>
                      <Text style={styles.emptySubtitle}>
                        {debouncedSearch
                          ? `No circles matched "${debouncedSearch}".`
                          : "No circles available in this category yet. Be the first to start one!"}
                      </Text>
                      <TouchableOpacity
                        style={styles.emptyResetBtn}
                        onPress={() => {
                          setActiveInlineCategory(null);
                          setSelectedDiscoverCategories([]);
                          setSearchQuery("");
                        }}
                      >
                        <Text style={styles.emptyResetBtnText}>Reset Filters</Text>
                      </TouchableOpacity>
                    </View>
                  )
                }
              />
            </View>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              VIEW 4: MY CIRCLES (ONLY JOINED CIRCLES)
          ══════════════════════════════════════════════════════════════════ */}
          {viewMode === "my-circles" && (
            <View style={styles.flex1}>
              {/* Back to Hub Header */}
              <View style={styles.subScreenHeader}>
                <TouchableOpacity
                  style={styles.backBtn}
                  onPress={() => setViewMode("hub")}
                  activeOpacity={0.7}
                >
                  <Ionicons name="arrow-back" size={20} color="#559EFD" />
                  <Text style={styles.backBtnText}>Hub</Text>
                </TouchableOpacity>
                <Text style={styles.subScreenTitle}>My Circles ({joinedCount})</Text>
                <View style={{ width: 60 }} />
              </View>

              {/* Category Filter Pills for My Circles (Image 2 style) */}
              <View style={styles.image2FilterSection}>
                <Text style={styles.filterHeaderLabel}>Filter by Category</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterPillsScroll}
                >
                  <TouchableOpacity
                    style={[
                      styles.image2Pill,
                      {
                        backgroundColor: !selectedMyCategory ? "#FFFFFF" : "rgba(85, 158, 253, 0.2)",
                        borderColor: !selectedMyCategory ? "#FFFFFF" : "#559EFD",
                      },
                    ]}
                    onPress={() => setSelectedMyCategory(null)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.image2PillText,
                        { color: !selectedMyCategory ? "#0B2253" : "#FFFFFF" },
                      ]}
                    >
                      All Joined
                    </Text>
                  </TouchableOpacity>

                  {categories.map((cat: any) => {
                    const isSelected = selectedMyCategory?.toLowerCase() === cat.name.toLowerCase();
                    const catColor = cat.color || "#559EFD";
                    const textColor = getContrastTextColor(catColor);

                    return (
                      <TouchableOpacity
                        key={cat._id || cat.name}
                        style={[
                          styles.image2Pill,
                          {
                            backgroundColor: catColor,
                            borderColor: isSelected ? "#FFFFFF" : catColor,
                            borderWidth: isSelected ? 2 : 1,
                          },
                        ]}
                        onPress={() =>
                          setSelectedMyCategory((prev) =>
                            prev?.toLowerCase() === cat.name.toLowerCase() ? null : cat.name
                          )
                        }
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.image2PillText, { color: textColor }]}>
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Joined Circles Listing */}
              <FlatList
                data={joinedCircles}
                renderItem={({ item }: { item: any }) => (
                  <MyCirclesRow
                    circle={item}
                    onPress={() => {
                      if (item.isConsultationCircle || item.isReferralCircle) {
                        router.push({
                          pathname: "/(tabs)/circle-chat",
                          params: { circleId: item._id },
                        } as any);
                      } else {
                        router.push({
                          pathname: "/(tabs)/circle-detail",
                          params: { circleId: item._id },
                        } as any);
                      }
                    }}
                  />
                )}
                keyExtractor={(item: any) => item._id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: listPaddingBottom, paddingTop: 10 }}
                ListEmptyComponent={
                  isLoadingMy ? (
                    <View style={styles.loadingWrap}>
                      <ActivityIndicator color="#559EFD" size="large" />
                      <Text style={styles.loadingText}>Loading your circles...</Text>
                    </View>
                  ) : (
                    <View style={styles.emptyWrap}>
                      <Image
                        source={require("@/assets/images/circle2.png")}
                        style={styles.emptyIllustration}
                        resizeMode="contain"
                      />
                      <Text style={styles.emptyTitle}>No joined circles yet</Text>
                      <Text style={styles.emptySubtitle}>
                        You haven't joined any circles in this category. Browse categories to discover communities that interest you!
                      </Text>
                      <TouchableOpacity
                        style={styles.discoverFromMyBtn}
                        onPress={() => setViewMode("discover-categories")}
                        activeOpacity={0.85}
                      >
                        <LinearGradient
                          colors={["#00E600", "#07501C"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 0, y: 1 }}
                          style={styles.discoverFromMyGradient}
                        >
                          <Ionicons name="compass-outline" size={18} color="#FFFFFF" />
                          <Text style={styles.discoverFromMyBtnText}>Discover Circles</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  )
                }
              />
            </View>
          )}

          {/* ── Floating Create Circle Button (hidden on category selection) ─────────────────────────────── */}
          {viewMode !== "discover-categories" && (
            <TouchableOpacity
              style={[styles.fab, { bottom: fabBottom }]}
              onPress={() => router.push("/(tabs)/create-circle")}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Create Circle"
            >
              <LinearGradient
                colors={["#00E600", "#07501C"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.fabGradient}
              >
                <Ionicons name="add" size={26} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  patternBg: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  myCirclesBlueOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(14, 41, 100, 0.88)", // #0E2964 brand blue overlay specifically for My Circles view
    zIndex: 0,
  },
  cardContainer: {
    flex: 1,
    backgroundColor: "transparent",
  },
  card: {
    flex: 1,
    backgroundColor: "transparent",
  },
  headerInner: {
    backgroundColor: "transparent",
    zIndex: 10,
  },

  // ── Hub View Styles ──
  hubContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  hubHero: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 8,
  },
  hubBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0, 230, 0, 0.12)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 10,
  },
  hubBadgeText: {
    color: "#00E600",
    fontSize: 11,
    fontWeight: "700",
    fontFamily: "Roboto",
    letterSpacing: 0.5,
  },
  hubTitle: {
    fontSize: 26,
    fontWeight: "700",
    color: "#FFFFFF",
    fontFamily: "Roboto",
    textAlign: "center",
  },
  hubSubtitle: {
    fontSize: 13,
    color: "#8A9BB8",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
    fontFamily: "Roboto",
    maxWidth: 320,
  },
  hubButtonsContainer: {
    gap: 16,
    marginVertical: 14,
  },
  primaryActionCard: {
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1.5,
  },
  discoverActionCard: {
    borderColor: "rgba(0, 230, 0, 0.45)",
  },
  myCirclesActionCard: {
    borderColor: "rgba(85, 158, 253, 0.45)",
  },
  cardGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 18,
  },
  actionCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 14,
  },
  actionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTextWrap: {
    flex: 1,
  },
  actionCardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    fontFamily: "Roboto",
  },
  myTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  countBadge: {
    backgroundColor: "#559EFD",
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 12,
  },
  countBadgeText: {
    color: "#0B2253",
    fontSize: 11,
    fontWeight: "700",
    fontFamily: "Roboto",
  },
  actionCardDesc: {
    fontSize: 12,
    color: "#8A9BB8",
    marginTop: 3,
    fontFamily: "Roboto",
    lineHeight: 16,
  },
  actionArrowWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  valuePropsWrap: {
    marginTop: 20,
    backgroundColor: "rgba(11, 34, 83, 0.45)",
    borderRadius: 14,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.2)",
  },
  propItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  propText: {
    fontSize: 12,
    color: "#CBD5E1",
    fontFamily: "Roboto",
  },

  // ── Sub-screen common header ──
  subScreenHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  backBtnText: {
    color: "#559EFD",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Roboto",
  },
  subScreenTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
    fontFamily: "Roboto",
  },

  // ── Multi-select categories screen (Image 1) ──
  selectIntroWrap: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  selectIntroTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#FFFFFF",
    fontFamily: "Roboto",
  },
  selectIntroSub: {
    fontSize: 13,
    color: "#8A9BB8",
    marginTop: 3,
    fontFamily: "Roboto",
  },
  categoryCardsList: {
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 90,
  },
  image1CategoryCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  catCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 12,
  },
  catCardDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  catCardTextGroup: {
    flex: 1,
  },
  catCardName: {
    fontSize: 15,
    fontWeight: "600",
    fontFamily: "Roboto",
  },
  catCardDesc: {
    fontSize: 11,
    marginTop: 2,
    fontFamily: "Roboto",
  },
  catCardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedCheckIcon: {
    marginRight: 2,
  },
  bottomStickyBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: "rgba(0, 18, 51, 0.98)",
    borderTopWidth: 1,
    borderTopColor: "rgba(85, 158, 253, 0.25)",
    zIndex: 50,
    elevation: 8,
  },
  explorePrimaryBtn: {
    borderRadius: 14,
    overflow: "hidden",
  },
  exploreGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  exploreBtnTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Roboto",
  },

  // ── Discover listing screen (Image 2) ──
  listingTopBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterBackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(85, 158, 253, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
  },
  filterBackText: {
    color: "#559EFD",
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "Roboto",
  },
  searchBarWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(11, 34, 83, 0.65)",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.3)",
    paddingHorizontal: 10,
    height: 38,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 13,
    fontFamily: "Roboto",
    paddingVertical: 0,
  },

  // ── Horizontal category pills (Image 2) ──
  image2FilterSection: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.06)",
  },
  filterHeaderLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
    paddingHorizontal: 16,
    marginBottom: 6,
    fontFamily: "Roboto",
  },
  filterPillsScroll: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: "center",
  },
  image2Pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
  image2PillText: {
    fontSize: 12,
    fontWeight: "700",
    fontFamily: "Roboto",
  },

  // ── States & Empty Views ──
  loadingWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  loadingText: {
    color: "#8A9BB8",
    fontSize: 13,
    marginTop: 10,
    fontFamily: "Roboto",
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  emptyIllustration: {
    width: 180,
    height: 180,
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    fontFamily: "Roboto",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#8A9BB8",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
    fontFamily: "Roboto",
    maxWidth: 290,
  },
  emptyResetBtn: {
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "rgba(85, 158, 253, 0.15)",
    borderWidth: 1,
    borderColor: "#559EFD",
  },
  emptyResetBtnText: {
    color: "#559EFD",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Roboto",
  },
  discoverFromMyBtn: {
    marginTop: 18,
    borderRadius: 14,
    overflow: "hidden",
  },
  discoverFromMyGradient: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  discoverFromMyBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Roboto",
  },

  // ── Floating Action Button (FAB) ──
  fab: {
    position: "absolute",
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: "hidden",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  fabGradient: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
});
