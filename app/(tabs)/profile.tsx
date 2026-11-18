import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Image,
  TextInput, Share, Dimensions, Pressable, Alert,
} from "react-native";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as SecureStore from "expo-secure-store";
import { Ionicons } from "@expo/vector-icons";
import { verifyPin } from "@/utils/pinHash";
import { useAuthActions } from "@convex-dev/auth/react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Colors } from "@/tokens/colors";
import { useColors } from "@/hooks/useColors";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";
import { typeScale } from "@/tokens/typography";
import { elevation } from "@/tokens/shadows";

import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { AppLoader } from "@/components/AppLoader";
import { PrimaryButton, SecondaryButton, DestructiveButton, GhostButton, IconButton } from "@/components/ui/Button";
import { AppInput, TextareaInput } from "@/components/ui/Input";
import { SettingsRow, EmptyStateCard } from "@/components/ui/Card";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { SectionDivider } from "@/components/ui/Badge";
import { KYCProgressCard } from "@/components/ui/KYCProgressCard";
import { SignatureProviderCard } from "@/components/booking/SignatureProviderCard";
import { ProviderProfileView } from "@/components/provider/ProviderProfileView";
import { ReviewSummary } from "@/components/tier/ReviewSummary";
import { ReviewCard } from "@/components/tier/ReviewCard";
import { LinearGradient } from "expo-linear-gradient";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// ─── Types ────────────────────────────────────────────────────────────────────
type ProfileData = {
  userId: string;
  username: string | null;
  name?: string | null;
  bio?: string | null;
  avatar?: string | null;
  phoneNumber?: string | null;
  detectedCountry?: string | null;
  interests?: string[] | null;
  pinHash?: string | null;
  primaryCurrency?: string | null;
  user?: { email?: string | null } | null;
  stats?: { articles: number; reels: number; followers: number; following: number } | null;
};

type ProfileTab = "reviews" | "posts" | "bookmarks" | "interests" | "followers" | "following";

const INTEREST_OPTIONS = [
  "Health & Wellness", "Fitness", "Nutrition", "Mental Health",
  "Yoga & Meditation", "Sports", "Medical News", "Lifestyle",
  "Parenting", "Relationships", "Personal Finance", "Career Growth",
];

