import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
  Share,
  Pressable,
  Alert,
} from "react-native";
import { useQuery, useMutation, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useRouter } from "expo-router";
import { Ionicons, FontAwesome, MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";

import { Colors } from "@/tokens/colors";
import { useColors } from "@/hooks/useColors";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";
import { typeScale } from "@/tokens/typography";
import { elevation } from "@/tokens/shadows";

import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { AppLoader } from "@/components/AppLoader";
import { PrimaryButton, SecondaryButton, IconButton } from "@/components/ui/Button";
import { EmptyStateCard } from "@/components/ui/Card";
import { SignatureProviderCard } from "@/components/booking/SignatureProviderCard";
import { ReviewSummary } from "@/components/tier/ReviewSummary";
import { ReviewCard } from "@/components/tier/ReviewCard";
import { ConsultationPaymentSheet } from "@/components/ConsultationPaymentSheet";
import { ContentPaywallSheet } from "@/components/ContentPaywallSheet";
import { ContentCard } from "@/components/stream/ContentCard";
import { MyCirclesRow } from "@/components/stream/MyCirclesRow";
import { GuestAuthModal } from "@/components/GuestAuthModal";

type PublicProfileTab = "reviews" | "posts" | "interests" | "followers" | "following";

type PublicTabDef =
  | {
      key: PublicProfileTab;
      iconSet?: "ionicons";
      icon: keyof typeof Ionicons.glyphMap;
      activeIcon: keyof typeof Ionicons.glyphMap;
      label: string;
    }
  | {
      key: PublicProfileTab;
      iconSet: "mci";
      icon: keyof typeof MaterialCommunityIcons.glyphMap;
      activeIcon: keyof typeof MaterialCommunityIcons.glyphMap;
      label: string;
    };

const ALL_PUBLIC_TABS: PublicTabDef[] = [
  { key: "reviews",   icon: "star-outline",       activeIcon: "star",       label: "Reviews" },
  { key: "posts",     icon: "grid-outline",       activeIcon: "grid",       label: "Posts" },
  { key: "interests", iconSet: "mci", icon: "stethoscope", activeIcon: "stethoscope", label: "Specialities" },
  { key: "followers", icon: "people-outline",     activeIcon: "people",     label: "Followers" },
  { key: "following", icon: "person-add-outline", activeIcon: "person-add", label: "Following" },
];

// Pastel palette for Health Topics chips (matches DynamicKYCForm / signup8 design)
const TOPIC_PALETTES = [
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#88E7D5", text: "#001233" },
  { bg: "#00E5A3", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FDB5B5", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FFBDBD", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FCE38A", text: "#001233" },
  { bg: "#8AD7E8", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FFFFFF", text: "#001233" },
  { bg: "#FDB5B5", text: "#001233" },
  { bg: "#89C2F8", text: "#001233" },
];

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const days = Math.floor(diff / 86400000);
  if (days < 1) return "today";
  if (days === 1) return "1d ago";
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export interface ProviderProfileViewProps {
  userId: Id<"users">;
  feedLabel?: string;
  onBack?: () => void;
  onBookPress?: () => void;
}

export function ProviderProfileView({
  userId,
  feedLabel = "PROVIDER",
  onBack,
  onBookPress,
}: ProviderProfileViewProps) {
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useConvexAuth();

  const currentUser = useQuery(api.users.viewer);
  const isOwnProfile = !!currentUser?._id && currentUser._id === userId;

  const publicProfile = useQuery(api.profiles.getProfileByUserId, { userId });
  const expertConsultationInfo = useQuery(api.consultations.getExpertConsultationInfo, {
    expertId: userId,
  });
  const providerArticles = useQuery(api.articles.getArticlesByAuthor, { authorId: userId });
  const providerReels = useQuery(api.reels.getReelsByAuthor, { authorId: userId });
  const providerFollowers = useQuery(api.follows.getFollowers, { userId });
  const providerFollowing = useQuery(api.follows.getFollowing, { userId });
  const userCircles = useQuery(api.circles.getCirclesByUserId, { userId });

  const providerReviews = useQuery(api.providerReviews.getProviderReviews, {
    providerId: userId,
    limit: 50,
  });
  const reviewSummary = useQuery(api.providerReviews.getProviderReviewSummary, {
    providerId: userId,
  });

  const followUser = useMutation(api.follows.followUser);
  const replyToReview = useMutation(api.providerReviews.replyToReview);
  const startConsultation = useMutation(api.consultations.startConsultation);

  const [activeTab, setActiveTab] = useState<PublicProfileTab>("posts");
  const [followPending, setFollowPending] = useState(false);
  const [askLoading, setAskLoading] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [consultationData, setConsultationData] = useState<{
    circleId: string;
    fee: number;
    currency: string;
    expertName: string;
    specialization?: string | null;
  } | null>(null);
  const [paywallTarget, setPaywallTarget] = useState<{
    articleId: string;
    title: string;
    price: number;
    currency: string;
    creatorName?: string;
  } | null>(null);

  const isAskEnabled = expertConsultationInfo?.askEnabled !== false;

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  if (publicProfile === undefined) {
    return <AppLoader />;
  }

  if (!publicProfile) {
    return (
      <AppBackground style={styles.centered}>
        <TopNav showBackButton onBack={handleBack} feedLabel={feedLabel} />
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          <Text style={[styles.mutedText, { color: C.textMuted }]}>
            Profile not found.
          </Text>
        </View>
      </AppBackground>
    );
  }

  const activeSubscription = publicProfile.subscriber;
  const avatarUri = publicProfile.avatar || null;
  const roleList = (publicProfile.roles || []) as any[];
  const roleName = roleList.find((r: any) => r.isPrimaryAdmin)?.name ?? roleList[0]?.name;
  const providerDisplayName = publicProfile.name || publicProfile.username || "Ambrosia User";

  const visibleTabs = activeSubscription
    ? ALL_PUBLIC_TABS
    : ALL_PUBLIC_TABS.filter((t) => t.key !== "reviews");

  const handleToggleFollow = async () => {
    if (followPending) return;
    setFollowPending(true);
    try {
      await followUser({ followingId: userId });
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Could not update follow status.");
    } finally {
      setFollowPending(false);
    }
  };

  const handleShareProfile = async () => {
    try {
      const shareUrl = publicProfile.username
        ? `https://app.ambrosia.africa/${publicProfile.username}`
        : "https://app.ambrosia.africa";
      await Share.share({
        message: `Check out ${providerDisplayName} on Ambrosia (@${publicProfile.username || ""}):\n${shareUrl}`,
        url: shareUrl,
      });
    } catch {}
  };

  const handleBook = () => {
    if (onBookPress) {
      onBookPress();
    } else {
      router.push(`/(tabs)/booking/${userId}?startStep=mode` as any);
    }
  };

  const handleAskProvider = async () => {
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }
    if (askLoading) return;
    setAskLoading(true);
    try {
      const result = await startConsultation({
        expertId: userId,
        contentType: "provider",
        contentId: String(userId),
      });

      if (result.requiresPayment) {
        setConsultationData({
          circleId: result.circleId,
          fee: result.fee ?? 0,
          currency: result.currency ?? expertConsultationInfo?.currency ?? "USD",
          expertName: providerDisplayName,
          specialization: activeSubscription?.specialization ?? activeSubscription?.jobTitle ?? null,
        });
        setShowPayment(true);
      } else {
        router.push({
          pathname: "/(tabs)/circle-chat",
          params: { circleId: result.circleId },
        } as any);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Could not start consultation.");
    } finally {
      setAskLoading(false);
    }
  };

  const handleSubmitReply = async (reviewId: string, replyText: string) => {
    await replyToReview({
      reviewId: reviewId as Id<"providerReviews">,
      reply: replyText,
    });
  };

  const renderReviews = () => {
    if (providerReviews === undefined || reviewSummary === undefined) {
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    }

    return (
      <View style={styles.listGap}>
        {reviewSummary.totalReviews > 0 && <ReviewSummary summary={reviewSummary} />}
        {providerReviews.length === 0 ? (
          <EmptyStateCard
            icon="star-outline"
            title="No reviews yet"
            subtitle="Reviews from patients who booked an appointment with this provider will appear here."
            style={styles.emptyPad}
          />
        ) : (
          providerReviews.map((review: any) => (
            <ReviewCard
              key={review._id}
              review={review}
              providerName={providerDisplayName}
              canReply={isOwnProfile}
              onSubmitReply={handleSubmitReply}
            />
          ))
        )}
      </View>
    );
  };

  const renderPosts = () => {
    if (providerArticles === undefined || providerReels === undefined) {
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    }

    const authorMeta = {
      id: userId,
      name: providerDisplayName,
      username: publicProfile.username,
      avatar: avatarUri || undefined,
    };

    const combinedPosts = [
      ...(providerArticles || []).map((a: any) => ({
        ...a,
        contentType: "article" as const,
        authorId: a.authorId ?? userId,
        author: a.author ?? authorMeta,
      })),
      ...(providerReels || []).map((r: any) => ({
        ...r,
        contentType: "reel" as const,
        authorId: r.authorId ?? userId,
        author: r.author ?? authorMeta,
      })),
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (!combinedPosts.length) {
      return (
        <EmptyStateCard
          icon="document-text-outline"
          title="No content yet"
          subtitle="This creator hasn't published any articles or pulses yet."
          style={styles.emptyPad}
        />
      );
    }

    const handleGatedArticlePress = (articleId: string) => {
      const item = combinedPosts.find((p: any) => p._id === articleId);
      if (!item) return;

      if (currentUser && item.authorId === currentUser._id) {
        router.push({
          pathname: "/(tabs)/article-viewer",
          params: { articleId },
        } as any);
        return;
      }

      setPaywallTarget({
        articleId,
        title: item.title ?? "",
        price: item.priceAmount ?? 0,
        currency: item.priceToken ?? "USD",
        creatorName: item.author?.name ?? item.author?.username ?? providerDisplayName,
      });
    };

    return (
      <View style={styles.postsListWrap}>
        {combinedPosts.map((post: any) => (
          <ContentCard
            key={`${post.contentType}-${post._id}`}
            item={post}
            currentUserId={currentUser?._id}
            onArticlePress={(articleId) =>
              router.push({
                pathname: "/(tabs)/article-viewer",
                params: { articleId },
              } as any)
            }
            onPulsePress={(reelId) =>
              router.push({
                pathname: "/(tabs)/reel-viewer",
                params: { reelId },
              } as any)
            }
            onGatedArticlePress={handleGatedArticlePress}
          />
        ))}
      </View>
    );
  };

  const renderInterests = () => {
    const topics = publicProfile.interests || [];
    if (!topics.length) {
      return (
        <EmptyStateCard
          iconNode={<MaterialCommunityIcons name="stethoscope" size={48} color={C.iconSecondary} />}
          title="No specialities listed"
          subtitle="This provider hasn't selected any specialities yet."
          style={styles.emptyPad}
        />
      );
    }
    return (
      <View style={styles.interestsWrap}>
        <Text style={[styles.sectionLabel, { color: C.textMuted }]} allowFontScaling={false}>
          Specialities
        </Text>
        <View style={styles.chipsRow}>
          {topics.map((interest: string, idx: number) => {
            const palette = TOPIC_PALETTES[idx % TOPIC_PALETTES.length];
            return (
              <View
                key={interest}
                style={[styles.chip, { backgroundColor: palette.bg }]}
              >
                <Text style={[styles.chipText, { color: palette.text }]} allowFontScaling={false}>
                  {interest}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  const renderFollowList = (
    list: any[] | undefined,
    emptyIcon: keyof typeof Ionicons.glyphMap,
    emptyTitle: string,
    emptySub: string
  ) => {
    if (list === undefined) {
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    }
    if (!list.length) {
      return <EmptyStateCard icon={emptyIcon} title={emptyTitle} subtitle={emptySub} style={styles.emptyPad} />;
    }
    return (
      <View style={styles.listGap}>
        {list.map((f, index) => {
          const targetUserId = f.id || f.followerId || f.followingId || f.userId;
          const displayName = f.name || f.user?.name || f.profile?.name || "Ambrosia User";
          const username = f.username || f.profile?.username;
          const avatar = f.avatar || f.profile?.avatar;
          const followedAt = f.followedAt || f.createdAt;
          const subtitle = f.jobTitle || f.specialization || (username ? `@${username}` : null);
          const starCount =
            f.rating != null
              ? Math.max(1, Math.min(5, Math.round(f.rating)))
              : f.isProvider
                ? 5
                : 0;

          return (
            <TouchableOpacity
              key={targetUserId || f._id || String(index)}
              style={styles.followCard}
              onPress={() => {
                if (username) {
                  router.push(`/${String(username).replace(/^@/, "")}` as any);
                } else if (targetUserId) {
                  router.push({ pathname: "/(tabs)/profile", params: { userId: targetUserId } } as any);
                }
              }}
              activeOpacity={0.82}
            >
              {/* Left Side: Profile Image */}
              <View style={styles.followPhotoPane}>
                {avatar ? (
                  <>
                    <Image
                      source={{ uri: avatar }}
                      style={styles.followPhotoImg}
                      resizeMode="contain"
                      accessible={false}
                    />
                    <LinearGradient
                      colors={["rgba(3, 18, 64, 0)", "rgba(3, 18, 64, 0.55)", "#031240"]}
                      locations={[0, 0.65, 1]}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.followPhotoFade}
                      pointerEvents="none"
                    />
                  </>
                ) : (
                  <View style={styles.followPhotoPlaceholder}>
                    <Ionicons name="person" size={34} color="#559EFD" />
                  </View>
                )}
              </View>

              {/* Right Side: Details (Provider Name, Stars, Role, Meta) aligned right */}
              <View style={styles.followDetailsCol}>
                <Text style={styles.followName} numberOfLines={2} allowFontScaling={false}>
                  {displayName}
                </Text>

                {subtitle ? (
                  <Text style={styles.followSubtitle} numberOfLines={1} allowFontScaling={false}>
                    {subtitle}
                  </Text>
                ) : null}

                {starCount > 0 ? (
                  <View style={styles.followRatingRow}>
                    <View style={styles.followStarsRow}>
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <FontAwesome
                          key={idx}
                          name="star"
                          size={12}
                          color={idx < starCount ? "#FBBF24" : "rgba(255,255,255,0.2)"}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}

                {f.practiceLocation ? (
                  <Text style={styles.followMetaText} numberOfLines={1} allowFontScaling={false}>
                    {f.practiceLocation}
                  </Text>
                ) : null}

                {f.isCertified ? (
                  <View style={styles.followCertifiedBadge}>
                    <Text style={styles.followCertifiedText} allowFontScaling={false}>
                      Ambrosia Certified
                    </Text>
                    <Ionicons name="checkmark-circle" size={12} color="#FFFFFF" />
                  </View>
                ) : null}

                {followedAt ? (
                  <Text style={styles.followTime} allowFontScaling={false}>
                    {timeAgo(followedAt)}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "reviews":
        return renderReviews();
      case "posts":
        return renderPosts();
      case "interests":
        return renderInterests();
      case "followers":
        return renderFollowList(
          providerFollowers as any[],
          "people-outline",
          "No followers yet",
          "This user doesn't have any followers yet."
        );
      case "following":
        return renderFollowList(
          providerFollowing as any[],
          "person-add-outline",
          "Not following anyone",
          "This user is not following anyone yet."
        );
    }
  };

  return (
    <AppBackground style={styles.root}>
      <TopNav feedLabel={feedLabel} showBackButton onBack={handleBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        {/* HERO — Signature Provider / Profile Card */}
        <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14 }}>
          {activeSubscription?.specialization ? (
            <Text
              style={{
                fontFamily: "Roboto_700Bold",
                fontSize: 20,
                fontWeight: "700",
                color: "#00E600",
                letterSpacing: 0.4,
                marginBottom: 4,
              }}
              allowFontScaling={false}
            >
              {activeSubscription.specialization.toUpperCase()}
            </Text>
          ) : null}

          <SignatureProviderCard
            name={providerDisplayName}
            experience={
              activeSubscription?.aboutUser?.match(/(\d+\s*yrs?\s*experience)/i)?.[1] ??
              (activeSubscription ? "Certified Provider" : roleName || "Member")
            }
            location={
              activeSubscription?.practiceLocation ||
              publicProfile.detectedCountry ||
              (publicProfile.username ? `@${publicProfile.username}` : null)
            }
            rating={(activeSubscription as any)?.averageRating ?? 5}
            modesLabel={
              activeSubscription
                ? (activeSubscription as any).consultationModes?.length === 1
                  ? (activeSubscription as any).consultationModes[0] === "ONLINE"
                    ? "Online"
                    : "In-Person"
                  : "Online / In-Person"
                : publicProfile.username
                ? `@${publicProfile.username}`
                : "Ambrosia"
            }
            roleLabel={
              activeSubscription?.jobTitle ||
              activeSubscription?.specialization ||
              (roleList.length > 0 ? roleName : "Member")
            }
            isCertified={!!activeSubscription}
            avatarUrl={avatarUri}
            showBio
            jobTitle={activeSubscription?.jobTitle}
            bio={activeSubscription?.aboutUser || publicProfile.bio || undefined}
            specialties={(activeSubscription as any)?.specialtiesList}
            languages={(activeSubscription as any)?.languages}
          />

          {/* Stats Strip */}
          <View
            style={[
              styles.statsRow,
              elevation.elevation1,
              { backgroundColor: "#031240", borderColor: "rgba(85, 158, 253, 0.55)", marginTop: 14 },
            ]}
          >
            {[
              {
                value: (publicProfile.stats?.articles ?? 0) + (publicProfile.stats?.reels ?? 0),
                label: "Posts",
              },
              { value: publicProfile.stats?.followers ?? 0, label: "Followers" },
              { value: publicProfile.stats?.following ?? 0, label: "Following" },
            ].map((s, i, arr) => (
              <React.Fragment key={s.label}>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: "#FFFFFF" }]} allowFontScaling={false}>
                    {s.value}
                  </Text>
                  <Text style={[styles.statLabel, { color: "#B4C2D9" }]} allowFontScaling={false}>
                    {s.label}
                  </Text>
                </View>
                {i < arr.length - 1 && (
                  <View style={[styles.statDivider, { backgroundColor: "rgba(85, 158, 253, 0.25)" }]} />
                )}
              </React.Fragment>
            ))}
          </View>

          {/* Book an Appointment CTA */}
          {!isOwnProfile && activeSubscription && (
            <TouchableOpacity
              style={{ marginTop: 14, borderRadius: 10, overflow: "hidden" }}
              onPress={handleBook}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Book an Appointment"
            >
              <LinearGradient
                colors={["#00E600", "#07501C"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={{ paddingVertical: 13, alignItems: "center", justifyContent: "center" }}
              >
                <Text
                  style={{ fontFamily: "Roboto_700Bold", fontSize: 15.5, fontWeight: "700", color: "#FFFFFF" }}
                  allowFontScaling={false}
                >
                  Book an Appointment
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          )}

          {/* Action Buttons */}
          {!isOwnProfile && (
            <View style={[styles.heroActions, { marginTop: 12 }]}>
              {publicProfile.isFollowing ? (
                <SecondaryButton
                  label={followPending ? "..." : "Following"}
                  icon={<Ionicons name="checkmark-outline" size={16} color={C.textPrimary} />}
                  onPress={handleToggleFollow}
                  disabled={followPending}
                  style={styles.heroBtn}
                />
              ) : (
                <PrimaryButton
                  label={followPending ? "..." : "Follow"}
                  icon={<Ionicons name="person-add-outline" size={16} color="#FFFFFF" />}
                  onPress={handleToggleFollow}
                  disabled={followPending}
                  style={styles.heroBtn}
                />
              )}

              {/* Ask Button — hidden if provider turned Ask off */}
              {isAskEnabled && (
                <TouchableOpacity
                  style={styles.askBtn}
                  onPress={handleAskProvider}
                  disabled={askLoading}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`Ask ${providerDisplayName}`}
                >
                  {askLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="chatbubbles-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.askBtnText} allowFontScaling={false}>
                        Ask
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              <IconButton
                icon={<Ionicons name="share-social-outline" size={18} color={C.iconPrimary} />}
                onPress={handleShareProfile}
                accessibilityLabel="Share profile"
              />
            </View>
          )}

          {/* Circles */}
          {userCircles && userCircles.length > 0 && (
            <View style={{ marginTop: 18 }}>
              <Text
                style={{
                  fontFamily: "Roboto_700Bold",
                  fontSize: 15,
                  fontWeight: "700",
                  color: "#FFFFFF",
                  marginBottom: 10,
                }}
                allowFontScaling={false}
              >
                Circles ({userCircles.length})
              </Text>
              <View style={{ paddingTop: 6, gap: 6 }}>
                {userCircles.map((circle: any) => (
                  <MyCirclesRow
                    key={circle._id}
                    circle={{
                      _id: circle._id,
                      name: circle.name,
                      description: circle.description,
                      subtitle: circle.subtitle,
                      coverImage: circle.coverImage || circle.coverImageUrl || undefined,
                      currentMembers: circle.currentMembers ?? 0,
                      memberAvatars: circle.memberAvatars ?? [],
                      creator: circle.creator ?? {
                        name: providerDisplayName,
                        username: publicProfile.username,
                        avatar: avatarUri,
                        jobTitle: activeSubscription?.jobTitle ?? null,
                        specialization: activeSubscription?.specialization ?? null,
                      },
                    }}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/circle-detail",
                        params: { circleId: circle._id },
                      } as any)
                    }
                  />
                ))}
              </View>
            </View>
          )}
        </View>

        {/* TABS */}
        <View
          style={[
            styles.tabBar,
            { borderTopColor: C.borderSubtle, borderBottomColor: C.borderSubtle },
          ]}
        >
          {visibleTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: active }}
                style={[styles.tabItem, active && [styles.tabItemActive, { borderBottomColor: C.actionPrimary }]]}
              >
                {tab.iconSet === "mci" ? (
                  <MaterialCommunityIcons
                    name={active ? tab.activeIcon : tab.icon}
                    size={20}
                    color={active ? C.iconAccent : C.iconDisabled}
                  />
                ) : (
                  <Ionicons
                    name={active ? tab.activeIcon : tab.icon}
                    size={20}
                    color={active ? C.iconAccent : C.iconDisabled}
                  />
                )}
                <Text
                  style={[
                    styles.tabLabel,
                    { color: C.iconDisabled },
                    active && [styles.tabLabelActive, { color: C.iconAccent }],
                  ]}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.tabContent}>{renderTabContent()}</View>
      </ScrollView>

      {/* Guest Auth Prompt Modal */}
      <GuestAuthModal
        visible={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        actionName="ask questions"
      />

      {/* Consultation Payment Sheet */}
      {consultationData && (
        <ConsultationPaymentSheet
          visible={showPayment}
          circleId={consultationData.circleId}
          expertName={consultationData.expertName}
          specialization={consultationData.specialization}
          fee={consultationData.fee}
          currency={consultationData.currency}
          onClose={() => setShowPayment(false)}
          onSuccess={(circleId) => {
            setShowPayment(false);
            router.push({
              pathname: "/(tabs)/circle-chat",
              params: { circleId },
            } as any);
          }}
        />
      )}

      {/* Inline paywall for gated articles */}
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
            router.push({
              pathname: "/(tabs)/article-viewer",
              params: { articleId },
            } as any);
          }
        }}
      />
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  mutedText: { ...typeScale.bodyMD, color: Colors.textMuted },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgSurface,
    borderRadius: radius.radiusLG,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingVertical: spacing.space3,
    paddingHorizontal: spacing.space5,
    marginBottom: spacing.space4,
    width: "100%",
  },
  statItem: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { ...typeScale.headingSM, color: Colors.textPrimary },
  statLabel: { ...typeScale.caption, color: Colors.textMuted },
  statDivider: { width: 1, height: 28, backgroundColor: Colors.borderSubtle },
  heroActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space2,
    width: "100%",
  },
  heroBtn: { flex: 1 },
  askBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: radius.radiusMD,
    backgroundColor: "#0B3B8F",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.7)",
  },
  askBtnText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  tabBar: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    paddingHorizontal: spacing.space2,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    paddingVertical: spacing.space3,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    gap: 3,
  },
  tabItemActive: { borderBottomColor: Colors.actionPrimary },
  tabLabel: { ...typeScale.labelSM, color: Colors.iconDisabled },
  tabLabelActive: { color: Colors.iconAccent },
  tabContent: { minHeight: 200, paddingTop: spacing.space3 },
  listGap: {
    paddingHorizontal: spacing.screenPaddingH,
    gap: spacing.space3,
    paddingBottom: spacing.space4,
  },
  emptyPad: { paddingVertical: spacing.space8 },
  postsListWrap: {
    alignItems: "center",
    paddingBottom: spacing.space4,
  },
  interestsWrap: {
    paddingHorizontal: spacing.screenPaddingH,
    paddingVertical: spacing.space4,
    gap: spacing.space4,
  },
  sectionLabel: {
    ...typeScale.overline,
    color: Colors.textMuted,
    marginBottom: spacing.space3,
    letterSpacing: 1,
  },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  chip: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 13,
    fontWeight: "500" as const,
    color: "#001233",
  },
  followCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#031240",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.55)",
    overflow: "hidden",
    minHeight: 124,
    width: "100%",
  },
  followPhotoPane: {
    width: 124,
    height: 124,
    backgroundColor: "#031240",
    position: "relative",
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  followPhotoImg: {
    width: 124,
    height: 124,
  },
  followPhotoFade: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: 30,
  },
  followPhotoPlaceholder: {
    width: 124,
    height: 124,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#031240",
  },
  followDetailsCol: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 4,
  },
  followName: {
    fontFamily: "Roboto_700Bold",
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "right",
  },
  followSubtitle: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12,
    fontWeight: "500",
    color: "#93C5FD",
    textAlign: "right",
  },
  followRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 2,
  },
  followStarsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  followMetaText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    color: "#B4C2D9",
    textAlign: "right",
  },
  followCertifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#00B33C",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    marginTop: 2,
  },
  followCertifiedText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 9.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  followTime: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11,
    color: "#7E93B8",
    textAlign: "right",
    marginTop: 2,
  },
});
