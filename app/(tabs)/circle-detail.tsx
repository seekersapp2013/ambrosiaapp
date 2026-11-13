/**
 * Circle Detail Screen
 *
 * Fully dynamic implementation based on the Ambrosia Design:
 * - TopNav (variant="feed", feedLabel="CIRCLES")
 * - Subheader with Back arrow on left, and [My Circles] + [Discover Circles] pills on right
 * - Hero Card with photo on left and smooth fade into navy with Title, Subtitle, and Description
 * - Metadata row: 👥 members, 🌐 Public/Private, 💼 Category, Doctor credentials
 * - Search bar within circle
 * - 5 Tabs: Overview (default) | Posts | Events | Resources | About with active green underline
 * - Overview tab:
 *   * "About this Circle"
 *   * "What you will find here" (2-col checklist with green dots)
 *   * "Top Contributors": Real invited providers/practitioners for this circle via api.circlePractitioners.getCirclePractitioners
 *   * Glossy blue [Join Circle] button
 * - Posts tab:
 *   * Real Articles and Pulses created for/from this specific Circle via api.circles.getCirclePosts
 *   * Real authors, like counts, comment counts, cover images, and follow button
 *   * Fallback to design mockup post for sample circle IDs
 */

import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  ImageBackground,
  TextInput,
  ActivityIndicator,
  Alert,
  Share,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useMutation } from "convex/react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useColors } from "@/hooks/useColors";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";

type DetailTab = "overview" | "posts" | "events" | "resources" | "about";

// ── Default Mock / Fallback Contributors (for sample circle previews) ─────────
const DEFAULT_CONTRIBUTORS = [
  {
    id: "contributor-1",
    name: "Dr ojakoli",
    avatar: "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=200&q=80",
    role: "Pediatrician",
    status: "ACCEPTED",
  },
  {
    id: "contributor-2",
    name: "Dr ojakoli",
    avatar: "https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=200&q=80",
    role: "Family Physician",
    status: "INVITED",
  },
  {
    id: "contributor-3",
    name: "Dr ojakoli",
    avatar: "https://images.unsplash.com/photo-1594824813511-17730e1816ba?auto=format&fit=crop&w=200&q=80",
    role: "Clinical Nutritionist",
    status: "ACCEPTED",
  },
  {
    id: "contributor-4",
    name: "Dr ojakoli",
    avatar: "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=200&q=80",
    role: "Child Psychologist",
    status: "INVITED",
  },
  {
    id: "contributor-5",
    name: "Dr ojakoli",
    avatar: "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=200&q=80",
    role: "General Practitioner",
    status: "ACCEPTED",
  },
];

// Fallback circle data matching design mockup for sample IDs
const FALLBACK_CIRCLE = {
  _id: "sample-circle-id",
  name: "Lagos Children Welfare",
  subtitle: "Primary Health Care",
  description:
    "Dedicated to providing accessible and quality primary healthcare services to the welfare of children.",
  aboutText:
    "This is an educational and supportive community. Medical concerns and diagnosis that requires treatment should be discussed with a certified healthcare professional.",
  category: "Health",
  type: "PUBLIC",
  accessType: "FREE",
  currentMembers: 300,
  coverImage:
    "https://images.unsplash.com/photo-1485546246426-74dc88dec4d9?auto=format&fit=crop&w=800&q=80",
  postsHeroImage:
    "https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=800&q=80",
  creator: {
    name: "Ngozi Alubari",
    credentialsFormatted: "Ped. Ngozi Alubari. Bsc.Mti",
    jobTitle: "Pediatrician",
  },
  isMember: false,
  price: 0,
  priceCurrency: "USD",
  postingPermission: "EVERYONE",
};

// Fallback sample post matching design screenshot
const FALLBACK_POST = {
  _id: "sample-post-1",
  contentType: "article" as const,
  title: "Lagos Children Welfare Post",
  contentSnippet:
    "Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry's standard dummy text ever since 1966, when designers at Letraset and James Mosley, the librarian at St Bride Printing Library in London, took a 1914 Cicero translation and scrambled it to make dummy text for Letraset's Body Type sheets. It has survived not only many decades, but also the leap into electronic typesetting, remaining essentially unchanged. It was popularised thanks to these sheets.",
  author: {
    name: "Dr Ngozi Alubari",
    jobTitle: "Pediatrician",
  },
  likesCount: 88,
  commentsCount: 124,
  isLiked: false,
  isFollowing: false,
};