const TABS: { key: ProfileTab; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { key: "reviews",    icon: "star-outline",       activeIcon: "star",        label: "Reviews" },
  { key: "posts",      icon: "grid-outline",       activeIcon: "grid",        label: "Posts" },
  { key: "bookmarks",  icon: "bookmark-outline",   activeIcon: "bookmark",    label: "Saved" },
  { key: "interests",  icon: "heart-outline",      activeIcon: "heart",       label: "Topics" },
  { key: "followers",  icon: "people-outline",     activeIcon: "people",      label: "Followers" },
  { key: "following",  icon: "person-add-outline", activeIcon: "person-add",  label: "Following" },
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

// ─── Styles (defined before component so they are in scope) ──────────────────
const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  mutedText: { ...typeScale.bodyMD, color: Colors.textMuted },
  cardOverride: { overflow: "visible" },

  // Hero
  hero: {
    alignItems: "center",
    paddingHorizontal: spacing.screenPaddingH,
    paddingBottom: spacing.space6,
    backgroundColor: Colors.bgBase,
  },
  avatarWrap: {
    width: 88, height: 88,
    borderRadius: radius.radiusFull,
    marginBottom: spacing.space3,
    position: "relative",
  },
  avatar: {
    width: 88, height: 88,
    borderRadius: radius.radiusFull,
    borderWidth: 3,
    borderColor: Colors.actionPrimary,
  },
  avatarPlaceholder: {
    width: 88, height: 88,
    borderRadius: radius.radiusFull,
    backgroundColor: Colors.bgElevated,
    borderWidth: 3,
    borderColor: Colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  cameraOverlay: {
    position: "absolute", bottom: 2, right: 2,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: Colors.actionPrimary,
    alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: Colors.bgBase,
  },
  heroName: { ...typeScale.headingLG, color: Colors.textPrimary, marginBottom: 4 },
  heroMeta: {
    flexDirection: "row", alignItems: "center",
    gap: spacing.space2, marginBottom: 6,
    flexWrap: "wrap", justifyContent: "center",
  },
  heroUsername: { ...typeScale.bodySM, color: Colors.textMuted },
  rolePill: {
    flexDirection: "row", alignItems: "center", gap: 3,
    borderRadius: radius.radiusFull, borderWidth: 1,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  rolePillText: { fontSize: 10, fontWeight: "700" as const },
  rolePillUser: {
    backgroundColor: Colors.bgElevated,
    borderRadius: radius.radiusFull,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  rolePillUserText: { fontSize: 10, color: Colors.textMuted, fontWeight: "600" as const },
  jobBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.goldBorder,
    borderRadius: radius.radiusFull,
    paddingHorizontal: spacing.space2, paddingVertical: 3,
    marginBottom: 6,
  },
  jobBadgeText: { fontSize: 11, color: Colors.textGold, fontWeight: "600" as const },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: spacing.space3 },
  locationText: { ...typeScale.bodySM, color: Colors.textMuted },
  statsRow: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgSurface,
    borderRadius: radius.radiusLG,
    borderWidth: 1, borderColor: Colors.borderSubtle,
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
    flexDirection: "row", alignItems: "center",
    gap: spacing.space2, width: "100%",
  },
  heroBtn: { flex: 1 },

  // Bio
  bioSection: {
    paddingHorizontal: spacing.screenPaddingH,
    paddingVertical: spacing.space4,
    gap: spacing.space3,
  },
  bioText: { ...typeScale.bodyMD, color: Colors.textSecondary, lineHeight: 22 },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.space2, alignItems: "center" },
  chip: {
    backgroundColor: Colors.bgPrimarySubtle,
    borderWidth: 1, borderColor: Colors.borderFilled,
    borderRadius: radius.radiusFull,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  chipText: { ...typeScale.caption, fontWeight: "600" as const, color: Colors.actionPrimary },

  // Edit form
  editSection: {
    paddingHorizontal: spacing.screenPaddingH,
    paddingVertical: spacing.space5,
  },
  editSectionTitle: { ...typeScale.headingMD, color: Colors.textPrimary, marginBottom: spacing.space5 },
  fieldLabel: {
    ...typeScale.bodySM, fontWeight: "600" as const,
    color: Colors.textSecondary,
    marginBottom: spacing.space2, marginTop: spacing.space2,
  },
  interestGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.space2, marginBottom: spacing.space5 },
  interestTag: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderDefault,
    borderRadius: radius.radiusFull,
    paddingHorizontal: 14, paddingVertical: 7,
  },
  interestTagSelected: { backgroundColor: Colors.actionPrimary, borderColor: Colors.actionPrimary },
  interestTagText: { ...typeScale.bodySM, color: Colors.textMuted },
  interestTagTextSelected: { color: "#FFFFFF", fontWeight: "600" as const },
  editBtnRow: { flexDirection: "row", gap: spacing.space3, marginTop: spacing.space2 },
  editBtnHalf: { flex: 1 },

  // Tab bar
  tabBar: {
    borderTopWidth: 1, borderTopColor: Colors.borderSubtle,
    borderBottomWidth: 1, borderBottomColor: Colors.borderSubtle,
  },
  tabBarContent: { paddingHorizontal: spacing.space2 },
  tabItem: {
    alignItems: "center",
    paddingHorizontal: spacing.space4, paddingVertical: spacing.space3,
    borderBottomWidth: 2, borderBottomColor: "transparent",
    gap: 3,
  },
  tabItemActive: { borderBottomColor: Colors.actionPrimary },
  tabLabel: { ...typeScale.labelSM, color: Colors.iconDisabled },
  tabLabelActive: { color: Colors.iconAccent },
  tabContent: { minHeight: 200, paddingTop: spacing.space3 },

  // Post cards
  listGap: {
    paddingHorizontal: spacing.screenPaddingH,
    gap: spacing.space3,
    paddingBottom: spacing.space4,
  },
  postCard: {
    flexDirection: "row", gap: spacing.space3,
    backgroundColor: Colors.bgSurface,
    borderRadius: radius.radiusMD,
    borderWidth: 1, borderColor: Colors.borderSubtle,
    padding: spacing.space3,
  },
  postThumb: { width: 72, height: 72, borderRadius: radius.radiusSM, flexShrink: 0 },
  postThumbPlaceholder: { backgroundColor: Colors.bgElevated, alignItems: "center", justifyContent: "center" },
  postInfo: { flex: 1, gap: 4 },
  postTitleRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.space2 },
  postTitle: { ...typeScale.headingSM, fontSize: 14, color: Colors.textPrimary, flex: 1 },
  tagRow: { flexDirection: "row", gap: 6 },
  tagChip: {
    backgroundColor: Colors.statusInfoBg,
    borderRadius: radius.radiusXS,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  tagChipText: { fontSize: 10, color: Colors.statusInfo, fontWeight: "600" as const },
  postMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  postMetaText: { ...typeScale.caption, color: Colors.textDisabled },

  // Bookmark cards
  bookmarkCard: {
    backgroundColor: Colors.bgSurface,
    borderRadius: radius.radiusMD,
    borderWidth: 1, borderColor: Colors.borderSubtle,
    padding: spacing.space4, gap: 6,
  },
  bookmarkBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  bookmarkBadgeText: { fontSize: 10, fontWeight: "700" as const },
  bookmarkTitle: { ...typeScale.headingSM, fontSize: 14, color: Colors.textPrimary },
  bookmarkAuthor: { ...typeScale.bodySM, fontSize: 12, color: Colors.textMuted },

  // Interests / stats grid
  interestsWrap: {
    paddingHorizontal: spacing.screenPaddingH,
    paddingVertical: spacing.space4,
    gap: spacing.space4,
  },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.space3 },
  statCard: {
    width: "48%",
    backgroundColor: Colors.bgSurface,
    borderRadius: radius.radiusMD,
    borderWidth: 1, borderColor: Colors.borderSubtle,
    padding: spacing.space4, gap: 4,
  },
  statCardValue: { ...typeScale.headingLG, fontSize: 22 },
  statCardLabel: { ...typeScale.bodySM, fontSize: 12, color: Colors.textMuted },
  interestsFooter: { ...typeScale.bodySM, fontSize: 12, color: Colors.textDisabled, lineHeight: 18 },

  // Follow list
  followRow: {
    flexDirection: "row", alignItems: "center",
    gap: spacing.space3, paddingVertical: spacing.space3,
    borderBottomWidth: 1, borderBottomColor: Colors.borderSubtle,
  },
  followAvatar: {
    width: 44, height: 44,
    borderRadius: radius.radiusFull,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderSubtle,
    alignItems: "center", justifyContent: "center",
    overflow: "hidden", flexShrink: 0,
  },
  followAvatarImg: { width: 44, height: 44, borderRadius: radius.radiusFull },
  followInfo: { flex: 1, gap: 2 },
  followName: { ...typeScale.headingSM, fontSize: 14, color: Colors.textPrimary },
  followUsername: { ...typeScale.bodySM, color: Colors.textMuted },
  followTime: { ...typeScale.caption, color: Colors.textDisabled },

  // Empty state
  emptyPad: { paddingVertical: spacing.space8 },

  // Settings menu
  menuSection: {
    paddingHorizontal: spacing.screenPaddingH,
    paddingVertical: spacing.space5,
  },
  sectionLabel: {
    ...typeScale.overline,
    color: Colors.textMuted,
    marginBottom: spacing.space3,
    letterSpacing: 1,
  },
  menuGroup: {
    backgroundColor: Colors.bgElevated,
    borderRadius: radius.radiusMD,
    overflow: "hidden",
    borderWidth: 1, borderColor: Colors.borderSubtle,
  },

  // Sheet buttons
  sheetBtnRow: { flexDirection: "row", gap: spacing.space3, marginTop: spacing.space2 },
  sheetBtnHalf: { flex: 1 },

  // PIN input
  pinInput: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1.5, borderColor: Colors.borderDefault,
    borderRadius: radius.radiusMD,
    padding: spacing.space4,
    fontSize: 24, color: Colors.textPrimary,
    textAlign: "center", letterSpacing: 12,
    marginBottom: spacing.space4,
  },
});

// ─── Component ────────────────────────────────────────────────────────────────
export default function ProfileTab() {
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuthActions();

  const { userId: paramUserId } = useLocalSearchParams<{ userId?: string }>();
  const currentUser = useQuery(api.users.viewer);
  const isOwnProfile = !paramUserId || paramUserId === currentUser?._id;

  // Personal queries (active when viewing own profile)
  const profileRaw = useQuery(api.profiles.getMyProfile);
  const profile = profileRaw as ProfileData | null | undefined;
  const updateProfile = useMutation(api.profiles.updateProfile);
  const generateUploadUrl = useMutation(api.profiles.generateUploadUrl);
  const profilePictureUrl = useQuery(
    api.profiles.getProfilePictureUrl,
    profile?.avatar ? { storageId: profile.avatar } : "skip"
  );
  const myArticles = useQuery(api.profiles.getMyArticles);
  const bookmarks = useQuery(api.engagement.getUserBookmarks);
  const mySubscription = useQuery(api.bookingSubscribers.getMySubscription);
  const comprehensiveInterests = useQuery(
    api.userInterests.getComprehensiveUserInterests,
    profile?.userId ? { userId: profile.userId as any } : "skip"
  );
  const myFollowers = useQuery(api.profiles.getMyFollowers);
  const myFollowing = useQuery(api.profiles.getMyFollowing);
  const myRoles = useQuery(api.moderation.getMyRoles);
  const isModerator = useQuery(api.moderation.amIModerator);
  const isAdmin = useQuery(api.moderation.amIAdmin);
  const needsSetup = useQuery(api.moderationQueries.needsModerationSetup);
  const setupModeration = useMutation(api.setupModeration.setupModerationSystem);
  const deleteArticle = useMutation(api.articles.deleteArticle);
  const deleteProfilePicture = useMutation(api.profiles.deleteProfilePicture);

  // Public provider queries (active when viewing another provider's profile)
  const publicProfile = useQuery(
    api.profiles.getProfileByUserId,
    !isOwnProfile && paramUserId ? { userId: paramUserId as Id<"users"> } : "skip"
  );
  const providerArticles = useQuery(
    api.articles.getArticlesByAuthor,
    !isOwnProfile && paramUserId ? { authorId: paramUserId as Id<"users"> } : "skip"
  );
  const providerReels = useQuery(
    api.reels.getReelsByAuthor,
    !isOwnProfile && paramUserId ? { authorId: paramUserId as Id<"users"> } : "skip"
  );
  const providerFollowers = useQuery(
    api.follows.getFollowers,
    !isOwnProfile && paramUserId ? { userId: paramUserId as Id<"users"> } : "skip"
  );
  const providerFollowing = useQuery(
    api.follows.getFollowing,
    !isOwnProfile && paramUserId ? { userId: paramUserId as Id<"users"> } : "skip"
  );
  const followUser = useMutation(api.follows.followUser);
  const [followPending, setFollowPending] = useState(false);

  const viewedUserId = isOwnProfile ? currentUser?._id : (paramUserId as Id<"users"> | undefined);
  const userCircles = useQuery(
    api.circles.getCirclesByUserId,
    viewedUserId ? { userId: viewedUserId } : "skip"
  );
  const myReviews = useQuery(
    api.providerReviews.getProviderReviews,
    isOwnProfile && currentUser?._id && mySubscription
      ? { providerId: currentUser._id, limit: 50 }
      : "skip"
  );
  const myReviewSummary = useQuery(
    api.providerReviews.getProviderReviewSummary,
    isOwnProfile && currentUser?._id && mySubscription
      ? { providerId: currentUser._id }
      : "skip"
  );
  const replyToReview = useMutation(api.providerReviews.replyToReview);

  const handleToggleFollow = async () => {
    if (followPending || !paramUserId) return;
    setFollowPending(true);
    try {
      await followUser({ followingId: paramUserId as Id<"users"> });
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Could not update follow status.");
    } finally {
      setFollowPending(false);
    }
  };

  React.useEffect(() => {
    if (isOwnProfile) {
      // Auto-ensure first user admin role is set up when own profile mounts
      setupModeration().catch(() => {});
    }
  }, [isOwnProfile]);

  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
  const [isEditing, setIsEditing] = useState(false);
  const [showInterestsExpanded, setShowInterestsExpanded] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [showPinSheet, setShowPinSheet] = useState(false);
  const [showSignOutSheet, setShowSignOutSheet] = useState(false);

  const usernameCheck = useQuery(
    api.profiles.checkUsernameAvailability,
    isOwnProfile && isEditing && usernameInput.length >= 3
      ? { username: usernameInput, excludeSelf: true }
      : "skip"
  );

  React.useEffect(() => {
    if (isOwnProfile && profile) {
      setDisplayName(profile.name || "");
      setUsernameInput(profile.username || "");
      setBio(profile.bio || "");
      setInterests(profile.interests || []);
    }
  }, [isOwnProfile, profile]);

  const toggleInterest = (interest: string) =>
    setInterests((prev) =>
      prev.includes(interest) ? prev.filter((i) => i !== interest) : [...prev, interest]
    );

  const handlePickImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") {
        Alert.alert("Permission Required", "Please allow access to your photo library");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"] as any,
        allowsEditing: true,
        aspect: [1, 1] as [number, number],
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]) await uploadProfilePicture(result.assets[0].uri);
    } catch (e: any) {
      Alert.alert("Error", "Failed to pick image: " + (e.message || "Unknown error"));
    }
  };

  const uploadProfilePicture = async (uri: string) => {
    setIsUploadingImage(true);
    try {
      const uploadUrl = await generateUploadUrl();
      const response = await fetch(uri);
      const blob = await response.blob();
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": blob.type },
        body: blob,
      });
      if (!uploadResponse.ok) throw new Error("Upload failed: " + uploadResponse.status);
      const { storageId } = await uploadResponse.json();
      await updateProfile({ avatar: storageId });
      Alert.alert("Success", "Profile picture updated");
    } catch (e: any) {
      Alert.alert("Error", "Failed to upload: " + (e.message || "Unknown error"));
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSave = async () => {
    const normalizedUsername = usernameInput.replace(/^@/, "").toLowerCase().trim();
    if (normalizedUsername !== (profile?.username || "")) {
      if (normalizedUsername.length < 3) {
        Alert.alert("Invalid Username", "Username must be at least 3 characters.");
        return;
      }
      if (!/^[a-z0-9_]+$/.test(normalizedUsername)) {
        Alert.alert("Invalid Username", "Only lowercase letters, numbers, and underscores are allowed.");
        return;
      }
      if (usernameCheck && usernameCheck.available === false) {
        Alert.alert(
          "Username Unavailable",
          usernameCheck.reason === "taken"
            ? "This username is already taken. Please choose another."
            : usernameCheck.reason || "This username is unavailable."
        );
        return;
      }
    }

    setIsLoading(true);
    try {
      await updateProfile({
        name: displayName || undefined,
        bio: bio || undefined,
        interests: interests.length > 0 ? interests : undefined,
        username: normalizedUsername !== (profile?.username || "") ? normalizedUsername : undefined,
      });
      Alert.alert("Success", "Profile updated successfully");
      setIsEditing(false);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to update profile");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    if (profile) {
      setDisplayName(profile.name || "");
      setUsernameInput(profile.username || "");
      setBio(profile.bio || "");
      setInterests(profile.interests || []);
    }
    setIsEditing(false);
  };

  const handleShareProfile = async () => {
    try {
      const shareUrl = profile?.username ? `https://app.ambrosia.africa/${profile.username}` : "https://app.ambrosia.africa";
      await Share.share({
        message: `Check out ${profile?.name || profile?.username || "my"} profile on Ambrosia (@${profile?.username || ""}):\n${shareUrl}`,
        url: shareUrl,
      });
    } catch {}
  };

  const doSignOut = async () => {
    setShowSignOutSheet(false);
    try { await signOut(); } catch (e) { console.error("signOut error:", e); }
    try {
      const authKeys = [
        "__convexAuthJWT_ambrosiaauth",
        "__convexAuthRefreshToken_ambrosiaauth",
        "__convexAuthOAuthVerifier_ambrosiaauth",
        "__convexAuthServerStateFetchTime_ambrosiaauth",
      ];
      await Promise.allSettled(authKeys.map((k) => SecureStore.deleteItemAsync(k)));
      if (typeof window !== "undefined" && window.localStorage)
        authKeys.forEach((k) => window.localStorage.removeItem(k));
    } catch (e) { console.error("Storage clear error:", e); }
    router.replace("/");
  };

  const handlePinSubmit = () => {
    if (!profile?.pinHash) { Alert.alert("Error", "No PIN found"); setShowPinSheet(false); return; }
    if (pinInput.length !== 4) { Alert.alert("Invalid PIN", "Please enter a 4-digit PIN"); return; }
    if (verifyPin(pinInput, profile.pinHash)) {
      setShowPinSheet(false); setPinInput("");
      Alert.alert("PIN Verified", "Your PIN is correct.");
    } else {
      Alert.alert("Incorrect PIN", "The PIN you entered is incorrect."); setPinInput("");
    }
  };

  const handleDeleteArticle = (articleId: Id<"articles">) => {
    Alert.alert("Delete Article", "Are you sure? This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive",
        onPress: async () => {
          try { await deleteArticle({ articleId }); }
          catch (e: any) { Alert.alert("Error", e.message || "Failed to delete article"); }
        },
      },
    ]);
  };

  const handleDeleteProfilePicture = () => {
    if (!profile?.avatar) { Alert.alert("Error", "No profile picture to delete"); return; }
    Alert.alert("Remove Photo", "Remove your profile picture?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove", style: "destructive",
        onPress: async () => {
          try { await deleteProfilePicture(); }
          catch (e: any) { Alert.alert("Error", e.message || "Failed to delete profile picture"); }
        },
      },
    ]);
  };

  if (!isOwnProfile && paramUserId) {
    return (
      <ProviderProfileView
        userId={paramUserId as Id<"users">}
        feedLabel="PROVIDER"
        onBack={() => router.back()}
      />
    );
  }

  const activeProfile = (isOwnProfile ? profile : publicProfile) as any;
  const isProfileLoading = isOwnProfile ? profile === undefined : publicProfile === undefined;

  if (isProfileLoading) return <AppLoader />;
  if (!activeProfile) {
    return (
      <AppBackground style={styles.centered}>
        <TopNav showBackButton={!isOwnProfile} onBack={() => router.back()} feedLabel="PROFILE" />
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          <Text style={[styles.mutedText, { color: C.textMuted }]}>
            {isOwnProfile ? "No profile found. Please sign in again." : "Profile not found."}
          </Text>
        </View>
      </AppBackground>
    );
  }

  const avatarUri = isOwnProfile ? profilePictureUrl : (publicProfile?.avatar || null);
  const activeSubscription = isOwnProfile ? mySubscription : publicProfile?.subscriber;
  const activeRoles = isOwnProfile ? myRoles : (publicProfile?.roles || []);
  const visibleTabs = TABS.filter((t) => {
    if (t.key === "reviews") return !!activeSubscription;
    if (t.key === "bookmarks") return isOwnProfile;
    return true;
  });

  const renderReviews = () => {
    if (myReviews === undefined || myReviewSummary === undefined) {
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    }
    const providerDisplayName = activeProfile?.name || activeProfile?.username || "Provider";
    return (
      <View style={styles.listGap}>
        {myReviewSummary.totalReviews > 0 && <ReviewSummary summary={myReviewSummary} />}
        {myReviews.length === 0 ? (
          <EmptyStateCard
            icon="star-outline"
            title="No reviews yet"
            subtitle="Reviews from patients who booked an appointment with you will appear here."
            style={styles.emptyPad}
          />
        ) : (
          myReviews.map((review: any) => (
            <ReviewCard
              key={review._id}
              review={review}
              providerName={providerDisplayName}
              canReply={isOwnProfile}
              onSubmitReply={async (reviewId, replyText) => {
                await replyToReview({
                  reviewId: reviewId as Id<"providerReviews">,
                  reply: replyText,
                });
              }}
            />
          ))
        )}
      </View>
    );
  };

  // ── Tab renderers ─────────────────────────────────────────────────────────
  const renderPosts = () => {
    if (isOwnProfile) {
      if (myArticles === undefined)
        return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
      if (!myArticles.length)
        return <EmptyStateCard icon="document-text-outline" title="No posts yet" subtitle="Your published articles will appear here." style={styles.emptyPad} />;
      return (
        <View style={styles.listGap}>
          {(myArticles as any[]).map((article) => (
            <TouchableOpacity
              key={article._id}
              style={[styles.postCard, { backgroundColor: C.bgSurface, borderColor: C.borderSubtle }]}
              onPress={() => router.push({ pathname: "/(tabs)/article-viewer", params: { articleId: article._id } } as any)}
              activeOpacity={0.85}
            >
              {article.coverImage
                ? <Image source={{ uri: article.coverImage }} style={styles.postThumb} resizeMode="cover" accessible={false} />
                : <View style={[styles.postThumb, styles.postThumbPlaceholder, { backgroundColor: C.bgElevated }]}><Ionicons name="document-text-outline" size={22} color={C.iconSecondary} /></View>
              }
              <View style={styles.postInfo}>
                <View style={styles.postTitleRow}>
                  <Text style={[styles.postTitle, { color: C.textPrimary }]} numberOfLines={2} allowFontScaling={true}>{article.title}</Text>
                  <Pressable onPress={() => handleDeleteArticle(article._id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Delete article">
                    <Ionicons name="trash-outline" size={15} color={C.statusDanger} />
                  </Pressable>
                </View>
                {article.tags?.length > 0 && (
                  <View style={styles.tagRow}>
                    {(article.tags as string[]).slice(0, 2).map((tag: string) => (
                      <View key={tag} style={[styles.tagChip, { backgroundColor: C.statusInfoBg }]}>
                        <Text style={[styles.tagChipText, { color: C.statusInfo }]} allowFontScaling={false}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                )}
                <View style={styles.postMeta}>
                  <Ionicons name="eye-outline" size={12} color={C.iconDisabled} />
                  <Text style={[styles.postMetaText, { color: C.textDisabled }]} allowFontScaling={false}>{article.views ?? 0} views</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      );
    }

    // Public Provider posts (Articles + Reels)
    const articlesLoading = providerArticles === undefined;
    const reelsLoading = providerReels === undefined;
    if (articlesLoading || reelsLoading) {
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    }

    const combinedPosts = [
      ...(providerArticles || []).map((a: any) => ({ ...a, postType: "article" })),
      ...(providerReels || []).map((r: any) => ({ ...r, postType: "reel" })),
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

    return (
      <View style={styles.listGap}>
        {combinedPosts.map((post: any) => {
          const isReel = post.postType === "reel";
          return (
            <TouchableOpacity
              key={post._id}
              style={[styles.postCard, { backgroundColor: C.bgSurface, borderColor: C.borderSubtle }]}
              onPress={() => {
                if (isReel) {
                  router.push({ pathname: "/(tabs)/reel-viewer", params: { reelId: post._id } } as any);
                } else {
                  router.push({ pathname: "/(tabs)/article-viewer", params: { articleId: post._id } } as any);
                }
              }}
              activeOpacity={0.85}
            >
              {post.coverImage || post.thumbnailUrl ? (
                <Image source={{ uri: post.coverImage || post.thumbnailUrl }} style={styles.postThumb} resizeMode="cover" accessible={false} />
              ) : (
                <View style={[styles.postThumb, styles.postThumbPlaceholder, { backgroundColor: C.bgElevated }]}>
                  <Ionicons name={isReel ? "play-circle-outline" : "document-text-outline"} size={22} color={C.iconSecondary} />
                </View>
              )}
              <View style={styles.postInfo}>
                <View style={styles.postTitleRow}>
                  <Text style={[styles.postTitle, { color: C.textPrimary }]} numberOfLines={2} allowFontScaling={true}>
                    {post.title || post.caption || "Untitled"}
                  </Text>
                </View>
                <View style={styles.tagRow}>
                  <View style={[styles.tagChip, { backgroundColor: isReel ? Colors.palette.primaryCoral + "22" : C.statusInfoBg }]}>
                    <Text style={[styles.tagChipText, { color: isReel ? Colors.palette.primaryCoral : C.statusInfo }]} allowFontScaling={false}>
                      {isReel ? "Pulse" : "Article"}
                    </Text>
                  </View>
                  {(post.tags as string[] | undefined)?.slice(0, 2).map((tag: string) => (
                    <View key={tag} style={[styles.tagChip, { backgroundColor: C.statusInfoBg }]}>
                      <Text style={[styles.tagChipText, { color: C.statusInfo }]} allowFontScaling={false}>{tag}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.postMeta}>
                  <Ionicons name="eye-outline" size={12} color={C.iconDisabled} />
                  <Text style={[styles.postMetaText, { color: C.textDisabled }]} allowFontScaling={false}>
                    {post.views ?? 0} views • {timeAgo(post.createdAt || Date.now())}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderBookmarks = () => {
    if (bookmarks === undefined)
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    if (!bookmarks.length)
      return <EmptyStateCard icon="bookmark-outline" title="No bookmarks yet" subtitle="Articles and reels you save will appear here." style={styles.emptyPad} />;
    return (
      <View style={styles.listGap}>
        {(bookmarks as any[]).map((bm) => (
          <View key={bm._id} style={[styles.bookmarkCard, { backgroundColor: C.bgSurface, borderColor: C.borderSubtle }]}>
            <View style={styles.bookmarkBadge}>
              <Ionicons
                name={bm.type === "reel" ? "play-circle-outline" : "document-text-outline"}
                size={11}
                color={bm.type === "reel" ? Colors.palette.primaryCoral : C.statusInfo}
              />
              <Text style={[styles.bookmarkBadgeText, { color: bm.type === "reel" ? Colors.palette.primaryCoral : C.statusInfo }]} allowFontScaling={false}>
                {bm.type === "reel" ? "Reel" : "Article"}
              </Text>
            </View>
            <Text style={[styles.bookmarkTitle, { color: C.textPrimary }]} numberOfLines={2} allowFontScaling={true}>
              {bm.content?.title || bm.content?.caption || "Untitled"}
            </Text>
            {(bm.content?.author?.name || bm.content?.author?.username) ? (
              <Text style={[styles.bookmarkAuthor, { color: C.textMuted }]} allowFontScaling={true}>
                by {bm.content.author.name || `@${bm.content.author.username}`}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    );
  };

  const renderInterests = () => {
    if (isOwnProfile) {
      if (comprehensiveInterests === undefined)
        return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
      const si = (comprehensiveInterests.dynamicInterests as any)?.socialInteractions;
      const ci = (comprehensiveInterests.dynamicInterests as any)?.contentInteractions;
      const bi = (comprehensiveInterests.dynamicInterests as any)?.bookingInteractions;
      const ni = (comprehensiveInterests.dynamicInterests as any)?.notificationInteractions;
      const sg = comprehensiveInterests.socialGraph as any;
      const stats = [
        { label: "Health Topics",     value: comprehensiveInterests.staticInterests?.length ?? 0, icon: "heart-outline" as const,       color: C.actionPrimary },
        { label: "Following",         value: si?.followingCount ?? 0,                              icon: "person-add-outline" as const,   color: C.statusInfo },
        { label: "Followers",         value: si?.followersCount ?? 0,                              icon: "people-outline" as const,       color: Colors.palette.purple },
        { label: "Content Interests", value: ci?.topContentInterests?.length ?? 0,                 icon: "newspaper-outline" as const,    color: C.statusWarning },
        { label: "Bookings & Events", value: (bi?.clientBookingsCount ?? 0) + (bi?.providerBookingsCount ?? 0), icon: "calendar-outline" as const, color: C.statusSuccess },
        { label: "Social Network",    value: sg?.mutualConnections ?? 0,                           icon: "git-network-outline" as const,  color: Colors.palette.primaryCoral },
        { label: "Engagement",        value: ni?.clickedCount ?? 0,                                icon: "trending-up-outline" as const,  color: C.textGold },
      ];
      return (
        <View style={styles.interestsWrap}>
          <Text style={[styles.sectionLabel, { color: C.textMuted }]} allowFontScaling={false}>Activity Overview</Text>
          <View style={styles.statsGrid}>
            {stats.map((s) => (
              <View key={s.label} style={[styles.statCard, { backgroundColor: C.bgSurface, borderColor: C.borderSubtle }]}>
                <Ionicons name={s.icon} size={18} color={s.color} />
                <Text style={[styles.statCardValue, { color: s.color }]} allowFontScaling={false}>{s.value}</Text>
                <Text style={[styles.statCardLabel, { color: C.textMuted }]} allowFontScaling={true}>{s.label}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.interestsFooter, { color: C.textDisabled }]} allowFontScaling={true}>
            Your interests update automatically based on your activity, helping us surface better content and connections.
          </Text>
        </View>
      );
    }

    const topics = activeProfile?.interests || [];
    if (!topics.length) {
      return (
        <EmptyStateCard
          icon="heart-outline"
          title="No topics listed"
          subtitle="This provider hasn't selected any health topics yet."
          style={styles.emptyPad}
        />
      );
    }

    return (
      <View style={styles.interestsWrap}>
        <Text style={[styles.sectionLabel, { color: C.textMuted }]} allowFontScaling={false}>Health Topics & Specialties</Text>
        <View style={styles.chipsRow}>
          {topics.map((interest: string) => (
            <View key={interest} style={[styles.chip, { backgroundColor: C.bgPrimarySubtle, borderColor: C.borderFilled }]}>
              <Text style={[styles.chipText, { color: C.actionPrimary }]} allowFontScaling={false}>{interest}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderFollowList = (
    list: any[] | undefined,
    emptyIcon: keyof typeof Ionicons.glyphMap,
    emptyTitle: string,
    emptySub: string,
  ) => {
    if (list === undefined)
      return <ActivityIndicator color={C.actionPrimary} style={{ marginTop: 32 }} />;
    if (!list.length)
      return <EmptyStateCard icon={emptyIcon} title={emptyTitle} subtitle={emptySub} style={styles.emptyPad} />;
    return (
      <View style={styles.listGap}>
        {list.map((f) => {
          const targetUserId = f.followerId || f.followingId || f.userId;
          return (
            <TouchableOpacity
              key={f._id}
              style={[styles.followRow, { borderBottomColor: C.borderSubtle }]}
              onPress={() => {
                if (targetUserId) {
                  router.push({ pathname: "/(tabs)/profile", params: { userId: targetUserId } } as any);
                }
              }}
              activeOpacity={0.75}
            >
              <View style={[styles.followAvatar, { backgroundColor: C.bgElevated, borderColor: C.borderSubtle }]}>
                {f.profile?.avatar
                  ? <Image source={{ uri: f.profile.avatar }} style={styles.followAvatarImg} accessible={false} />
                  : <Ionicons name="person" size={20} color={C.iconSecondary} />}
              </View>
              <View style={styles.followInfo}>
                <Text style={[styles.followName, { color: C.textPrimary }]} numberOfLines={1} allowFontScaling={true}>
                  {f.user?.name || f.profile?.name || "Unknown"}
                </Text>
                {f.profile?.username
                  ? <Text style={[styles.followUsername, { color: C.textMuted }]} allowFontScaling={true}>@{f.profile.username}</Text>
                  : null}
                {f.createdAt
                  ? <Text style={[styles.followTime, { color: C.textDisabled }]} allowFontScaling={false}>{timeAgo(f.createdAt)}</Text>
                  : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "reviews":   return renderReviews();
      case "posts":     return renderPosts();
      case "bookmarks": return isOwnProfile ? renderBookmarks() : renderPosts();
      case "interests": return renderInterests();
      case "followers":
        return renderFollowList(
          (isOwnProfile ? myFollowers : providerFollowers) as any[],
          "people-outline",
          "No followers yet",
          isOwnProfile ? "When people follow you, they'll appear here." : "This user doesn't have any followers yet."
        );
      case "following":
        return renderFollowList(
          (isOwnProfile ? myFollowing : providerFollowing) as any[],
          "person-add-outline",
          "Not following anyone",
          isOwnProfile ? "Discover and follow people to see their content." : "This user is not following anyone yet."
        );
    }
  };

  // ── Derived role info ─────────────────────────────────────────────────────
  const roleList = (isOwnProfile ? myRoles : (publicProfile?.roles || [])) as any[] | undefined;
  const isPrimaryAdmin = roleList?.some((r: any) => r.isPrimaryAdmin);
  const hasAdminRole = roleList?.some((r: any) => r.name === "Admin");
  const roleName = roleList?.find((r: any) => r.isPrimaryAdmin)?.name ?? roleList?.[0]?.name;
  const roleColor = isPrimaryAdmin
    ? Colors.palette.purple
    : (isAdmin || hasAdminRole)
    ? C.statusInfo
    : C.statusSuccess;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <AppBackground style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top nav */}
        <TopNav
          hideProfile={isOwnProfile}
          feedLabel={isOwnProfile ? "PROFILE" : "PROVIDER"}
          showBackButton={!isOwnProfile}
          onBack={() => router.back()}
        />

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
            name={activeProfile.name || activeProfile.username || "Ambrosia User"}
            experience={
              activeSubscription?.aboutUser?.match(/(\d+\s*yrs?\s*experience)/i)?.[1] ??
              (activeSubscription ? "Certified Provider" : roleName || "Member")
            }
            location={
              activeSubscription?.practiceLocation ||
              activeProfile.detectedCountry ||
              (activeProfile.username ? `@${activeProfile.username}` : null)
            }
            rating={(activeSubscription as any)?.averageRating ?? 5}
            modesLabel={
              activeSubscription
                ? (activeSubscription as any).consultationModes?.length === 1
                  ? (activeSubscription as any).consultationModes[0] === "ONLINE"
                    ? "Online"
                    : "In-Person"
                  : "Online / In-Person"
                : activeProfile.username
                ? `@${activeProfile.username}`
                : "Ambrosia"
            }
            roleLabel={
              activeSubscription?.jobTitle ||
              activeSubscription?.specialization ||
              (roleList && roleList.length > 0 ? roleName : "Member")
            }
            isCertified={!!activeSubscription}
            avatarUrl={avatarUri}
            showBio
            jobTitle={activeSubscription?.jobTitle}
            bio={activeSubscription?.aboutUser || activeProfile.bio || undefined}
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
                value: isOwnProfile
                  ? (activeProfile.stats?.articles ?? 0)
                  : ((publicProfile?.stats?.articles ?? 0) + (publicProfile?.stats?.reels ?? 0)),
                label: "Posts",
              },
              { value: activeProfile.stats?.followers ?? 0, label: "Followers" },
              { value: activeProfile.stats?.following ?? 0, label: "Following" },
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

          {/* Book an Appointment CTA (when viewing a booking provider from For You / Learn) */}
          {!isOwnProfile && activeSubscription && (
            <TouchableOpacity
              style={{ marginTop: 14, borderRadius: 10, overflow: "hidden" }}
              onPress={() => router.push(`/(tabs)/booking/${paramUserId}` as any)}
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
          {isOwnProfile ? (
            <View style={[styles.heroActions, { marginTop: 14 }]}>
              <SecondaryButton
                label={isUploadingImage ? "Uploading..." : "Change Photo"}
                icon={<Ionicons name="camera-outline" size={16} color={C.actionPrimary} />}
                onPress={handlePickImage}
                disabled={isUploadingImage}
                style={styles.heroBtn}
              />
              <SecondaryButton label="Edit Profile" onPress={() => setIsEditing(true)} style={styles.heroBtn} />
              <IconButton
                icon={<Ionicons name="share-social-outline" size={18} color={C.iconPrimary} />}
                onPress={handleShareProfile}
                accessibilityLabel="Share profile"
              />
              <IconButton
                icon={<Ionicons name="notifications-outline" size={18} color={C.statusInfo} />}
                onPress={() => (router.push as any)("/(tabs)/notification")}
                accessibilityLabel="Notifications"
              />
            </View>
          ) : (
            <View style={[styles.heroActions, { marginTop: 12 }]}>
              {publicProfile?.isFollowing ? (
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
              <IconButton
                icon={<Ionicons name="share-social-outline" size={18} color={C.iconPrimary} />}
                onPress={handleShareProfile}
                accessibilityLabel="Share profile"
              />
            </View>
          )}

          {/* Circles this provider / user is part of */}
          {userCircles && userCircles.length > 0 && (
            <View style={{ marginTop: 18 }}>
              <Text
                style={{
                  fontFamily: "Roboto_700Bold",
                  fontSize: 15,
                  fontWeight: "700",
                  color: "#FFFFFF",
                  marginBottom: 8,
                }}
                allowFontScaling={false}
              >
                Circles ({userCircles.length})
              </Text>
              <View style={{ gap: 8 }}>
                {userCircles.map((circle: any) => (
                  <TouchableOpacity
                    key={circle._id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      backgroundColor: "#031240",
                      borderWidth: 1,
                      borderColor: "rgba(85, 158, 253, 0.65)",
                      borderRadius: 10,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                    }}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/circle-detail",
                        params: { circleId: circle._id },
                      } as any)
                    }
                    activeOpacity={0.85}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text
                        style={{ fontFamily: "Roboto_700Bold", fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" }}
                        numberOfLines={1}
                        allowFontScaling={false}
                      >
                        {circle.name}
                      </Text>
                      <Text
                        style={{ fontFamily: "Roboto_400Regular", fontSize: 11, color: "#93C5FD", marginTop: 2 }}
                        numberOfLines={1}
                        allowFontScaling={false}
                      >
                        {circle.category || "Community"} · {circle.currentMembers ?? 1} members
                      </Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color="#559EFD" />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* KYC PROGRESS & TIER STATUS (Providers only & own profile) */}
        {isOwnProfile && !!mySubscription && <KYCProgressCard profileData={profile} isProvider={true} />}

        {/* PUBLIC PROVIDER LINK / USERNAME CARD */}
        {isOwnProfile && !isEditing && (
          <View
            style={{
              marginHorizontal: 18,
              marginBottom: 14,
              backgroundColor: "#031240",
              borderWidth: 1,
              borderColor: "rgba(85, 158, 253, 0.55)",
              borderRadius: 12,
              padding: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{ fontFamily: "Roboto_700Bold", fontSize: 12, color: "#93C5FD", marginBottom: 2 }}
                allowFontScaling={false}
              >
                Your Public Profile Link
              </Text>
              <Text
                style={{ fontFamily: "Roboto_500Medium", fontSize: 13.5, color: "#FFFFFF" }}
                numberOfLines={1}
                allowFontScaling={false}
              >
                https://app.ambrosia.africa/{profile?.username || "choose-username"}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setIsEditing(true)}
              style={{
                backgroundColor: "#0B3B8F",
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: "rgba(85, 158, 253, 0.55)",
              }}
              activeOpacity={0.85}
            >
              <Text
                style={{ fontFamily: "Roboto_700Bold", fontSize: 12, color: "#FFFFFF" }}
                allowFontScaling={false}
              >
                {profile?.username ? "Change" : "Set Username"}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <SectionDivider />

        {/* EDIT FORM */}
        {isOwnProfile && isEditing && (
          <View style={styles.editSection}>
            <Text style={[styles.editSectionTitle, { color: C.textPrimary }]} allowFontScaling={false}>Edit Profile</Text>
            <AppInput
              label="Display Name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your display name"
              accessibilityLabel="Display name"
            />
            <AppInput
              label="Provider Username"
              value={usernameInput}
              onChangeText={(t) => setUsernameInput(t.replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder="e.g. dr_jude_odi"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Provider username"
            />
            <View style={{ marginTop: -8, marginBottom: 12, paddingHorizontal: 2 }}>
              <Text style={{ fontSize: 12, color: "#93C5FD" }} allowFontScaling={false}>
                Public URL: https://app.ambrosia.africa/{usernameInput || "username"}
              </Text>
              {usernameInput.length > 0 && usernameInput.length < 3 ? (
                <Text style={{ fontSize: 12, color: "#EF4444", marginTop: 3 }} allowFontScaling={false}>
                  Username must be at least 3 characters
                </Text>
              ) : usernameInput.length >= 3 && usernameCheck ? (
                usernameCheck.isCurrent ? (
                  <Text style={{ fontSize: 12, color: "#9CA3AF", marginTop: 3 }} allowFontScaling={false}>
                    Your current username
                  </Text>
                ) : usernameCheck.available ? (
                  <Text style={{ fontSize: 12, color: "#00E600", marginTop: 3 }} allowFontScaling={false}>
                    Username is available
                  </Text>
                ) : (
                  <Text style={{ fontSize: 12, color: "#EF4444", marginTop: 3 }} allowFontScaling={false}>
                    {usernameCheck.reason === "taken"
                      ? "Username is already taken"
                      : usernameCheck.reason || "Username is unavailable"}
                  </Text>
                )
              ) : null}
            </View>
            <TextareaInput
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell people about yourself"
              maxLength={200}
              accessibilityLabel="Bio"
            />
            <Text style={[styles.fieldLabel, { color: C.textSecondary }]} allowFontScaling={false}>Interests</Text>
            <View style={styles.interestGrid}>
              {INTEREST_OPTIONS.map((interest) => {
                const selected = interests.includes(interest);
                return (
                  <Pressable
                    key={interest}
                    onPress={() => toggleInterest(interest)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={interest}
                    accessibilityState={{ checked: selected }}
                    style={[styles.interestTag, { backgroundColor: C.bgElevated, borderColor: C.borderDefault }, selected && [styles.interestTagSelected, { backgroundColor: C.actionPrimary, borderColor: C.actionPrimary }]]}
                  >
                    <Text style={[styles.interestTagText, { color: C.textMuted }, selected && styles.interestTagTextSelected]} allowFontScaling={false}>
                      {interest}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.editBtnRow}>
              <SecondaryButton label="Cancel" onPress={handleCancel} disabled={isLoading} style={styles.editBtnHalf} />
              <PrimaryButton label="Save Changes" onPress={handleSave} loading={isLoading} style={styles.editBtnHalf} />
            </View>
          </View>
        )}

        {/* TABS */}
        {(!isOwnProfile || !isEditing) && (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.tabBar, { borderTopColor: C.borderSubtle, borderBottomColor: C.borderSubtle }]}
              contentContainerStyle={styles.tabBarContent}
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
                    <Ionicons
                      name={active ? tab.activeIcon : tab.icon}
                      size={20}
                      color={active ? C.iconAccent : C.iconDisabled}
                    />
                    <Text style={[styles.tabLabel, { color: C.iconDisabled }, active && [styles.tabLabelActive, { color: C.iconAccent }]]} allowFontScaling={false}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.tabContent}>{renderTabContent()}</View>

            {isOwnProfile && (
              <>
                <SectionDivider style={{ marginTop: 8 }} />

                {/* SETTINGS MENU */}
                <View style={styles.menuSection}>
                  <Text style={[styles.sectionLabel, { color: C.textMuted }]} allowFontScaling={false}>Account</Text>
                  <View style={[styles.menuGroup, { backgroundColor: C.bgElevated, borderColor: C.borderSubtle }]}>
                    <SettingsRow icon="create-outline"       label="Edit Profile"  iconColor={C.iconAccent}   onPress={() => setIsEditing(true)} />
                    <SettingsRow icon="settings-outline"     label="Settings"      iconColor={C.iconAccent}   onPress={() => router.push("/auth/password/ChangePassword")} />
                    <SettingsRow icon="notifications-outline" label="Notifications" iconColor={C.statusInfo}   onPress={() => (router.push as any)("/(tabs)/notification")} />
                    <SettingsRow icon="share-social-outline" label="Share Profile" iconColor={C.statusInfo}   onPress={handleShareProfile} isLast />
                  </View>

                  {(needsSetup || isModerator || isAdmin) && (
                    <>
                      <Text style={[styles.sectionLabel, { marginTop: 16, color: C.textMuted }]} allowFontScaling={false}>Administration</Text>
                      <View style={[styles.menuGroup, { backgroundColor: C.bgElevated, borderColor: C.borderSubtle }]}>
                        {needsSetup && !isModerator && !isAdmin ? (
                          <SettingsRow
                            icon="construct-outline"
                            label="Initialize Admin & Moderation"
                            iconColor={C.statusWarning}
                            onPress={async () => {
                              try {
                                const res = await setupModeration();
                                if (res.success) {
                                  Alert.alert("Success", "Moderation system initialized.");
                                  router.push("/(tabs)/admin/AdminDashboard");
                                } else {
                                  Alert.alert("Notice", res.message || "Failed to set up moderation.");
                                }
                              } catch (e: any) {
                                Alert.alert("Error", e.message || "Setup failed.");
                              }
                            }}
                            isLast
                          />
                        ) : (
                          <SettingsRow
                            icon="shield-checkmark-outline"
                            label="Admin Dashboard"
                            iconColor={Colors.palette.purple}
                            onPress={() => router.push("/(tabs)/admin/AdminDashboard")}
                            isLast
                          />
                        )}
                      </View>
                    </>
                  )}

                  <View style={[styles.menuGroup, { marginTop: 16, backgroundColor: C.bgElevated, borderColor: C.borderSubtle }]}>
                    <SettingsRow
                      icon="log-out-outline"
                      label="Sign Out"
                      iconColor={C.statusDanger}
                      isDestructive
                      showChevron={false}
                      onPress={() => setShowSignOutSheet(true)}
                      isLast
                    />
                  </View>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* SIGN OUT DIALOG */}
      <BottomSheet
        visible={showSignOutSheet}
        onClose={() => setShowSignOutSheet(false)}
        title="Sign Out"
        body="Are you sure you want to sign out of your account?"
        variant="dialog"
      >
        <View style={styles.sheetBtnRow}>
          <SecondaryButton label="Cancel" onPress={() => setShowSignOutSheet(false)} style={styles.sheetBtnHalf} />
          <DestructiveButton label="Sign Out" onPress={doSignOut} style={styles.sheetBtnHalf} />
        </View>
      </BottomSheet>

      {/* PIN SHEET */}
      <BottomSheet
        visible={showPinSheet}
        onClose={() => { setShowPinSheet(false); setPinInput(""); }}
        title="Enter Your PIN"
        body="Enter your 4-digit transaction PIN to continue."
      >
        <TextInput
          style={[styles.pinInput, { backgroundColor: C.bgElevated, borderColor: C.borderDefault, color: C.textPrimary }]}
          value={pinInput}
          onChangeText={(t) => setPinInput(t.replace(/\D/g, "").slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          secureTextEntry
          placeholder="••••"
          placeholderTextColor={C.textDisabled}
          autoFocus
          accessibilityLabel="PIN input"
        />
        <View style={styles.sheetBtnRow}>
          <SecondaryButton label="Cancel" onPress={() => { setShowPinSheet(false); setPinInput(""); }} style={styles.sheetBtnHalf} />
          <PrimaryButton label="Verify" onPress={handlePinSubmit} disabled={pinInput.length !== 4} style={styles.sheetBtnHalf} />
        </View>
      </BottomSheet>
    </AppBackground>
  );
}