export default function CircleDetailScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const C = useColors();

  const { circleId } = useLocalSearchParams<{ circleId: string }>();

  // ── State ──────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const [localLikes, setLocalLikes] = useState<Record<string, { count: number; liked: boolean }>>({});
  const [localFollows, setLocalFollows] = useState<Record<string, boolean>>({});

  // ── Queries & Mutations ───────────────────────────────────────────────────
  // Handle valid Convex ID vs arbitrary sample ID
  const isValidConvexId = circleId && !circleId.startsWith("sample-");

  const rawCircle = useQuery(
    api.circles.getCircleById,
    isValidConvexId ? { circleId: circleId as Id<"circles"> } : "skip"
  );

  // 1. REAL TOP CONTRIBUTORS / INVITED PROVIDERS API
  const practitionersResult = useQuery(
    api.circlePractitioners.getCirclePractitioners,
    isValidConvexId ? { circleId: circleId as Id<"circles"> } : "skip"
  );

  // 2. REAL POSTS API (ARTICLES + PULSES FOR THIS CIRCLE)
  const circlePosts = useQuery(
    api.circles.getCirclePosts,
    isValidConvexId ? { circleId: circleId as Id<"circles">, limit: 20 } : "skip"
  );

  // 3. REAL CIRCLE EVENTS API
  const circleEventsResult = useQuery(
    api.events.getCircleEvents,
    isValidConvexId
      ? { circleId: circleId as Id<"circles">, status: "ACTIVE", limit: 5 }
      : "skip"
  );

  const joinCircle = useMutation(api.circles.joinCircle);
  const leaveCircle = useMutation(api.circleMembers.leaveCircle);
  const [isLeaving, setIsLeaving] = useState(false);

  // ── Resolved Data (Live or Fallback) ──────────────────────────────────────
  const circle = useMemo(() => {
    if (rawCircle) {
      return {
        ...rawCircle,
        subtitle: rawCircle.subtitle || "Primary Health Care",
        aboutText:
          rawCircle.description ||
          "This is an educational and supportive community. Medical concerns and diagnosis that requires treatment should be discussed with a certified healthcare professional.",
        postsHeroImage:
          rawCircle.coverImage || FALLBACK_CIRCLE.postsHeroImage,
      };
    }
    return FALLBACK_CIRCLE;
  }, [rawCircle]);

  // ── 1. Dynamic Top Contributors / Invited Providers ────────────────────────
  const contributors = useMemo(() => {
    const backendPractitioners = practitionersResult?.practitioners;
    if (backendPractitioners && backendPractitioners.length > 0) {
      return backendPractitioners.map((p: any) => ({
        id: p._id,
        name: p.profile?.name
          ? p.profile.name.startsWith("Dr")
            ? p.profile.name
            : `Dr ${p.profile.name.split(" ")[0]}`
          : p.profile?.username
            ? `Dr ${p.profile.username}`
            : "Dr ojakoli",
        avatar: p.profile?.avatar || DEFAULT_CONTRIBUTORS[0].avatar,
        role: p.provider?.jobTitle || p.specialties?.[0] || "Health Expert",
        status: p.status, // "INVITED" | "ACCEPTED" | "ONBOARDED"
      }));
    }
    // Fallback only if sample/empty
    if (!isValidConvexId || rawCircle === null) {
      return DEFAULT_CONTRIBUTORS;
    }
    return [];
  }, [practitionersResult, isValidConvexId, rawCircle]);

  // ── 2. Dynamic Posts (Articles & Pulses for this Circle) ────────────────────
  const postsList = useMemo(() => {
    if (circlePosts && circlePosts.length > 0) {
      return circlePosts;
    }
    // If testing sample circle or no live posts yet, provide fallback post matching design
    if (!isValidConvexId || rawCircle === null || (circlePosts && circlePosts.length === 0)) {
      return [FALLBACK_POST];
    }
    return [];
  }, [circlePosts, isValidConvexId, rawCircle]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleExploreCircle = () => {
    router.push({
      pathname: "/(tabs)/circle-chat",
      params: { circleId: circle._id },
    } as any);
  };

  const handleJoinCircle = async () => {
    if (circle.isMember) {
      handleExploreCircle();
      return;
    }

    if (!isValidConvexId) {
      Alert.alert("Joined!", `Welcome to ${circle.name}!`);
      return;
    }

    setIsJoining(true);
    try {
      await joinCircle({ circleId: circle._id as Id<"circles"> });
      Alert.alert("Success!", `You have joined ${circle.name}!`);
    } catch (err: any) {
      Alert.alert("Could not join", err?.message ?? "Something went wrong.");
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeaveCircle = () => {
    Alert.alert(
      "Leave Circle",
      `Are you sure you want to leave ${circle.name}? You will no longer receive updates from this circle.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave Circle",
          style: "destructive",
          onPress: async () => {
            if (!isValidConvexId) {
              Alert.alert("Left Circle", `You have left ${circle.name}.`);
              router.replace("/(tabs)/circle" as any);
              return;
            }
            setIsLeaving(true);
            try {
              await leaveCircle({ circleId: circle._id as Id<"circles"> });
              Alert.alert("Left Circle", `You have left ${circle.name}.`);
              router.replace("/(tabs)/circle" as any);
            } catch (err: any) {
              Alert.alert("Could not leave circle", err?.message ?? "Something went wrong.");
            } finally {
              setIsLeaving(false);
            }
          },
        },
      ]
    );
  };

  const toggleExpand = (postId: string) => {
    setExpandedPosts((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const handleLikePost = (postId: string, initialCount: number, initialLiked: boolean) => {
    setLocalLikes((prev) => {
      const current = prev[postId] ?? { count: initialCount, liked: initialLiked };
      const nextLiked = !current.liked;
      const nextCount = nextLiked ? current.count + 1 : Math.max(0, current.count - 1);
      return {
        ...prev,
        [postId]: { count: nextCount, liked: nextLiked },
      };
    });
  };

  const handleFollowAuthor = (authorId: string, initialFollowing: boolean) => {
    setLocalFollows((prev) => {
      const current = prev[authorId] !== undefined ? prev[authorId] : initialFollowing;
      return {
        ...prev,
        [authorId]: !current,
      };
    });
  };

  const handleShareCircle = async () => {
    try {
      await Share.share({
        message: `Join ${circle.name} on Ambrosia: Health Ecosystem`,
      });
    } catch (e) {
      // ignore
    }
  };

  const bottomPadding = tabBarHeight + insets.bottom + 20;

  return (
    <AppBackground>
      <ImageBackground
        source={require("@/assets/images/bg.png")}
        style={styles.patternBg}
        resizeMode="cover"
      >
        <View style={styles.cardContainer}>
          {/* ── Fixed Header Chrome ────────────────────────────────────────── */}
          <View style={styles.headerInner}>
            <TopNav variant="feed" feedLabel="CIRCLES" />

            {/* Sub-header Navigation Row */}
            <View style={styles.subHeaderNavRow}>
              {/* Back button */}
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => history.goBack(router, "/(tabs)/circle")}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              {/* Right Action Pills */}
              <View style={styles.subHeaderActions}>
                <TouchableOpacity
                  style={styles.myCirclesBtn}
                  onPress={() => router.push("/(tabs)/circle" as any)}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityLabel="My Circles"
                >
                  <Text style={styles.myCirclesBtnText}>My Circles</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.discoverCirclesBtn}
                  onPress={() => router.push("/(tabs)/circle" as any)}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityLabel="Discover Circles"
                >
                  <Text style={styles.discoverCirclesBtnText}>Discover Circles</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* ── Scrollable Body ────────────────────────────────────────────── */}
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}
            showsVerticalScrollIndicator={false}
          >
            {/* ── HERO BANNER ─────────────────────────────────────────────── */}
            {activeTab === "overview" ? (
              /* Overview Hero: Horizontal split with smooth photo fade into navy */
              <View style={styles.heroCardOverview}>
                <View style={styles.heroImageWrapper}>
                  <Image
                    source={{ uri: circle.coverImage || FALLBACK_CIRCLE.coverImage }}
                    style={styles.heroCoverImage}
                    resizeMode="cover"
                  />
                  <LinearGradient
                    colors={["transparent", "rgba(5, 19, 54, 0.2)", "rgba(5, 19, 54, 0.8)", "#051336"]}
                    start={{ x: 0.45, y: 0.5 }}
                    end={{ x: 1.0, y: 0.5 }}
                    style={StyleSheet.absoluteFill}
                  />
                </View>

                <View style={styles.heroContentOverview}>
                  <Text style={styles.heroTitleOverview} numberOfLines={2}>
                    {circle.name}
                  </Text>
                  <Text style={styles.heroSubtitleOverview} numberOfLines={1}>
                    {circle.subtitle}
                  </Text>
                  <Text style={styles.heroDescriptionOverview} numberOfLines={4}>
                    {circle.description}
                  </Text>
                </View>
              </View>
            ) : (
              /* Posts / Other Tabs Hero: Full bleed image with title + creator below */
              <View style={styles.heroCardPosts}>
                <Image
                  source={{ uri: circle.postsHeroImage || circle.coverImage || FALLBACK_CIRCLE.postsHeroImage }}
                  style={styles.heroPostsImage}
                  resizeMode="cover"
                />
                <View style={styles.heroPostsMetaBlock}>
                  <Text style={styles.heroPostsTitle} numberOfLines={2}>
                    {circle.name} Circle
                  </Text>
                </View>
              </View>
            )}

            {/* ── Metadata Row ─────────────────────────────────────────────── */}
            <View style={styles.metadataRow}>
              <View style={styles.metaItem}>
                <Ionicons name="people" size={14} color="#FFFFFF" />
                <Text style={styles.metaText}>{circle.currentMembers} members</Text>
              </View>

              <View style={styles.metaItem}>
                <Ionicons name="globe-outline" size={14} color="#FFFFFF" />
                <Text style={styles.metaText}>{circle.type === "PRIVATE" ? "Private" : "Public"}</Text>
              </View>

              <View style={styles.metaItem}>
                <Ionicons name="medical" size={13} color="#FFFFFF" />
                <Text style={styles.metaText}>{circle.category || "Health"}</Text>
              </View>

              {activeTab === "posts" && circle.creator?.credentialsFormatted && (
                <View style={styles.metaItem}>
                  <Text style={styles.creatorCredText} numberOfLines={1}>
                    {circle.creator.credentialsFormatted}
                  </Text>
                </View>
              )}
            </View>

            {/* ── Search Bar (in Overview) ─────────────────────────────────── */}
            {activeTab === "overview" && (
              <View style={styles.searchBarWrap}>
                <View style={styles.searchIconCircle}>
                  <Ionicons name="search" size={14} color="#FFFFFF" />
                </View>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search in this circle..."
                  placeholderTextColor="#6B7280"
                  value={searchTerm}
                  onChangeText={setSearchTerm}
                />
                {searchTerm.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchTerm("")}>
                    <Ionicons name="close-circle" size={16} color="#6B7280" />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* ── Tabs Row ─────────────────────────────────────────────────── */}
            <View style={styles.tabsContainer}>
              {(["overview", "posts", "events", "resources", "about"] as DetailTab[]).map(
                (tab) => {
                  const isActive = activeTab === tab;
                  const labelMap: Record<DetailTab, string> = {
                    overview: "Overview",
                    posts: "Posts",
                    events: "Events",
                    resources: "Resources",
                    about: "About",
                  };
                  return (
                    <TouchableOpacity
                      key={tab}
                      style={[styles.tabItem, isActive && styles.tabItemActive]}
                      onPress={() => setActiveTab(tab)}
                      activeOpacity={0.8}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isActive }}
                    >
                      <Text style={[styles.tabLabel, isActive ? styles.tabLabelActive : styles.tabLabelInactive]}>
                        {labelMap[tab]}
                      </Text>
                    </TouchableOpacity>
                  );
                }
              )}
            </View>

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* ── TAB 1: OVERVIEW ─────────────────────────────────────────── */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {activeTab === "overview" && (
              <View style={styles.overviewContainer}>
                {/* About this Circle */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionTitleWhite}>About this Circle</Text>
                  <Text style={styles.bodyDescription}>
                    {circle.aboutText || circle.description}
                  </Text>
                </View>

                {/* What you will find here */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.subSectionTitleBlue}>What you will find here</Text>
                  <View style={styles.checklistGrid}>
                    {/* Column 1 */}
                    <View style={styles.checklistCol}>
                      <View style={styles.checklistItem}>
                        <View style={styles.greenDot} />
                        <Text style={styles.checklistText}>Expert Articles</Text>
                      </View>
                      <View style={styles.checklistItem}>
                        <View style={styles.greenDot} />
                        <Text style={styles.checklistText}>Health guide</Text>
                      </View>
                      <View style={styles.checklistItem}>
                        <View style={styles.greenDot} />
                        <Text style={styles.checklistText}>Question & Answers</Text>
                      </View>
                    </View>

                    {/* Column 2 */}
                    <View style={styles.checklistCol}>
                      <View style={styles.checklistItem}>
                        <View style={styles.greenDot} />
                        <Text style={styles.checklistText}>Shared Experiences</Text>
                      </View>
                      <View style={styles.checklistItem}>
                        <View style={styles.greenDot} />
                        <Text style={styles.checklistText}>Community</Text>
                      </View>
                      <View style={styles.checklistItem}>
                        <View style={styles.greenDot} />
                        <Text style={styles.checklistText}>Nutrition & Wellness</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Top Contributors / Invited Providers */}
                <View style={styles.sectionBlock}>
                  <View style={styles.contributorsHeaderRow}>
                    <Text style={styles.sectionTitleWhite}>Top Contributors</Text>
                    {contributors.length > 0 && (
                      <Text style={styles.contributorsCountText}>
                        {contributors.length} Provider{contributors.length > 1 ? "s" : ""}
                      </Text>
                    )}
                  </View>

                  {contributors.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.contributorsScroll}
                    >
                      {contributors.map((contrib) => (
                        <View key={contrib.id} style={styles.contributorItem}>
                          <View style={styles.contributorAvatarWrap}>
                            <Image
                              source={{ uri: contrib.avatar }}
                              style={styles.contributorAvatar}
                            />
                            {contrib.status === "INVITED" && (
                              <View style={styles.invitedStatusBadge}>
                                <Text style={styles.invitedStatusText}>Invited</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.contributorName} numberOfLines={1}>
                            {contrib.name}
                          </Text>
                        </View>
                      ))}
                    </ScrollView>
                  ) : (
                    <View style={styles.contributorsEmptyWrap}>
                      <Ionicons name="medical-outline" size={24} color="#6B7280" />
                      <Text style={styles.contributorsEmptyText}>
                        No healthcare providers linked to this circle yet.
                      </Text>
                    </View>
                  )}
                </View>

                {/* ── Action Buttons: Explore Circle + Leave / Join Circle ── */}
                <View style={styles.actionButtonsWrap}>
                  {/* Explore Circle Button (Takes user to WhatsApp-like circle chat) */}
                  <TouchableOpacity
                    style={styles.exploreCircleBtnWrap}
                    onPress={handleExploreCircle}
                    activeOpacity={0.88}
                    accessibilityRole="button"
                    accessibilityLabel="Explore Circle"
                  >
                    <LinearGradient
                      colors={["#4F8BF9", "#2B66D4", "#1E4CA6"]}
                      start={{ x: 0.5, y: 0 }}
                      end={{ x: 0.5, y: 1 }}
                      style={styles.exploreCircleGradient}
                    >
                      <Ionicons name="chatbubbles" size={19} color="#FFFFFF" />
                      <Text style={styles.exploreCircleBtnText}>Explore Circle</Text>
                    </LinearGradient>
                  </TouchableOpacity>

                  {/* If already a member: Leave Circle button; If not: Join Circle button */}
                  {circle.isMember ? (
                    <TouchableOpacity
                      style={styles.leaveBtnWrap}
                      onPress={handleLeaveCircle}
                      disabled={isLeaving}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Leave Circle"
                    >
                      {isLeaving ? (
                        <ActivityIndicator color="#EF4444" size="small" />
                      ) : (
                        <View style={styles.leaveBtnInner}>
                          <Ionicons name="exit-outline" size={17} color="#EF4444" />
                          <Text style={styles.leaveBtnText}>Leave Circle</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.joinBtnWrap}
                      onPress={handleJoinCircle}
                      disabled={isJoining}
                      activeOpacity={0.88}
                      accessibilityRole="button"
                      accessibilityLabel="Join Circle"
                    >
                      <LinearGradient
                        colors={["#00E600", "#07501C"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0, y: 1 }}
                        style={styles.joinBtnGradient}
                      >
                        {isJoining ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <View style={styles.joinBtnInner}>
                            <Ionicons name="add-circle" size={19} color="#FFFFFF" />
                            <Text style={styles.joinBtnText}>Join Circle</Text>
                          </View>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* ── TAB 2: POSTS (Articles & Pulses from this circle) ────────── */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {activeTab === "posts" && (
              <View style={styles.postsContainer}>
                {postsList.length > 0 ? (
                  postsList.map((post: any) => {
                    const isExpanded = !!expandedPosts[post._id];
                    const likeData = localLikes[post._id] ?? {
                      count: post.likesCount ?? 0,
                      liked: post.isLiked ?? false,
                    };
                    const isAuthorFollowing =
                      localFollows[post.authorId || ""] !== undefined
                        ? localFollows[post.authorId || ""]
                        : post.isFollowing ?? false;

                    return (
                      <View key={post._id} style={styles.postCard}>
                        {/* Post Header if author is present */}
                        {post.author && (
                          <View style={styles.postAuthorHeader}>
                            {post.author.avatar ? (
                              <Image
                                source={{ uri: post.author.avatar }}
                                style={styles.postAuthorAvatar}
                              />
                            ) : (
                              <View style={styles.postAuthorAvatarPlaceholder}>
                                <Ionicons name="person" size={14} color="#FFFFFF" />
                              </View>
                            )}
                            <View style={styles.postAuthorInfo}>
                              <Text style={styles.postAuthorName}>
                                {post.author.name || "Circle Contributor"}
                              </Text>
                              <Text style={styles.postAuthorSubtitle}>
                                {post.contentType === "pulse" ? "Pulse" : "Article"}
                                {post.readTimeMin ? ` · ${post.readTimeMin} min read` : ""}
                              </Text>
                            </View>
                          </View>
                        )}

                        {/* Post Cover image if available */}
                        {post.coverImage && (
                          <Image
                            source={{ uri: post.coverImage }}
                            style={styles.postCoverImage}
                            resizeMode="cover"
                          />
                        )}

                        {/* Post Body Text */}
                        <Text
                          style={styles.postBodyText}
                          numberOfLines={isExpanded ? undefined : 8}
                        >
                          {post.contentSnippet || post.title}
                        </Text>

                        {(post.contentSnippet?.length ?? 0) > 180 && (
                          <TouchableOpacity
                            onPress={() => toggleExpand(post._id)}
                            style={styles.readMoreBtn}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.readMoreText}>
                              {isExpanded ? "Show less" : "Read more"}
                            </Text>
                          </TouchableOpacity>
                        )}

                        {/* Post Engagement Strip */}
                        <View style={styles.engagementDivider} />
                        <View style={styles.engagementRow}>
                          <View style={styles.engagementLeft}>
                            {/* Thumbs up */}
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={() =>
                                handleLikePost(post._id, post.likesCount ?? 0, post.isLiked ?? false)
                              }
                              activeOpacity={0.7}
                            >
                              <Ionicons
                                name={likeData.liked ? "thumbs-up" : "thumbs-up-outline"}
                                size={18}
                                color={likeData.liked ? "#559EFD" : "#FFFFFF"}
                              />
                              <Text style={styles.actionCount}>{likeData.count}</Text>
                            </TouchableOpacity>

                            {/* Comments */}
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={() => {
                                if (post.contentType === "pulse") {
                                  router.push({
                                    pathname: "/(tabs)/pulse",
                                    params: { reelId: post._id },
                                  } as any);
                                } else {
                                  router.push({
                                    pathname: "/(tabs)/article-viewer",
                                    params: { articleId: post._id },
                                  } as any);
                                }
                              }}
                              activeOpacity={0.7}
                            >
                              <Ionicons name="chatbubble-outline" size={18} color="#FFFFFF" />
                              <Text style={styles.actionCount}>{post.commentsCount ?? 0}</Text>
                            </TouchableOpacity>

                            {/* Share */}
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={handleShareCircle}
                              activeOpacity={0.7}
                            >
                              <Ionicons name="arrow-redo-outline" size={18} color="#FFFFFF" />
                            </TouchableOpacity>
                          </View>

                          {/* Follow button */}
                          <TouchableOpacity
                            style={[styles.followBtn, isAuthorFollowing && styles.followingBtn]}
                            onPress={() =>
                              handleFollowAuthor(post.authorId || post._id, post.isFollowing ?? false)
                            }
                            activeOpacity={0.82}
                          >
                            <Text style={styles.followBtnText}>
                              {isAuthorFollowing ? "following" : "follow"}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <View style={styles.tabEmptyBlock}>
                    <Ionicons name="newspaper-outline" size={42} color="#6B7280" />
                    <Text style={styles.tabEmptyTitle}>No posts in this circle yet</Text>
                    <Text style={styles.tabEmptySubtitle}>
                      Articles and pulses created for this circle will appear here.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* ── TAB 3: EVENTS ───────────────────────────────────────────── */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {activeTab === "events" && (
              <View style={styles.eventsContainer}>
                {circleEventsResult?.events && circleEventsResult.events.length > 0 ? (
                  circleEventsResult.events.map((evt: any) => (
                    <View key={evt._id} style={styles.eventCard}>
                      <View style={styles.eventCardHeader}>
                        <Text style={styles.eventTitle}>{evt.title}</Text>
                        <View style={styles.eventBadge}>
                          <Text style={styles.eventBadgeText}>{evt.priceCurrency} {evt.pricePerPerson}</Text>
                        </View>
                      </View>
                      <Text style={styles.eventDesc} numberOfLines={2}>{evt.description}</Text>
                      <View style={styles.eventMetaRow}>
                        <Ionicons name="calendar-outline" size={13} color="#559EFD" />
                        <Text style={styles.eventMetaText}>{evt.sessionDate} at {evt.sessionTime}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.eventBookBtn}
                        onPress={() =>
                          router.push({
                            pathname: "/(tabs)/booking/event-detail",
                            params: { eventId: evt._id },
                          } as any)
                        }
                      >
                        <Text style={styles.eventBookBtnText}>Join Event</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                ) : (
                  <View style={styles.tabEmptyBlock}>
                    <Ionicons name="calendar-outline" size={40} color="#6B7280" />
                    <Text style={styles.tabEmptyTitle}>No upcoming events</Text>
                    <Text style={styles.tabEmptySubtitle}>
                      Community events, webinars, and group sessions will appear here.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* ── TAB 4: RESOURCES ────────────────────────────────────────── */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {activeTab === "resources" && (
              <View style={styles.resourcesContainer}>
                <View style={styles.resourceItem}>
                  <View style={styles.resourceIconCircle}>
                    <Ionicons name="document-text" size={20} color="#559EFD" />
                  </View>
                  <View style={styles.resourceInfo}>
                    <Text style={styles.resourceTitle}>Child Nutrition & Health Guide</Text>
                    <Text style={styles.resourceSubtitle}>PDF · 1.8 MB · Published by Dr Ngozi</Text>
                  </View>
                  <Ionicons name="download-outline" size={20} color="#559EFD" />
                </View>

                <View style={styles.resourceItem}>
                  <View style={styles.resourceIconCircle}>
                    <Ionicons name="medkit" size={20} color="#00E600" />
                  </View>
                  <View style={styles.resourceInfo}>
                    <Text style={styles.resourceTitle}>Vaccination Schedule Checklist</Text>
                    <Text style={styles.resourceSubtitle}>Health Guide · Updated this month</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
                </View>
              </View>
            )}

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* ── TAB 5: ABOUT ────────────────────────────────────────────── */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {activeTab === "about" && (
              <View style={styles.aboutContainer}>
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionTitleWhite}>Community Guidelines</Text>
                  <Text style={styles.bodyDescription}>
                    Welcome to {circle.name}. Our mission is to provide trusted healthcare knowledge,
                    accessible consultations, and peer support. Always consult certified providers for personal prescriptions.
                  </Text>
                </View>

                <View style={styles.sectionBlock}>
                  <Text style={styles.subSectionTitleBlue}>Access & Posting Rules</Text>
                  <Text style={styles.bodyDescription}>
                    • Circle Type: {circle.type === "PUBLIC" ? "Open to everyone" : "Private (Invite required)"}
                    {"\n"}• Access: {circle.accessType === "FREE" ? "Free community" : `Paid (${circle.priceCurrency} ${circle.price})`}
                    {"\n"}• Posting: {circle.postingPermission === "ADMINS_ONLY" ? "Admins & Verified Experts only" : "All community members"}
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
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
  cardContainer: {
    flex: 1,
    width: "100%",
    backgroundColor: "transparent",
  },
  card: {
    flex: 1,
    backgroundColor: "transparent",
  },

  // ── Header Chrome ──────────────────────────────────────────────────────────
  headerInner: {
    backgroundColor: "transparent",
    zIndex: 10,
  },
  subHeaderNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  subHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  myCirclesBtn: {
    backgroundColor: "#559EFD",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
  },
  myCirclesBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  discoverCirclesBtn: {
    backgroundColor: "#D60A1D",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
  },
  discoverCirclesBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  // ── Scroll Content ─────────────────────────────────────────────────────────
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },

  // ── Overview Hero Card ─────────────────────────────────────────────────────
  heroCardOverview: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.7)",
    backgroundColor: "#051336",
    overflow: "hidden",
    flexDirection: "row",
    height: 200,
    marginBottom: 10,
  },
  heroImageWrapper: {
    width: "44%",
    height: "100%",
    position: "relative",
    backgroundColor: "#001233",
  },
  heroCoverImage: {
    width: "100%",
    height: "100%",
  },
  heroContentOverview: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  heroTitleOverview: {
    fontSize: 19,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 23,
    marginBottom: 4,
    letterSpacing: -0.2,
  },
  heroSubtitleOverview: {
    fontSize: 13,
    fontWeight: "600",
    color: "#559EFD",
    marginBottom: 6,
  },
  heroDescriptionOverview: {
    fontSize: 11,
    color: "#D1D5DB",
    lineHeight: 15,
  },

  // ── Posts Hero Card ────────────────────────────────────────────────────────
  heroCardPosts: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.7)",
    backgroundColor: "#051336",
    overflow: "hidden",
    marginBottom: 10,
  },
  heroPostsImage: {
    width: "100%",
    height: 175,
  },
  heroPostsMetaBlock: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  heroPostsTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  // ── Metadata Row ───────────────────────────────────────────────────────────
  metadataRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
    marginBottom: 8,
    flexWrap: "wrap",
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    color: "#FFFFFF",
    fontWeight: "500",
  },
  creatorCredText: {
    fontSize: 11,
    color: "#D1D5DB",
    fontWeight: "500",
  },

  // ── Search Bar ─────────────────────────────────────────────────────────────
  searchBarWrap: {
    backgroundColor: "#E0E6ED",
    borderRadius: 20,
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 8,
    marginBottom: 12,
  },
  searchIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#0B3B8F",
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: "#001233",
    paddingVertical: 0,
  },

  // ── Tabs Navigation ────────────────────────────────────────────────────────
  tabsContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.2)",
    marginBottom: 14,
  },
  tabItem: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 2.5,
    borderBottomColor: "transparent",
  },
  tabItemActive: {
    borderBottomColor: "#00E600",
  },
  tabLabel: {
    fontSize: 14,
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: "#00E600",
    fontWeight: "700",
  },
  tabLabelInactive: {
    color: "#FFFFFF",
    fontWeight: "500",
  },

  // ── Overview Content ───────────────────────────────────────────────────────
  overviewContainer: {
    gap: 14,
  },
  sectionBlock: {
    gap: 6,
  },
  sectionTitleWhite: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  subSectionTitleBlue: {
    fontSize: 15,
    fontWeight: "600",
    color: "#559EFD",
  },
  bodyDescription: {
    fontSize: 12,
    color: "#D1D5DB",
    lineHeight: 18,
  },

  // Checklist 2-column
  checklistGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
  },
  checklistCol: {
    flex: 1,
    gap: 8,
  },
  checklistItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#00E600",
  },
  checklistText: {
    fontSize: 11.5,
    color: "#FFFFFF",
    fontWeight: "500",
  },

  // Contributors
  contributorsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  contributorsCountText: {
    fontSize: 12,
    color: "#559EFD",
    fontWeight: "600",
  },
  contributorsScroll: {
    gap: 12,
    paddingTop: 6,
    paddingBottom: 4,
  },
  contributorItem: {
    alignItems: "center",
    width: 62,
    gap: 4,
  },
  contributorAvatarWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: "#559EFD",
    overflow: "hidden",
    backgroundColor: "#0B2253",
    position: "relative",
  },
  contributorAvatar: {
    width: "100%",
    height: "100%",
  },
  invitedStatusBadge: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(214, 10, 29, 0.85)",
    paddingVertical: 1,
    alignItems: "center",
  },
  invitedStatusText: {
    fontSize: 7.5,
    fontWeight: "700",
    color: "#FFFFFF",
    textTransform: "uppercase",
  },
  contributorName: {
    fontSize: 10,
    color: "#D1D5DB",
    textAlign: "center",
  },
  contributorsEmptyWrap: {
    paddingVertical: 16,
    alignItems: "center",
    gap: 6,
  },
  contributorsEmptyText: {
    fontSize: 12,
    color: "#9CA3AF",
  },

  // Action Buttons (Explore Circle + Join / Leave Circle)
  actionButtonsWrap: {
    marginTop: 14,
    gap: 10,
  },
  exploreCircleBtnWrap: {
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  exploreCircleGradient: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  exploreCircleBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  joinBtnWrap: {
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  joinBtnGradient: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  joinBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  joinBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  leaveBtnWrap: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.4)",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  leaveBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  leaveBtnText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#EF4444",
  },

  // ── Posts Content ──────────────────────────────────────────────────────────
  postsContainer: {
    gap: 16,
  },
  postCard: {
    gap: 10,
    backgroundColor: "rgba(5, 19, 54, 0.4)",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.25)",
  },
  postAuthorHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  postAuthorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  postAuthorAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#0E2963",
    alignItems: "center",
    justifyContent: "center",
  },
  postAuthorInfo: {
    flex: 1,
    gap: 2,
  },
  postAuthorName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  postAuthorSubtitle: {
    fontSize: 10.5,
    color: "#559EFD",
  },
  postCoverImage: {
    width: "100%",
    height: 150,
    borderRadius: 10,
    marginBottom: 4,
  },
  postBodyText: {
    fontSize: 12.5,
    color: "#FFFFFF",
    lineHeight: 18.5,
  },
  readMoreBtn: {
    alignSelf: "flex-start",
  },
  readMoreText: {
    fontSize: 12.5,
    color: "#559EFD",
    fontWeight: "600",
  },
  engagementDivider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    marginTop: 8,
  },
  engagementRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  engagementLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionCount: {
    fontSize: 13,
    color: "#FFFFFF",
    fontWeight: "600",
  },
  followBtn: {
    backgroundColor: "#D60A1D",
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 16,
  },
  followingBtn: {
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "#559EFD",
  },
  followBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
    textTransform: "lowercase",
  },

  // ── Events Content ─────────────────────────────────────────────────────────
  eventsContainer: {
    gap: 10,
  },
  eventCard: {
    backgroundColor: "#0A1B3A",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    gap: 6,
  },
  eventCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  eventTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
    flex: 1,
  },
  eventBadge: {
    backgroundColor: "#0E2963",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  eventBadgeText: {
    fontSize: 11,
    color: "#00E600",
    fontWeight: "700",
  },
  eventDesc: {
    fontSize: 11.5,
    color: "#D1D5DB",
  },
  eventMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  eventMetaText: {
    fontSize: 11,
    color: "#9CA3AF",
  },
  eventBookBtn: {
    backgroundColor: "#559EFD",
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 4,
  },
  eventBookBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#001233",
  },

  // ── Resources Content ──────────────────────────────────────────────────────
  resourcesContainer: {
    gap: 10,
  },
  resourceItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#0A1B3A",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.3)",
    gap: 10,
  },
  resourceIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#0B2253",
    alignItems: "center",
    justifyContent: "center",
  },
  resourceInfo: {
    flex: 1,
    gap: 2,
  },
  resourceTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  resourceSubtitle: {
    fontSize: 11,
    color: "#9CA3AF",
  },

  // ── About Content ──────────────────────────────────────────────────────────
  aboutContainer: {
    gap: 14,
  },

  // ── Empty state placeholder ────────────────────────────────────────────────
  tabEmptyBlock: {
    paddingVertical: 36,
    alignItems: "center",
    gap: 8,
  },
  tabEmptyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#D1D5DB",
  },
  tabEmptySubtitle: {
    fontSize: 12,
    color: "#9CA3AF",
    textAlign: "center",
  },
});
