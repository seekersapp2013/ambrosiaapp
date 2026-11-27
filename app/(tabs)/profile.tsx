import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { SignatureProviderCard } from "@/components/booking/SignatureProviderCard";
import { ProviderProfileView } from "@/components/provider/ProviderProfileView";
import { ReviewSummary } from "@/components/tier/ReviewSummary";
import { ReviewCard } from "@/components/tier/ReviewCard";
import signupKycConfig from "@/config/signupKYC.json";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

type ProfileSubView =
  | "main"
  | "personal"
  | "health"
  | "preferences"
  | "articles"
  | "circles"
  | "support"
  | "provider";

type HealthAccordionKey =
  | "medicalConditions"
  | "allergies"
  | "familyHealthHistory"
  | "lifestyleHabits"
  | "otherHealthNotes"
  | "interests";

const GENDER_OPTIONS = ["Female", "Male", "Non-binary", "Prefer not to say"];

const LOCATION_SUGGESTIONS = [
  "Lagos, Nigeria",
  "Abuja, Nigeria",
  "Port Harcourt, Nigeria",
  "London, UK",
  "New York, USA",
  "Toronto, Canada",
  "Accra, Ghana",
  "Nairobi, Kenya",
];

const SIGNUP_HEALTH_INTERESTS: string[] = (() => {
  const steps = Array.isArray((signupKycConfig as any)?.steps)
    ? (signupKycConfig as any).steps
    : [];
  const step5 = steps.find(
    (s: any) =>
      s?.id === "interests" ||
      (Array.isArray(s?.fields) &&
        s.fields.some((f: any) => f?.key === "interests"))
  );
  const field = step5?.fields?.find((f: any) => f?.key === "interests");
  if (Array.isArray(field?.options) && field.options.length > 0) {
    return field.options;
  }
  return [
    "Health & Wellness",
    "Fitness & Exercise",
    "Nutrition & Diet",
    "Mental Health",
    "Yoga & Meditation",
    "Sports Medicine",
    "Medical Research",
    "Lifestyle & Habits",
    "Parenting & Child Health",
    "Relationship Counseling",
    "Diabetes Care",
    "Heart Health",
    "Weight Management",
    "Sleep Optimization",
    "Stress & Anxiety",
  ];
})();

interface HealthSectionMeta {
  key: Exclude<HealthAccordionKey, "interests">;
  label: string;
  placeholder: string;
  suggestions: string[];
}

const HEALTH_SECTIONS: HealthSectionMeta[] = [
  {
    key: "medicalConditions",
    label: "Medical Conditions",
    placeholder: "eg Hypertention, Asthma etc",
    suggestions: [
      "None",
      "Hypertension",
      "Asthma",
      "Diabetes",
      "Arthritis",
      "Migraine",
    ],
  },
  {
    key: "allergies",
    label: "Allergies?",
    placeholder: "eg, Drugs, food, environment",
    suggestions: ["None", "Penicillin", "Peanuts", "Shellfish", "Dust / Pollen", "Latex"],
  },
  {
    key: "familyHealthHistory",
    label: "Family Health History?",
    placeholder: "Conditions that run in your family",
    suggestions: [
      "None known",
      "Heart disease",
      "Diabetes",
      "Hypertension",
      "Cancer",
      "Stroke",
    ],
  },
  {
    key: "lifestyleHabits",
    label: "Lifestyle & Habits",
    placeholder: "smoking, alcohol, exercise, diet...",
    suggestions: [
      "Non-smoker",
      "No alcohol",
      "Regular exercise",
      "Balanced diet",
      "Occasional exercise",
    ],
  },
  {
    key: "otherHealthNotes",
    label: "Other Notes",
    placeholder: "Any other health information",
    suggestions: ["No additional notes", "On daily vitamins", "Recent surgery"],
  },
];

function getInitials(name?: string | null): string {
  if (!name) return "AU";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AU";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfileScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuthActions();
  const params = useLocalSearchParams<{ userId?: string; view?: string }>();

  const currentUser = useQuery(api.users.viewer);
  const myProfileRaw = useQuery(api.profiles.getMyProfile);

  const paramUserId =
    typeof params.userId === "string" && params.userId.length > 0
      ? (params.userId as Id<"users">)
      : undefined;

  const isOwnProfile =
    !paramUserId || (currentUser?._id && paramUserId === currentUser._id);

  const publicProfileRaw = useQuery(
    api.profiles.getProfileByUserId,
    !isOwnProfile && paramUserId ? { userId: paramUserId } : "skip"
  );

  const viewedUserId = isOwnProfile ? currentUser?._id : paramUserId;

  const activeProfile: any = isOwnProfile ? myProfileRaw : publicProfileRaw;

  const rawAvatar = activeProfile?.avatar;
  const avatarIsDirectUrl =
    typeof rawAvatar === "string" &&
    (rawAvatar.startsWith("http://") ||
      rawAvatar.startsWith("https://") ||
      rawAvatar.startsWith("data:") ||
      rawAvatar.startsWith("file:"));

  const profilePictureUrl = useQuery(
    api.profiles.getProfilePictureUrl,
    rawAvatar && !avatarIsDirectUrl ? { storageId: rawAvatar } : "skip"
  );

  // Public provider queries (when viewing another user/provider from For You / Learn / etc.)
  const providerArticles = useQuery(
    api.articles.getArticlesByAuthor,
    !isOwnProfile && paramUserId ? { authorId: paramUserId } : "skip"
  );
  const providerReels = useQuery(
    api.reels.getReelsByAuthor,
    !isOwnProfile && paramUserId ? { authorId: paramUserId } : "skip"
  );
  const providerFollowers = useQuery(
    api.follows.getFollowers,
    !isOwnProfile && paramUserId ? { userId: paramUserId } : "skip"
  );
  const providerFollowing = useQuery(
    api.follows.getFollowing,
    !isOwnProfile && paramUserId ? { userId: paramUserId } : "skip"
  );
  const followUser = useMutation(api.follows.followUser);
  const [followPending, setFollowPending] = useState(false);
  const [publicTab, setPublicTab] = useState<
    "posts" | "topics" | "followers" | "following"
  >("posts");

  const mySubscription = useQuery(
    api.bookingSubscribers.getMySubscription,
    isOwnProfile && currentUser ? {} : "skip"
  );

  const comprehensiveInterests = useQuery(
    api.userInterests.getComprehensiveUserInterests,
    viewedUserId ? { userId: viewedUserId } : "skip"
  );

  const myArticles = useQuery(
    api.profiles.getMyArticles,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const bookmarks = useQuery(
    api.engagement.getUserBookmarks,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const myFollowers = useQuery(
    api.profiles.getMyFollowers,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const myFollowing = useQuery(
    api.profiles.getMyFollowing,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const userCircles = useQuery(
    api.circles.getCirclesByUserId,
    viewedUserId ? { userId: viewedUserId } : "skip"
  );

  const myRoles = useQuery(
    api.moderation.getMyRoles,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const isModerator = useQuery(
    api.moderation.amIModerator,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const isAdmin = useQuery(
    api.moderation.amIAdmin,
    isOwnProfile && currentUser ? {} : "skip"
  );
  const needsSetup = useQuery(
    api.moderationQueries.needsModerationSetup,
    isOwnProfile && currentUser ? {} : "skip"
  );

  // Mutations
  const updateProfile = useMutation(api.profiles.updateProfile);
  const changePassword = useMutation(api.profiles.changePassword);
  const generateUploadUrl = useMutation(api.profiles.generateUploadUrl);
  const deleteProfilePicture = useMutation(api.profiles.deleteProfilePicture);
  const deleteArticle = useMutation(api.articles.deleteArticle);
  const setupModeration = useMutation(api.setupModeration.setupModerationSystem);

  // Navigation / view state
  const [subView, setSubView] = useState<ProfileSubView>("main");
  const [articlesTab, setArticlesTab] = useState<"saved" | "published">("saved");
  const [prefTab, setPrefTab] = useState<
    "settings" | "overview" | "followers" | "following" | "topics"
  >("settings");

  // Personal Information form state
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editGender, setEditGender] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editEmergencyContact, setEditEmergencyContact] = useState("");
  const [editBio, setEditBio] = useState("");

  // Password form state (authenticated users only)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Health profile form state
  const [medicalConditions, setMedicalConditions] = useState("");
  const [allergies, setAllergies] = useState("");
  const [familyHealthHistory, setFamilyHealthHistory] = useState("");
  const [lifestyleHabits, setLifestyleHabits] = useState("");
  const [otherHealthNotes, setOtherHealthNotes] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [customInterestInput, setCustomInterestInput] = useState("");
  const [expandedHealthKeys, setExpandedHealthKeys] = useState<
    Record<HealthAccordionKey, boolean>
  >({
    medicalConditions: false,
    allergies: false,
    familyHealthHistory: false,
    lifestyleHabits: false,
    otherHealthNotes: false,
    interests: true,
  });

  // UI feedback / modal states
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [savingHealth, setSavingHealth] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [genderPickerVisible, setGenderPickerVisible] = useState(false);
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [dobPickerVisible, setDobPickerVisible] = useState(false);
  const [dobMonth, setDobMonth] = useState("Jan");
  const [dobDay, setDobDay] = useState("1");
  const [dobYear, setDobYear] = useState("1990");

  const [confirmRemovePhotoVisible, setConfirmRemovePhotoVisible] = useState(false);
  const [articleToDelete, setArticleToDelete] = useState<Id<"articles"> | null>(null);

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

  const usernameCheck = useQuery(
    api.profiles.checkUsernameAvailability,
    isOwnProfile && subView === "personal" && editUsername.length >= 3
      ? { username: editUsername, excludeSelf: true }
      : "skip"
  );

  // Hydrate form state whenever profile loads or updates
  useEffect(() => {
    if (!myProfileRaw || !isOwnProfile) return;
    setEditName(myProfileRaw.name || currentUser?.name || "");
    setEditUsername(myProfileRaw.username || "");
    setEditDob((myProfileRaw as any).dateOfBirth || "");
    setEditGender((myProfileRaw as any).gender || "");
    setEditEmail((myProfileRaw as any).email || currentUser?.email || "");
    setEditPhone(myProfileRaw.phoneNumber || "");
    setEditLocation(
      (myProfileRaw as any).location || myProfileRaw.detectedCountry || ""
    );
    setEditEmergencyContact((myProfileRaw as any).emergencyContact || "");
    setEditBio(myProfileRaw.bio || "");
    setMedicalConditions((myProfileRaw as any).medicalConditions || "");
    setAllergies((myProfileRaw as any).allergies || "");
    setFamilyHealthHistory((myProfileRaw as any).familyHealthHistory || "");
    setLifestyleHabits((myProfileRaw as any).lifestyleHabits || "");
    setOtherHealthNotes((myProfileRaw as any).otherHealthNotes || "");
    setSelectedInterests(
      Array.isArray(myProfileRaw.interests) ? myProfileRaw.interests : []
    );
  }, [myProfileRaw, currentUser?.email, currentUser?.name, isOwnProfile]);

  useEffect(() => {
    if (params.view === "personal" || params.view === "health" || params.view === "preferences") {
      setSubView(params.view);
    }
  }, [params.view]);

  // Canonicalize legacy /profile?userId=... links to clean /<username> URLs
  useEffect(() => {
    if (isOwnProfile || !paramUserId || !publicProfileRaw?.username) return;
    const cleanUsername = String(publicProfileRaw.username).trim().replace(/^@/, "");
    const reserved = new Set([
      "index",
      "onboarding",
      "auth",
      "profile",
      "for-you",
      "learn",
      "circle",
      "circle-detail",
      "wallet",
      "booking",
      "article-viewer",
      "pulse-viewer",
      "reel-viewer",
      "notification",
    ]);
    if (cleanUsername && !reserved.has(cleanUsername.toLowerCase())) {
      router.replace(`/${cleanUsername}` as any);
    }
  }, [isOwnProfile, paramUserId, publicProfileRaw?.username, router]);

  const showBanner = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
  };

  const resetFormFromProfile = () => {
    if (!myProfileRaw) return;
    setEditName(myProfileRaw.name || currentUser?.name || "");
    setEditDob((myProfileRaw as any).dateOfBirth || "");
    setEditGender((myProfileRaw as any).gender || "");
    setEditEmail((myProfileRaw as any).email || currentUser?.email || "");
    setEditPhone(myProfileRaw.phoneNumber || "");
    setEditLocation(
      (myProfileRaw as any).location || myProfileRaw.detectedCountry || ""
    );
    setEditEmergencyContact((myProfileRaw as any).emergencyContact || "");
    setEditBio(myProfileRaw.bio || "");
    setMedicalConditions((myProfileRaw as any).medicalConditions || "");
    setAllergies((myProfileRaw as any).allergies || "");
    setFamilyHealthHistory((myProfileRaw as any).familyHealthHistory || "");
    setLifestyleHabits((myProfileRaw as any).lifestyleHabits || "");
    setOtherHealthNotes((myProfileRaw as any).otherHealthNotes || "");
    setSelectedInterests(
      Array.isArray(myProfileRaw.interests) ? myProfileRaw.interests : []
    );
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleOpenSubView = (target: ProfileSubView) => {
    setFeedback(null);
    setSubView(target);
  };

  // Profile picture upload (works on mobile & web)
  const handlePickImage = async () => {
    if (!isOwnProfile || !currentUser) {
      showBanner("error", "You must be signed in to update your photo.");
      return;
    }

    try {
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted && Platform.OS !== "web") {
        Alert.alert(
          "Permission Required",
          "Please allow photo library access to upload a profile picture."
        );
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (pickerResult.canceled || !pickerResult.assets?.[0]?.uri) return;

      setUploadingPhoto(true);
      const asset = pickerResult.assets[0];
      const uploadUrl = await generateUploadUrl();
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": asset.mimeType || blob.type || "image/jpeg",
        },
        body: blob,
      });

      if (!uploadResponse.ok) {
        throw new Error("Photo upload failed.");
      }

      const { storageId } = await uploadResponse.json();
      await updateProfile({ avatar: storageId as Id<"_storage"> });
      showBanner("success", "Profile picture updated.");
    } catch (err: any) {
      showBanner("error", err?.message || "Failed to upload profile picture.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleConfirmRemovePhoto = async () => {
    setConfirmRemovePhotoVisible(false);
    try {
      await deleteProfilePicture();
      showBanner("success", "Profile picture removed.");
    } catch (err: any) {
      showBanner("error", err?.message || "Could not remove profile picture.");
    }
  };

  // Authenticated password change handler
  const handleChangePassword = async () => {
    if (!currentUser || !isOwnProfile) {
      showBanner("error", "Unauthorized: You must be signed in.");
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      showBanner("error", "New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showBanner("error", "New password and confirm password do not match.");
      return;
    }

    setChangingPassword(true);
    try {
      await changePassword({ newPassword, confirmPassword });
      setNewPassword("");
      setConfirmPassword("");
      showBanner("success", "Password updated successfully.");
    } catch (err: any) {
      showBanner(
        "error",
        err?.message || "Failed to change password. Please ensure you are signed in."
      );
    } finally {
      setChangingPassword(false);
    }
  };

  // Save personal info (and password if typed)
  const handleSavePersonal = async () => {
    if (!currentUser || !isOwnProfile) {
      showBanner("error", "Unauthorized: Please sign in first.");
      return;
    }

    const wantsPasswordUpdate =
      newPassword.length > 0 || confirmPassword.length > 0;
    if (wantsPasswordUpdate) {
      if (newPassword.length < 8) {
        showBanner("error", "New password must be at least 8 characters long.");
        return;
      }
      if (newPassword !== confirmPassword) {
        showBanner("error", "New password and confirm password do not match.");
        return;
      }
    }

    const normalizedUsername = editUsername.replace(/^@/, "").toLowerCase().trim();
    const currentUsername = (myProfileRaw?.username || "").toLowerCase();
    if (normalizedUsername !== currentUsername) {
      if (normalizedUsername.length < 3) {
        showBanner("error", "Username must be at least 3 characters.");
        return;
      }
      if (!/^[a-z0-9_]+$/.test(normalizedUsername)) {
        showBanner("error", "Username can only contain lowercase letters, numbers, and underscores.");
        return;
      }
      if (usernameCheck && usernameCheck.available === false) {
        showBanner(
          "error",
          usernameCheck.reason === "taken"
            ? "This username is already taken. Please choose another."
            : usernameCheck.reason || "This username is unavailable."
        );
        return;
      }
    }

    setSavingPersonal(true);
    setFeedback(null);
    try {
      await updateProfile({
        name: editName.trim() || undefined,
        username: normalizedUsername !== currentUsername ? normalizedUsername : undefined,
        dateOfBirth: editDob.trim(),
        gender: editGender.trim(),
        email: editEmail.trim() || undefined,
        phoneNumber: editPhone.trim(),
        location: editLocation.trim(),
        emergencyContact: editEmergencyContact.trim(),
        bio: editBio.trim(),
      });

      if (wantsPasswordUpdate) {
        await changePassword({ newPassword, confirmPassword });
        setNewPassword("");
        setConfirmPassword("");
      }

      showBanner(
        "success",
        wantsPasswordUpdate
          ? "Personal information and password saved."
          : "Personal information saved."
      );
    } catch (err: any) {
      showBanner("error", err?.message || "Failed to update personal information.");
    } finally {
      setSavingPersonal(false);
    }
  };

  // Save health profile & signup interests
  const handleSaveHealth = async () => {
    if (!currentUser || !isOwnProfile) {
      showBanner("error", "Unauthorized: Please sign in first.");
      return;
    }

    setSavingHealth(true);
    setFeedback(null);
    try {
      await updateProfile({
        medicalConditions: medicalConditions.trim(),
        allergies: allergies.trim(),
        familyHealthHistory: familyHealthHistory.trim(),
        lifestyleHabits: lifestyleHabits.trim(),
        otherHealthNotes: otherHealthNotes.trim(),
        interests: selectedInterests,
      });
      showBanner("success", "Health profile and interests saved.");
    } catch (err: any) {
      showBanner("error", err?.message || "Failed to save health profile.");
    } finally {
      setSavingHealth(false);
    }
  };

  const handleToggleInterest = (topic: string) => {
    setSelectedInterests((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  };

  const handleAddCustomInterest = () => {
    const cleaned = customInterestInput.trim();
    if (!cleaned) return;
    if (!selectedInterests.some((i) => i.toLowerCase() === cleaned.toLowerCase())) {
      setSelectedInterests((prev) => [...prev, cleaned]);
    }
    setCustomInterestInput("");
  };

  const handleShareProfile = async () => {
    const name = activeProfile?.name || "Ambrosia Member";
    const cleanUsername = activeProfile?.username
      ? String(activeProfile.username).replace(/^@/, "")
      : "";
    const shareUrl = cleanUsername
      ? `https://app.ambrosia.africa/${cleanUsername}`
      : "https://app.ambrosia.africa";
    try {
      await Share.share({
        message: `Check out ${name}${cleanUsername ? ` (@${cleanUsername})` : ""} on Ambrosia:\n${shareUrl}`,
        url: shareUrl,
      });
    } catch {
      showBanner("error", "Could not share profile link.");
    }
  };

  const doSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/");
    } catch (err: any) {
      setSigningOut(false);
      showBanner("error", err?.message || "Failed to sign out.");
    }
  };

  const handleDeleteArticleConfirm = async () => {
    if (!articleToDelete) return;
    const id = articleToDelete;
    setArticleToDelete(null);
    try {
      await deleteArticle({ articleId: id });
      showBanner("success", "Post deleted.");
    } catch (err: any) {
      showBanner("error", err?.message || "Could not delete post.");
    }
  };

  const allInterestTopics = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of SIGNUP_HEALTH_INTERESTS) {
      map.set(item.toLowerCase(), item);
    }
    for (const item of selectedInterests) {
      if (item && !map.has(item.toLowerCase())) {
        map.set(item.toLowerCase(), item);
      }
    }
    return Array.from(map.values());
  }, [selectedInterests]);

  const roleList = Array.isArray(myRoles) ? myRoles : [];
  const roleName =
    roleList.length > 0 ? String((roleList[0] as any)?.role || roleList[0]) : undefined;

  const displayName =
    activeProfile?.name || currentUser?.name || activeProfile?.username || "Ambrosia User";
  const displayEmail =
    (activeProfile as any)?.email || currentUser?.email || "";
  const upcomingBookingsCount =
    (activeProfile as any)?.stats?.upcomingBookings ?? 0;
  const savedArticlesCount = Array.isArray(bookmarks) ? bookmarks.length : 0;
  const circlesCount = Array.isArray(userCircles) ? userCircles.length : 0;
  const avatarUri = avatarIsDirectUrl
    ? rawAvatar
    : profilePictureUrl || undefined;

  const healthValueMap: Record<
    Exclude<HealthAccordionKey, "interests">,
    { value: string; setValue: (v: string) => void }
  > = {
    medicalConditions: {
      value: medicalConditions,
      setValue: setMedicalConditions,
    },
    allergies: { value: allergies, setValue: setAllergies },
    familyHealthHistory: {
      value: familyHealthHistory,
      setValue: setFamilyHealthHistory,
    },
    lifestyleHabits: { value: lifestyleHabits, setValue: setLifestyleHabits },
    otherHealthNotes: { value: otherHealthNotes, setValue: setOtherHealthNotes },
  };

  const toggleAccordion = (key: HealthAccordionKey) => {
    setExpandedHealthKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Loading state while auth / profile settles
  const isLoading =
    currentUser === undefined ||
    (isOwnProfile && currentUser !== null && myProfileRaw === undefined) ||
    (!isOwnProfile && publicProfileRaw === undefined);

  if (isLoading) {
    return (
      <AppBackground>
        <TopNav hideProfile={false} feedLabel=" " />
        <View style={styles.centeredBox}>
          <ActivityIndicator size="large" color="#559EFD" />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </AppBackground>
    );
  }

  // Strictly block unauthenticated users from viewing or modifying own profile / password APIs
  if (isOwnProfile && !currentUser) {
    return (
      <AppBackground>
        <TopNav hideProfile={false} feedLabel=" " />
        <View style={styles.centeredBox}>
          <View style={styles.authLockCard}>
            <Ionicons name="lock-closed" size={38} color="#559EFD" />
            <Text style={styles.authLockTitle}>Sign in required</Text>
            <Text style={styles.authLockSubtitle}>
              You must be logged in to view your profile, update personal records, or change your password.
            </Text>
            <TouchableOpacity
              style={styles.authSignInBtn}
              onPress={() => router.replace("/")}
            >
              <Text style={styles.authSignInText}>Go to Sign In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AppBackground>
    );
  }

  // Public provider / member profile view when navigating with ?userId=...
  if (!isOwnProfile && paramUserId) {
    return (
      <ProviderProfileView
        userId={paramUserId as Id<"users">}
        feedLabel="PROVIDER"
        onBack={() => history.goBack(router, "/(tabs)/for-you")}
      />
    );
  }

  // Public provider / member profile view fallback
  if (!isOwnProfile) {
    if (!activeProfile) {
      return (
        <AppBackground>
          <TopNav showBackButton={false} feedLabel="PROFILE" />
          <View style={styles.subHeaderRow}>
            <TouchableOpacity
              style={styles.backRowBtn}
              onPress={() => history.goBack(router, "/(tabs)/for-you")}
              accessibilityRole="button"
              accessibilityLabel="Go Back"
            >
              <View style={styles.backCircle}>
                <Ionicons name="arrow-back" size={15} color="#FFFFFF" />
              </View>
              <Text style={styles.backRowLabel}>Back</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.centeredBox}>
            <Ionicons name="person-outline" size={44} color="#559EFD" />
            <Text style={styles.authLockTitle}>Profile not found</Text>
            <TouchableOpacity style={styles.authSignInBtn} onPress={() => history.goBack(router, "/(tabs)/for-you")}>
              <Text style={styles.authSignInText}>Go Back</Text>
            </TouchableOpacity>
          </View>
        </AppBackground>
      );
    }

    const activeSubscription: any = (activeProfile as any)?.subscriber ?? null;
    const publicRoles: any[] = Array.isArray((activeProfile as any)?.roles)
      ? (activeProfile as any).roles
      : [];
    const publicRoleName =
      publicRoles.find((r: any) => r?.isPrimaryAdmin)?.name ||
      publicRoles[0]?.name ||
      publicRoles[0]?.role ||
      (typeof publicRoles[0] === "string" ? publicRoles[0] : undefined);

    const handleToggleFollow = async () => {
      if (followPending || !paramUserId) return;
      if (!currentUser) {
        Alert.alert("Sign in required", "Please sign in to follow this provider.");
        return;
      }
      setFollowPending(true);
      try {
        await followUser({ followingId: paramUserId });
      } catch (err: any) {
        Alert.alert("Error", err?.message ?? "Could not update follow status.");
      } finally {
        setFollowPending(false);
      }
    };

    const combinedPublicPosts = [
      ...(Array.isArray(providerArticles) ? providerArticles : []).map((a: any) => ({
        ...a,
        postType: "article" as const,
      })),
      ...(Array.isArray(providerReels) ? providerReels : []).map((r: any) => ({
        ...r,
        postType: "reel" as const,
      })),
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const publicTopics: string[] = Array.isArray(activeProfile?.interests)
      ? activeProfile.interests
      : Array.isArray(activeSubscription?.specialtiesList)
      ? activeSubscription.specialtiesList
      : [];

    const totalPublicPosts =
      providerArticles !== undefined && providerReels !== undefined
        ? combinedPublicPosts.length
        : (activeProfile?.stats?.articles ?? 0) + (activeProfile?.stats?.reels ?? 0);

    const formatRelativeTime = (ts?: number) => {
      if (!ts) return "Recently";
      const days = Math.floor((Date.now() - ts) / 86400000);
      if (days < 1) return "Today";
      if (days === 1) return "1d ago";
      if (days < 30) return `${days}d ago`;
      const months = Math.floor(days / 30);
      if (months < 12) return `${months}mo ago`;
      return `${Math.floor(months / 12)}y ago`;
    };

    return (
      <AppBackground>
        <TopNav
          showBackButton={false}
          feedLabel={activeSubscription ? "PROVIDER" : "PROFILE"}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: 110 + insets.bottom,
            maxWidth: 480,
            width: "100%",
            alignSelf: "center",
          }}
        >
          <View style={styles.subHeaderRow}>
            <TouchableOpacity
              style={styles.backRowBtn}
              onPress={() => history.goBack(router, "/(tabs)/for-you")}
              accessibilityRole="button"
              accessibilityLabel="Go Back"
            >
              <View style={styles.backCircle}>
                <Ionicons name="arrow-back" size={15} color="#FFFFFF" />
              </View>
              <Text style={styles.backRowLabel}>Back</Text>
            </TouchableOpacity>
          </View>

          {/* HERO — Signature Provider / Profile Card */}
          <View style={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 14 }}>
            {activeSubscription?.specialization ? (
              <Text
                style={{
                  fontFamily: "Roboto_700Bold",
                  fontSize: 20,
                  fontWeight: "700",
                  color: "#00E600",
                  letterSpacing: 0.4,
                  marginBottom: 6,
                }}
                allowFontScaling={false}
              >
                {activeSubscription.specialization.toUpperCase()}
              </Text>
            ) : null}

            <SignatureProviderCard
              name={activeProfile.name || activeProfile.username || "Ambrosia User"}
              experience={
                (activeSubscription as any)?.yearsOfExperience
                  ? `${(activeSubscription as any).yearsOfExperience} yrs experience`
                  : activeSubscription?.aboutUser?.match(/(\d+\s*yrs?\s*experience)/i)?.[1] ??
                    (activeSubscription ? "Certified Provider" : publicRoleName || "Member")
              }
              location={
                activeSubscription?.practiceLocation ||
                activeProfile.detectedCountry ||
                (activeProfile.username ? `@${activeProfile.username}` : null)
              }
              rating={
                (activeSubscription as any)?.tierStars ??
                (activeSubscription as any)?.averageRating ??
                5
              }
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
                (publicRoleName || "Member")
              }
              isCertified={Boolean(
                (activeSubscription as any)?.isCertified ?? !!activeSubscription
              )}
              avatarUrl={avatarUri}
              showBio
              jobTitle={activeSubscription?.jobTitle}
              bio={activeSubscription?.aboutUser || activeProfile.bio || undefined}
              specialties={(activeSubscription as any)?.specialtiesList}
              languages={(activeSubscription as any)?.languages}
            />

            {/* Stats Strip (Posts | Followers | Following) */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#081B44",
                borderWidth: 1,
                borderColor: "rgba(85, 158, 253, 0.55)",
                borderRadius: 14,
                paddingVertical: 12,
                marginTop: 14,
              }}
            >
              {[
                { key: "posts" as const, value: totalPublicPosts, label: "Posts" },
                {
                  key: "followers" as const,
                  value: activeProfile.stats?.followers ?? 0,
                  label: "Followers",
                },
                {
                  key: "following" as const,
                  value: activeProfile.stats?.following ?? 0,
                  label: "Following",
                },
              ].map((stat, idx, arr) => (
                <React.Fragment key={stat.label}>
                  <TouchableOpacity
                    style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
                    onPress={() => setPublicTab(stat.key)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={{
                        fontFamily: "Roboto_700Bold",
                        fontSize: 18,
                        fontWeight: "700",
                        color: "#FFFFFF",
                      }}
                      allowFontScaling={false}
                    >
                      {stat.value}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        color: publicTab === stat.key ? "#2CE51A" : "#93C5FD",
                        fontWeight: "600",
                        marginTop: 2,
                      }}
                      allowFontScaling={false}
                    >
                      {stat.label}
                    </Text>
                  </TouchableOpacity>
                  {idx < arr.length - 1 && (
                    <View
                      style={{
                        width: 1,
                        height: 28,
                        backgroundColor: "rgba(85, 158, 253, 0.28)",
                      }}
                    />
                  )}
                </React.Fragment>
              ))}
            </View>

            {/* Book an Appointment CTA (for providers) */}
            {activeSubscription ? (
              <TouchableOpacity
                style={{ marginTop: 14, borderRadius: 12, overflow: "hidden" }}
                onPress={() => router.push(`/(tabs)/booking/${paramUserId}` as any)}
                activeOpacity={0.88}
                accessibilityRole="button"
                accessibilityLabel="Book an Appointment"
              >
                <LinearGradient
                  colors={["#2CE51A", "#07501C"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    paddingVertical: 13,
                  }}
                >
                  <Ionicons name="calendar-outline" size={18} color="#FFFFFF" />
                  <Text
                    style={{
                      fontFamily: "Roboto_700Bold",
                      fontSize: 15.5,
                      fontWeight: "700",
                      color: "#FFFFFF",
                    }}
                    allowFontScaling={false}
                  >
                    Book an Appointment
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : null}

            {/* Follow / Following + Share Profile Action Row */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                marginTop: 12,
              }}
            >
              <TouchableOpacity
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  paddingVertical: 11,
                  borderRadius: 12,
                  backgroundColor: activeProfile.isFollowing ? "#10357E" : "#559EFD",
                  borderWidth: 1,
                  borderColor: "rgba(85, 158, 253, 0.65)",
                }}
                onPress={handleToggleFollow}
                disabled={followPending}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={activeProfile.isFollowing ? "Unfollow" : "Follow"}
              >
                <Ionicons
                  name={activeProfile.isFollowing ? "checkmark-circle" : "person-add"}
                  size={17}
                  color={activeProfile.isFollowing ? "#2CE51A" : "#001233"}
                />
                <Text
                  style={{
                    fontFamily: "Roboto_700Bold",
                    fontSize: 14,
                    fontWeight: "700",
                    color: activeProfile.isFollowing ? "#FFFFFF" : "#001233",
                  }}
                  allowFontScaling={false}
                >
                  {followPending
                    ? "Updating..."
                    : activeProfile.isFollowing
                    ? "Following"
                    : "Follow"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: "#081B44",
                  borderWidth: 1,
                  borderColor: "rgba(85, 158, 253, 0.55)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onPress={handleShareProfile}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Share profile"
              >
                <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Circles this provider / member belongs to */}
          {Array.isArray(userCircles) && userCircles.length > 0 ? (
            <View style={{ paddingHorizontal: 18, marginBottom: 14 }}>
              <Text style={styles.sectionHeaderTitle}>
                Circles ({userCircles.length})
              </Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {userCircles.map((circle: any) => (
                  <TouchableOpacity
                    key={circle._id}
                    style={styles.subCardItem}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/circle-detail",
                        params: { circleId: circle._id },
                      } as any)
                    }
                    activeOpacity={0.85}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                      <Ionicons name="people-circle-outline" size={22} color="#559EFD" />
                      <Text style={styles.subCardTitle} numberOfLines={1}>
                        {circle.name}
                      </Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {/* Content Tabs: Posts | Topics | Followers | Following */}
          <View style={{ paddingHorizontal: 18 }}>
            <View
              style={{
                flexDirection: "row",
                backgroundColor: "#081B44",
                borderRadius: 12,
                padding: 4,
                borderWidth: 1,
                borderColor: "rgba(85, 158, 253, 0.45)",
                marginBottom: 14,
              }}
            >
              {(
                [
                  { key: "posts", label: "Posts", icon: "grid-outline" },
                  { key: "topics", label: "Topics", icon: "heart-outline" },
                  { key: "followers", label: "Followers", icon: "people-outline" },
                  { key: "following", label: "Following", icon: "person-add-outline" },
                ] as const
              ).map((tab) => {
                const isActive = publicTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                      paddingVertical: 9,
                      borderRadius: 9,
                      backgroundColor: isActive ? "#FFFFFF" : "transparent",
                    }}
                    onPress={() => setPublicTab(tab.key)}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={tab.icon}
                      size={14}
                      color={isActive ? "#0B2253" : "#93C5FD"}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: isActive ? "#0B2253" : "#FFFFFF",
                      }}
                      allowFontScaling={false}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Tab 1: Posts (Articles + Reels) */}
            {publicTab === "posts" && (
              <View style={{ gap: 10 }}>
                {providerArticles === undefined || providerReels === undefined ? (
                  <View style={{ paddingVertical: 28, alignItems: "center" }}>
                    <ActivityIndicator size="small" color="#559EFD" />
                  </View>
                ) : combinedPublicPosts.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: "#081B44",
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: "rgba(85, 158, 253, 0.4)",
                      padding: 24,
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Ionicons name="document-text-outline" size={32} color="#559EFD" />
                    <Text
                      style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}
                      allowFontScaling={false}
                    >
                      No content yet
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        color: "#93C5FD",
                        textAlign: "center",
                      }}
                      allowFontScaling={false}
                    >
                      This creator hasn&apos;t published any articles or pulses yet.
                    </Text>
                  </View>
                ) : (
                  combinedPublicPosts.map((post: any) => {
                    const isReel = post.postType === "reel";
                    const thumbUri =
                      post.coverImageUrl ||
                      (typeof post.coverImage === "string" &&
                      post.coverImage.startsWith("http")
                        ? post.coverImage
                        : null) ||
                      post.posterUrl ||
                      post.thumbnailUrl ||
                      null;

                    return (
                      <TouchableOpacity
                        key={`${post.postType}-${post._id}`}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                          backgroundColor: "#081B44",
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: "rgba(85, 158, 253, 0.45)",
                          padding: 12,
                        }}
                        onPress={() => {
                          if (isReel) {
                            router.push({
                              pathname: "/(tabs)/reel-viewer",
                              params: { reelId: post._id },
                            } as any);
                          } else {
                            router.push({
                              pathname: "/(tabs)/article-viewer",
                              params: { articleId: post._id },
                            } as any);
                          }
                        }}
                        activeOpacity={0.85}
                      >
                        {thumbUri ? (
                          <Image
                            source={{ uri: thumbUri }}
                            style={{
                              width: 66,
                              height: 66,
                              borderRadius: 10,
                              backgroundColor: "#10357E",
                            }}
                            resizeMode="cover"
                          />
                        ) : (
                          <View
                            style={{
                              width: 66,
                              height: 66,
                              borderRadius: 10,
                              backgroundColor: "#10357E",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Ionicons
                              name={isReel ? "videocam-outline" : "newspaper-outline"}
                              size={24}
                              color="#559EFD"
                            />
                          </View>
                        )}

                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <View
                              style={{
                                backgroundColor: isReel
                                  ? "rgba(214, 10, 29, 0.25)"
                                  : "rgba(44, 229, 26, 0.2)",
                                borderWidth: 1,
                                borderColor: isReel ? "#D60A1D" : "#2CE51A",
                                paddingHorizontal: 7,
                                paddingVertical: 2,
                                borderRadius: 6,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: "700",
                                  color: isReel ? "#FCA5A5" : "#2CE51A",
                                  textTransform: "uppercase",
                                }}
                                allowFontScaling={false}
                              >
                                {isReel ? "Pulse" : "Article"}
                              </Text>
                            </View>
                            <Text
                              style={{ fontSize: 11, color: "#93C5FD" }}
                              allowFontScaling={false}
                            >
                              {formatRelativeTime(post.createdAt)}
                            </Text>
                          </View>

                          <Text
                            style={{
                              fontSize: 14,
                              fontWeight: "700",
                              color: "#FFFFFF",
                            }}
                            numberOfLines={2}
                          >
                            {post.title || post.caption || "Untitled"}
                          </Text>

                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Ionicons name="eye-outline" size={13} color="#93C5FD" />
                            <Text
                              style={{ fontSize: 11.5, color: "#93C5FD" }}
                              allowFontScaling={false}
                            >
                              {post.views ?? 0} views
                            </Text>
                          </View>
                        </View>

                        <Ionicons name="chevron-forward" size={18} color="#559EFD" />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {/* Tab 2: Topics / Specialties */}
            {publicTab === "topics" && (
              <View
                style={{
                  backgroundColor: "#081B44",
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: "rgba(85, 158, 253, 0.45)",
                  padding: 16,
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "700",
                    color: "#FFFFFF",
                    marginBottom: 12,
                  }}
                  allowFontScaling={false}
                >
                  Health Topics & Specialties
                </Text>
                {publicTopics.length === 0 ? (
                  <Text style={{ fontSize: 13, color: "#93C5FD" }}>
                    No health topics or specialties listed yet.
                  </Text>
                ) : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {publicTopics.map((topic) => (
                      <View
                        key={topic}
                        style={{
                          backgroundColor: "#10357E",
                          borderWidth: 1,
                          borderColor: "rgba(85, 158, 253, 0.55)",
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 20,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: "600",
                            color: "#FFFFFF",
                          }}
                          allowFontScaling={false}
                        >
                          {topic}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* Tab 3 & 4: Followers / Following */}
            {(publicTab === "followers" || publicTab === "following") && (
              <View style={{ gap: 8 }}>
                {(() => {
                  const list =
                    publicTab === "followers" ? providerFollowers : providerFollowing;
                  if (list === undefined) {
                    return (
                      <View style={{ paddingVertical: 28, alignItems: "center" }}>
                        <ActivityIndicator size="small" color="#559EFD" />
                      </View>
                    );
                  }
                  if (!Array.isArray(list) || list.length === 0) {
                    return (
                      <View
                        style={{
                          backgroundColor: "#081B44",
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: "rgba(85, 158, 253, 0.4)",
                          padding: 24,
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Ionicons name="people-outline" size={32} color="#559EFD" />
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: "700",
                            color: "#FFFFFF",
                          }}
                          allowFontScaling={false}
                        >
                          {publicTab === "followers"
                            ? "No followers yet"
                            : "Not following anyone"}
                        </Text>
                      </View>
                    );
                  }
                  return list.map((f: any) => {
                    const targetUserId = f.followerId || f.followingId || f.userId;
                    const itemAvatar =
                      typeof f.profile?.avatar === "string" &&
                      f.profile.avatar.startsWith("http")
                        ? f.profile.avatar
                        : null;
                    const itemName =
                      f.user?.name || f.profile?.name || f.profile?.username || "Member";

                    return (
                      <TouchableOpacity
                        key={f._id}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                          backgroundColor: "#081B44",
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: "rgba(85, 158, 253, 0.45)",
                          padding: 12,
                        }}
                        onPress={() => {
                          if (targetUserId) {
                            router.push({
                              pathname: "/(tabs)/profile",
                              params: { userId: targetUserId },
                            } as any);
                          }
                        }}
                        activeOpacity={0.85}
                      >
                        {itemAvatar ? (
                          <Image
                            source={{ uri: itemAvatar }}
                            style={{ width: 42, height: 42, borderRadius: 21 }}
                          />
                        ) : (
                          <View
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: 21,
                              backgroundColor: "#10357E",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 14,
                                fontWeight: "700",
                                color: "#FFFFFF",
                              }}
                            >
                              {getInitials(itemName)}
                            </Text>
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontSize: 14,
                              fontWeight: "700",
                              color: "#FFFFFF",
                            }}
                            numberOfLines={1}
                          >
                            {itemName}
                          </Text>
                          {f.profile?.username ? (
                            <Text
                              style={{ fontSize: 12, color: "#93C5FD" }}
                              numberOfLines={1}
                            >
                              @{f.profile.username}
                            </Text>
                          ) : null}
                        </View>
                        <Ionicons name="chevron-forward" size={16} color="#559EFD" />
                      </TouchableOpacity>
                    );
                  });
                })()}
              </View>
            )}
          </View>
        </ScrollView>
      </AppBackground>
    );
  }

  return (
    <AppBackground>
      <TopNav hideProfile={false} feedLabel=" " />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 112 + insets.bottom },
        ]}
      >
        {/* Top Sub-header Row: Back ("My Profile") on sub-views + right "Edit Profile" pill */}
        <View style={styles.subHeaderRow}>
          {subView !== "main" ? (
            <TouchableOpacity
              style={styles.backRowBtn}
              onPress={() => handleOpenSubView("main")}
              accessibilityRole="button"
              accessibilityLabel="Back to My Profile"
            >
              <View style={styles.backCircle}>
                <Ionicons name="arrow-back" size={15} color="#FFFFFF" />
              </View>
              <Text style={styles.backRowLabel}>My Profile</Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}

          <TouchableOpacity
            style={styles.editProfilePill}
            onPress={() => handleOpenSubView("personal")}
            accessibilityRole="button"
            accessibilityLabel="Edit Profile"
          >
            <Ionicons name="create-outline" size={15} color="#001233" />
            <Text style={styles.editProfileText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        {/* Shared Profile Hero (matches Images 1, 2, and 3) */}
        <View style={styles.heroContainer}>
          <View style={styles.avatarWrapper}>
            <View style={styles.avatarRing}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
              ) : (
                <LinearGradient
                  colors={["#1E40AF", "#0F2968"]}
                  style={styles.avatarFallback}
                >
                  <Text style={styles.avatarInitials}>{getInitials(displayName)}</Text>
                </LinearGradient>
              )}
            </View>

            <TouchableOpacity
              style={styles.cameraBadge}
              onPress={handlePickImage}
              disabled={uploadingPhoto}
              accessibilityRole="button"
              accessibilityLabel="Upload profile picture"
            >
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="camera" size={17} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.heroName} numberOfLines={2}>
            {displayName}
          </Text>
          {displayEmail ? (
            <Text style={styles.heroEmail} numberOfLines={1}>
              {displayEmail}
            </Text>
          ) : null}

          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedBadgeText}>Verified User</Text>
          </View>
        </View>

        {/* Inline Feedback Banner */}
        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              feedback.type === "success"
                ? styles.feedbackSuccess
                : styles.feedbackError,
            ]}
          >
            <Ionicons
              name={feedback.type === "success" ? "checkmark-circle" : "alert-circle"}
              size={18}
              color={feedback.type === "success" ? "#2CE51A" : "#FF6B6B"}
            />
            <Text style={styles.feedbackText}>{feedback.text}</Text>
            <TouchableOpacity onPress={() => setFeedback(null)}>
              <Ionicons name="close" size={16} color="#CBD5E1" />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* ==================== IMAGE 1: MAIN PROFILE VIEW ==================== */}
        {subView === "main" ? (
          <View>
            {/* 4 Quick-Stat Cards */}
            <View style={styles.statsRow}>
              <TouchableOpacity
                style={styles.statCardOuter}
                onPress={() => router.push("/(tabs)/booking" as any)}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#051438", "#0F3882"]}
                  style={styles.statCardGradient}
                >
                  <Ionicons name="calendar-outline" size={23} color="#FFFFFF" />
                  <Text style={styles.statTitle} numberOfLines={1}>
                    Appointments
                  </Text>
                  <Text style={styles.statSubtext} numberOfLines={1}>
                    {upcomingBookingsCount} Upcoming
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.statCardOuter}
                onPress={() => handleOpenSubView("articles")}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#051438", "#0F3882"]}
                  style={styles.statCardGradient}
                >
                  <Ionicons name="documents-outline" size={23} color="#CBD5E1" />
                  <Text style={styles.statTitleMuted} numberOfLines={1}>
                    Articles
                  </Text>
                  <Text style={styles.statSubtextMuted} numberOfLines={1}>
                    {savedArticlesCount} Saved
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.statCardOuter}
                onPress={() => handleOpenSubView("circles")}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#051438", "#0F3882"]}
                  style={styles.statCardGradient}
                >
                  <Ionicons name="people" size={23} color="#FFFFFF" />
                  <Text style={styles.statTitle} numberOfLines={1}>
                    Circles
                  </Text>
                  <Text style={styles.statSubtext} numberOfLines={1}>
                    {circlesCount}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.statCardOuter}
                onPress={() => handleOpenSubView("health")}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#051438", "#0F3882"]}
                  style={styles.statCardGradient}
                >
                  <Ionicons name="medkit-outline" size={23} color="#FFFFFF" />
                  <Text style={styles.statTitle} numberOfLines={2}>
                    {"Health\nRecords"}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {/* 5 Royal-Blue Navigation Menu Bars */}
            <View style={styles.menuList}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleOpenSubView("personal")}
              >
                <LinearGradient
                  colors={["#143B8A", "#0C2760"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.menuBar}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="person-circle" size={24} color="#FFFFFF" />
                    <Text style={styles.menuLabel}>Personal Information</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleOpenSubView("health")}
              >
                <LinearGradient
                  colors={["#143B8A", "#0C2760"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.menuBar}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="document-text" size={22} color="#FFFFFF" />
                    <Text style={styles.menuLabel}>Health Profile</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleOpenSubView("preferences")}
              >
                <LinearGradient
                  colors={["#143B8A", "#0C2760"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.menuBar}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="options" size={22} color="#FFFFFF" />
                    <Text style={styles.menuLabel}>Preferences</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push("/(tabs)/wallet" as any)}
              >
                <LinearGradient
                  colors={["#143B8A", "#0C2760"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.menuBar}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="cash-outline" size={22} color="#FFFFFF" />
                    <Text style={styles.menuLabel}>Payment and Billing</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleOpenSubView("support")}
              >
                <LinearGradient
                  colors={["#143B8A", "#0C2760"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.menuBar}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="heart-circle" size={23} color="#FFFFFF" />
                    <Text style={styles.menuLabel}>Help and Support</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              {/* Preserved conditional shortcuts for providers / admins */}
              {mySubscription ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => handleOpenSubView("provider")}
                >
                  <LinearGradient
                    colors={["#143B8A", "#0C2760"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.menuBar}
                  >
                    <View style={styles.menuLeft}>
                      <Ionicons name="ribbon" size={22} color="#00E600" />
                      <Text style={styles.menuLabel}>Provider Profile Card</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}

              {isAdmin || isModerator ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => router.push("/admin" as any)}
                >
                  <LinearGradient
                    colors={["#143B8A", "#0C2760"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.menuBar}
                  >
                    <View style={styles.menuLeft}>
                      <Ionicons name="shield-checkmark" size={22} color="#559EFD" />
                      <Text style={styles.menuLabel}>Admin Dashboard</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Public Profile URL Card */}
            <View
              style={{
                marginTop: 14,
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
                <Text style={{ fontFamily: "Roboto_700Bold", fontSize: 12, color: "#93C5FD", marginBottom: 2 }}>
                  Your Public Profile Link
                </Text>
                <Text style={{ fontFamily: "Roboto_500Medium", fontSize: 13, color: "#FFFFFF" }} numberOfLines={1}>
                  https://app.ambrosia.africa/{myProfileRaw?.username || "choose-username"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => handleOpenSubView("personal")}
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
                <Text style={{ fontFamily: "Roboto_700Bold", fontSize: 12, color: "#FFFFFF" }}>
                  {myProfileRaw?.username ? "Change" : "Set Username"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Centered Log out Button */}
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={doSignOut}
              disabled={signingOut}
              activeOpacity={0.85}
            >
              {signingOut ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.logoutBtnText}>Log out</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {/* ==================== IMAGE 2: PERSONAL INFORMATION / EDIT PROFILE ==================== */}
        {subView === "personal" ? (
          <View style={styles.sectionWrapper}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="person-circle" size={24} color="#FFFFFF" />
              <Text style={styles.sectionHeaderTitle}>Personal Information</Text>
            </View>

            <View style={styles.personalForm}>
              {/* Name */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>Name</Text>
                </View>
                <TextInput
                  style={styles.splitInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Full Name"
                  placeholderTextColor="#64748B"
                />
              </View>

              {/* Username */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>Username</Text>
                </View>
                <TextInput
                  style={styles.splitInput}
                  value={editUsername}
                  onChangeText={(t) =>
                    setEditUsername(t.replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, ""))
                  }
                  placeholder="e.g. dr_jude_odi"
                  placeholderTextColor="#64748B"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <View style={{ marginTop: -4, marginBottom: 8, paddingHorizontal: 4 }}>
                <Text style={{ fontSize: 11.5, color: "#93C5FD" }}>
                  Public URL: https://app.ambrosia.africa/{editUsername || "username"}
                </Text>
                {editUsername.length > 0 && editUsername.length < 3 ? (
                  <Text style={{ fontSize: 11.5, color: "#EF4444", marginTop: 2 }}>
                    Username must be at least 3 characters
                  </Text>
                ) : editUsername.length >= 3 && usernameCheck ? (
                  usernameCheck.isCurrent ? (
                    <Text style={{ fontSize: 11.5, color: "#9CA3AF", marginTop: 2 }}>
                      Your current username
                    </Text>
                  ) : usernameCheck.available ? (
                    <Text style={{ fontSize: 11.5, color: "#00E600", marginTop: 2 }}>
                      Username is available
                    </Text>
                  ) : (
                    <Text style={{ fontSize: 11.5, color: "#EF4444", marginTop: 2 }}>
                      {usernameCheck.reason === "taken"
                        ? "Username is already taken"
                        : usernameCheck.reason || "Username is unavailable"}
                    </Text>
                  )
                ) : null}
              </View>

              {/* Date of Birth */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>Date of Birth</Text>
                </View>
                <View style={styles.splitInputWithChevron}>
                  <TextInput
                    style={styles.splitInnerInput}
                    value={editDob}
                    onChangeText={setEditDob}
                    placeholder="Mar.14, 1980"
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    onPress={() => setDobPickerVisible(true)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="chevron-down" size={18} color="#001233" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Gender */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>Gender</Text>
                </View>
                <TouchableOpacity
                  style={styles.splitInputWithChevron}
                  onPress={() => setGenderPickerVisible(true)}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.splitValueText,
                      !editGender ? styles.placeholderDark : null,
                    ]}
                  >
                    {editGender || "Select Gender"}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color="#001233" />
                </TouchableOpacity>
              </View>

              {/* email */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>email</Text>
                </View>
                <TextInput
                  style={styles.splitInput}
                  value={editEmail}
                  onChangeText={setEditEmail}
                  placeholder="email@example.com"
                  placeholderTextColor="#64748B"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              {/* Phone */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>Phone</Text>
                </View>
                <TextInput
                  style={styles.splitInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="Phone number"
                  placeholderTextColor="#64748B"
                  keyboardType="phone-pad"
                />
              </View>

              {/* Location */}
              <View style={styles.splitRow}>
                <View style={styles.splitLabelPill}>
                  <Text style={styles.splitLabelText}>Location</Text>
                </View>
                <View style={styles.splitInputWithChevron}>
                  <TextInput
                    style={styles.splitInnerInput}
                    value={editLocation}
                    onChangeText={setEditLocation}
                    placeholder="City, Country"
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    onPress={() => setLocationPickerVisible(true)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="chevron-down" size={18} color="#001233" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Emergency Contact */}
              <View style={{ marginTop: 4 }}>
                <Text style={styles.emergencyLabel}>Emergency Contact</Text>
                <TextInput
                  style={styles.emergencyBox}
                  value={editEmergencyContact}
                  onChangeText={setEditEmergencyContact}
                  placeholder="Name, relationship & phone number"
                  placeholderTextColor="#64748B"
                  multiline
                />
              </View>

              {/* Saved & Cancel action row matching Image 2 */}
              <View style={styles.actionBtnRow}>
                <TouchableOpacity
                  style={styles.savedBtn}
                  onPress={handleSavePersonal}
                  disabled={savingPersonal}
                  activeOpacity={0.85}
                >
                  {savingPersonal ? (
                    <ActivityIndicator size="small" color="#001233" />
                  ) : (
                    <Text style={styles.savedBtnText}>Saved</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => {
                    resetFormFromProfile();
                    handleOpenSubView("main");
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>

              {/* Authenticated Change Password Section (only rendered for signed-in own profile) */}
              {currentUser && isOwnProfile ? (
                <View style={styles.passwordCard}>
                  <View style={styles.passwordHeaderRow}>
                    <Ionicons name="lock-closed" size={18} color="#559EFD" />
                    <Text style={styles.passwordSectionTitle}>Change Password</Text>
                  </View>
                  <Text style={styles.passwordHint}>
                    Update your login password while signed in. Minimum 8 characters.
                  </Text>

                  <View style={styles.splitRow}>
                    <View style={styles.splitLabelPill}>
                      <Text style={styles.splitLabelText}>New Password</Text>
                    </View>
                    <View style={styles.splitInputWithChevron}>
                      <TextInput
                        style={styles.splitInnerInput}
                        value={newPassword}
                        onChangeText={setNewPassword}
                        placeholder="New password"
                        placeholderTextColor="#64748B"
                        secureTextEntry={!showNewPassword}
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        onPress={() => setShowNewPassword((p) => !p)}
                      >
                        <Ionicons
                          name={showNewPassword ? "eye-off" : "eye"}
                          size={18}
                          color="#001233"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.splitRow}>
                    <View style={styles.splitLabelPill}>
                      <Text style={styles.splitLabelText}>Confirm</Text>
                    </View>
                    <View style={styles.splitInputWithChevron}>
                      <TextInput
                        style={styles.splitInnerInput}
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="Confirm password"
                        placeholderTextColor="#64748B"
                        secureTextEntry={!showConfirmPassword}
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        onPress={() => setShowConfirmPassword((p) => !p)}
                      >
                        <Ionicons
                          name={showConfirmPassword ? "eye-off" : "eye"}
                          size={18}
                          color="#001233"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.updatePasswordBtn}
                    onPress={handleChangePassword}
                    disabled={changingPassword}
                    activeOpacity={0.85}
                  >
                    {changingPassword ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.updatePasswordBtnText}>Update Password</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}

              {/* Bio & Photo Removal */}
              <View style={styles.bioCard}>
                <Text style={styles.emergencyLabel}>Bio</Text>
                <TextInput
                  style={styles.emergencyBox}
                  value={editBio}
                  onChangeText={setEditBio}
                  placeholder="Write a short bio about yourself..."
                  placeholderTextColor="#64748B"
                  multiline
                />
                {activeProfile?.avatar ? (
                  <TouchableOpacity
                    style={styles.removePhotoLink}
                    onPress={() => setConfirmRemovePhotoVisible(true)}
                  >
                    <Ionicons name="trash-outline" size={16} color="#FCA5A5" />
                    <Text style={styles.removePhotoLinkText}>
                      Remove current profile picture
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

        {/* ==================== IMAGE 3: HEALTH PROFILE + SIGNUP HEALTH INTERESTS ==================== */}
        {subView === "health" ? (
          <View style={styles.sectionWrapper}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="person-circle" size={24} color="#FFFFFF" />
              <Text style={styles.sectionHeaderTitle}>Health Profile</Text>
            </View>

            <View style={styles.healthList}>
              {HEALTH_SECTIONS.map((sec) => {
                const isOpen = expandedHealthKeys[sec.key];
                const { value, setValue } = healthValueMap[sec.key];
                return (
                  <View key={sec.key} style={styles.healthAccordionContainer}>
                    <TouchableOpacity
                      style={styles.healthBarHeader}
                      onPress={() => toggleAccordion(sec.key)}
                      activeOpacity={0.85}
                    >
                      <View style={styles.healthBarTextGroup}>
                        <Text style={styles.healthBarLabel}>{sec.label}</Text>
                        <Text
                          style={[
                            styles.healthBarHint,
                            value ? styles.healthBarValueActive : null,
                          ]}
                          numberOfLines={1}
                        >
                          {value || sec.placeholder}
                        </Text>
                      </View>
                      <Ionicons
                        name={isOpen ? "chevron-up" : "chevron-down"}
                        size={18}
                        color="#FFFFFF"
                      />
                    </TouchableOpacity>

                    {isOpen ? (
                      <View style={styles.healthAccordionBody}>
                        <TextInput
                          style={styles.healthTextInput}
                          value={value}
                          onChangeText={setValue}
                          placeholder={sec.placeholder}
                          placeholderTextColor="#64748B"
                          multiline
                        />
                        <View style={styles.suggestionRow}>
                          {sec.suggestions.map((tag) => (
                            <TouchableOpacity
                              key={tag}
                              style={styles.suggestionChip}
                              onPress={() => {
                                if (!value.trim() || value === "None" || value === "None known") {
                                  setValue(tag);
                                } else if (!value.includes(tag)) {
                                  setValue(`${value.trim()}, ${tag}`);
                                }
                              }}
                            >
                              <Text style={styles.suggestionChipText}>+ {tag}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}

              {/* Signup Health Interests accordion (Image 3 & Req 4) */}
              <View style={styles.healthAccordionContainer}>
                <TouchableOpacity
                  style={styles.healthBarHeader}
                  onPress={() => toggleAccordion("interests")}
                  activeOpacity={0.85}
                >
                  <View style={styles.healthBarTextGroup}>
                    <Text style={styles.healthBarLabel}>Health Interests</Text>
                    <Text
                      style={[
                        styles.healthBarHint,
                        selectedInterests.length > 0 ? styles.healthBarValueActive : null,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedInterests.length > 0
                        ? `${selectedInterests.length} selected (${selectedInterests
                            .slice(0, 2)
                            .join(", ")}${selectedInterests.length > 2 ? "..." : ""})`
                        : "Topics you selected during signup"}
                    </Text>
                  </View>
                  <Ionicons
                    name={expandedHealthKeys.interests ? "chevron-up" : "chevron-down"}
                    size={18}
                    color="#FFFFFF"
                  />
                </TouchableOpacity>

                {expandedHealthKeys.interests ? (
                  <View style={styles.healthAccordionBody}>
                    <Text style={styles.interestsHelperText}>
                      Select or update the health topics from your signup profile:
                    </Text>
                    <View style={styles.interestsGrid}>
                      {allInterestTopics.map((topic) => {
                        const selected = selectedInterests.includes(topic);
                        return (
                          <TouchableOpacity
                            key={topic}
                            style={[
                              styles.interestPill,
                              selected ? styles.interestPillSelected : null,
                            ]}
                            onPress={() => handleToggleInterest(topic)}
                            activeOpacity={0.8}
                          >
                            <Ionicons
                              name={selected ? "checkmark-circle" : "add-circle-outline"}
                              size={15}
                              color={selected ? "#001233" : "#93C5FD"}
                            />
                            <Text
                              style={[
                                styles.interestPillText,
                                selected ? styles.interestPillTextSelected : null,
                              ]}
                            >
                              {topic}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <View style={styles.customInterestRow}>
                      <TextInput
                        style={styles.customInterestInput}
                        value={customInterestInput}
                        onChangeText={setCustomInterestInput}
                        placeholder="Add another health interest..."
                        placeholderTextColor="#64748B"
                        onSubmitEditing={handleAddCustomInterest}
                      />
                      <TouchableOpacity
                        style={styles.addCustomInterestBtn}
                        onPress={handleAddCustomInterest}
                      >
                        <Text style={styles.addCustomInterestText}>Add</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.actionBtnRow}>
              <TouchableOpacity
                style={styles.savedBtn}
                onPress={handleSaveHealth}
                disabled={savingHealth}
                activeOpacity={0.85}
              >
                {savingHealth ? (
                  <ActivityIndicator size="small" color="#001233" />
                ) : (
                  <Text style={styles.savedBtnText}>Saved</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  resetFormFromProfile();
                  handleOpenSubView("main");
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* ==================== SAVED ARTICLES & PUBLISHED POSTS ==================== */}
        {subView === "articles" ? (
          <View style={styles.sectionWrapper}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="documents-outline" size={22} color="#FFFFFF" />
              <Text style={styles.sectionHeaderTitle}>Articles & Posts</Text>
            </View>

            <View style={styles.segmentRow}>
              <TouchableOpacity
                style={[
                  styles.segmentPill,
                  articlesTab === "saved" ? styles.segmentPillActive : null,
                ]}
                onPress={() => setArticlesTab("saved")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    articlesTab === "saved" ? styles.segmentTextActive : null,
                  ]}
                >
                  Saved ({savedArticlesCount})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.segmentPill,
                  articlesTab === "published" ? styles.segmentPillActive : null,
                ]}
                onPress={() => setArticlesTab("published")}
              >
                <Text
                  style={[
                    styles.segmentText,
                    articlesTab === "published" ? styles.segmentTextActive : null,
                  ]}
                >
                  My Posts ({Array.isArray(myArticles) ? myArticles.length : 0})
                </Text>
              </TouchableOpacity>
            </View>

            {articlesTab === "saved" ? (
              savedArticlesCount > 0 ? (
                <View style={{ gap: 10 }}>
                  {(bookmarks || []).map((bm: any) => (
                    <TouchableOpacity
                      key={bm._id}
                      style={styles.subCardItem}
                      onPress={() => {
                        if (bm.articleId) {
                          router.push(`/article/${bm.articleId}` as any);
                        }
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.subCardTitle} numberOfLines={2}>
                          {bm.title || bm.article?.title || "Saved Article"}
                        </Text>
                        <Text style={styles.subCardMeta} numberOfLines={1}>
                          {bm.category || bm.article?.category || "Health"}
                        </Text>
                      </View>
                      <Ionicons name="arrow-forward" size={18} color="#559EFD" />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <Ionicons name="bookmark-outline" size={32} color="#559EFD" />
                  <Text style={styles.emptyTitle}>No saved articles yet</Text>
                  <Text style={styles.emptySubtitle}>
                    Bookmark articles from For You or Learn to read them anytime here.
                  </Text>
                </View>
              )
            ) : Array.isArray(myArticles) && myArticles.length > 0 ? (
              <View style={{ gap: 10 }}>
                {myArticles.map((art: any) => (
                  <View key={art._id} style={styles.subCardItem}>
                    <TouchableOpacity
                      style={{ flex: 1, paddingRight: 10 }}
                      onPress={() => router.push(`/article/${art._id}` as any)}
                    >
                      <Text style={styles.subCardTitle} numberOfLines={2}>
                        {art.title}
                      </Text>
                      <Text style={styles.subCardMeta} numberOfLines={1}>
                        {art.category || "Article"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setArticleToDelete(art._id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={20} color="#FCA5A5" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Ionicons name="create-outline" size={32} color="#559EFD" />
                <Text style={styles.emptyTitle}>No published posts yet</Text>
              </View>
            )}
          </View>
        ) : null}

        {/* ==================== CIRCLES ==================== */}
        {subView === "circles" ? (
          <View style={styles.sectionWrapper}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="people" size={22} color="#FFFFFF" />
              <Text style={styles.sectionHeaderTitle}>My Circles</Text>
            </View>

            {Array.isArray(userCircles) && userCircles.length > 0 ? (
              <View style={{ gap: 10 }}>
                {userCircles.map((circle: any) => (
                  <TouchableOpacity
                    key={circle._id}
                    style={styles.subCardItem}
                    onPress={() => router.push(`/circle/${circle._id}` as any)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.subCardTitle}>{circle.name}</Text>
                      {circle.description ? (
                        <Text style={styles.subCardMeta} numberOfLines={1}>
                          {circle.description}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="arrow-forward" size={18} color="#559EFD" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Ionicons name="people-outline" size={32} color="#559EFD" />
                <Text style={styles.emptyTitle}>No circles joined yet</Text>
                <TouchableOpacity
                  style={styles.authSignInBtn}
                  onPress={() => router.push("/(tabs)/circle" as any)}
                >
                  <Text style={styles.authSignInText}>Explore Circles</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : null}

        {/* ==================== PREFERENCES (Account, Followers/Following, Interests, Admin/Share) ==================== */}
        {subView === "preferences" ? (
          <View style={styles.sectionWrapper}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="options" size={22} color="#FFFFFF" />
              <Text style={styles.sectionHeaderTitle}>Preferences</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.segmentRow}
            >
              {(
                [
                  { id: "settings", label: "Account" },
                  { id: "overview", label: "Activity" },
                  {
                    id: "followers",
                    label: `Followers (${Array.isArray(myFollowers) ? myFollowers.length : 0})`,
                  },
                  {
                    id: "following",
                    label: `Following (${Array.isArray(myFollowing) ? myFollowing.length : 0})`,
                  },
                  { id: "topics", label: `Topics (${selectedInterests.length})` },
                ] as const
              ).map((tab) => (
                <TouchableOpacity
                  key={tab.id}
                  style={[
                    styles.segmentPill,
                    prefTab === tab.id ? styles.segmentPillActive : null,
                  ]}
                  onPress={() => setPrefTab(tab.id)}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      prefTab === tab.id ? styles.segmentTextActive : null,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {prefTab === "settings" ? (
              <View style={{ gap: 10 }}>
                <TouchableOpacity
                  style={styles.subCardItem}
                  onPress={() => handleOpenSubView("personal")}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="lock-closed-outline" size={20} color="#559EFD" />
                    <Text style={styles.subCardTitle}>Change Password</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subCardItem}
                  onPress={() => router.push("/notifications" as any)}
                >
                  <View style={styles.menuLeft}>
                    <Ionicons name="notifications-outline" size={20} color="#559EFD" />
                    <Text style={styles.subCardTitle}>Notifications</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>

                <TouchableOpacity style={styles.subCardItem} onPress={handleShareProfile}>
                  <View style={styles.menuLeft}>
                    <Ionicons name="share-social-outline" size={20} color="#559EFD" />
                    <Text style={styles.subCardTitle}>Share Profile</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>

                {needsSetup ? (
                  <TouchableOpacity
                    style={styles.subCardItem}
                    onPress={async () => {
                      try {
                        await setupModeration({});
                        showBanner("success", "Moderation system initialized.");
                      } catch (err: any) {
                        showBanner("error", err?.message || "Setup failed.");
                      }
                    }}
                  >
                    <View style={styles.menuLeft}>
                      <Ionicons name="construct-outline" size={20} color="#2CE51A" />
                      <Text style={styles.subCardTitle}>Setup Moderation System</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {prefTab === "overview" ? (
              <View style={styles.emptyCard}>
                <Text style={styles.subCardTitle}>Engagement & Activity</Text>
                <Text style={styles.emptySubtitle}>
                  {(comprehensiveInterests as any)?.summary ||
                    `You follow ${selectedInterests.length} health interests and belong to ${circlesCount} circles.`}
                </Text>
              </View>
            ) : null}

            {prefTab === "followers" ? (
              Array.isArray(myFollowers) && myFollowers.length > 0 ? (
                <View style={{ gap: 10 }}>
                  {myFollowers.map((item: any) => (
                    <TouchableOpacity
                      key={item._id || item.userId}
                      style={styles.subCardItem}
                      onPress={() => {
                        if (item.username) {
                          router.push(`/${String(item.username).replace(/^@/, "")}` as any);
                        } else if (item.userId) {
                          router.push(`/(tabs)/profile?userId=${item.userId}` as any);
                        }
                      }}
                    >
                      <Text style={styles.subCardTitle}>
                        {item.name || item.username || "Member"}
                      </Text>
                      <Ionicons name="arrow-forward" size={18} color="#559EFD" />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No followers yet</Text>
                </View>
              )
            ) : null}

            {prefTab === "following" ? (
              Array.isArray(myFollowing) && myFollowing.length > 0 ? (
                <View style={{ gap: 10 }}>
                  {myFollowing.map((item: any) => (
                    <TouchableOpacity
                      key={item._id || item.userId}
                      style={styles.subCardItem}
                      onPress={() => {
                        if (item.username) {
                          router.push(`/${String(item.username).replace(/^@/, "")}` as any);
                        } else if (item.userId) {
                          router.push(`/(tabs)/profile?userId=${item.userId}` as any);
                        }
                      }}
                    >
                      <Text style={styles.subCardTitle}>
                        {item.name || item.username || "Member"}
                      </Text>
                      <Ionicons name="arrow-forward" size={18} color="#559EFD" />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Not following anyone yet</Text>
                </View>
              )
            ) : null}

            {prefTab === "topics" ? (
              <View style={styles.emptyCard}>
                <View style={styles.interestsGrid}>
                  {selectedInterests.map((topic) => (
                    <View
                      key={topic}
                      style={[styles.interestPill, styles.interestPillSelected]}
                    >
                      <Text
                        style={[
                          styles.interestPillText,
                          styles.interestPillTextSelected,
                        ]}
                      >
                        {topic}
                      </Text>
                    </View>
                  ))}
                </View>
                <TouchableOpacity
                  style={[styles.authSignInBtn, { marginTop: 14 }]}
                  onPress={() => handleOpenSubView("health")}
                >
                  <Text style={styles.authSignInText}>Edit Health Interests</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* ==================== PROVIDER SIGNATURE CARD VIEW ==================== */}
        {subView === "provider" && mySubscription ? (
          <View style={styles.sectionWrapper}>
            <SignatureProviderCard
              name={displayName}
              experience={
                (mySubscription as any)?.yearsOfExperience
                  ? `${(mySubscription as any).yearsOfExperience} yrs experience`
                  : "Certified Provider"
              }
              location={
                (mySubscription as any)?.practiceLocation ||
                (myProfileRaw as any)?.location ||
                myProfileRaw?.detectedCountry ||
                null
              }
              rating={
                (mySubscription as any)?.tierStars ??
                (mySubscription as any)?.averageRating ??
                5
              }
              modesLabel="Online / In-Person"
              roleLabel={
                (mySubscription as any)?.jobTitle ||
                (mySubscription as any)?.specialization ||
                roleName ||
                "Provider"
              }
              isCertified={Boolean((mySubscription as any)?.isCertified ?? true)}
              avatarUrl={avatarUri}
              showBio
              jobTitle={(mySubscription as any)?.jobTitle}
              bio={(mySubscription as any)?.aboutUser || myProfileRaw?.bio || undefined}
              specialties={(mySubscription as any)?.specialtiesList}
              languages={(mySubscription as any)?.languages}
            />

            {/* Patient Reviews & Provider Replies */}
            <View style={{ marginTop: 18 }}>
              <Text style={[styles.sectionHeaderTitle, { fontSize: 17, marginBottom: 10 }]}>
                Patient Reviews
              </Text>
              {myReviews === undefined || myReviewSummary === undefined ? (
                <ActivityIndicator color="#00E600" style={{ marginTop: 16 }} />
              ) : (
                <>
                  {myReviewSummary.totalReviews > 0 && <ReviewSummary summary={myReviewSummary} />}
                  {myReviews.length === 0 ? (
                    <View style={styles.emptyCard}>
                      <Ionicons name="star-outline" size={28} color="#559EFD" />
                      <Text style={styles.emptyTitle}>No reviews yet</Text>
                      <Text style={styles.emptySubtitle}>
                        Reviews from patients who booked an appointment with you will appear here.
                      </Text>
                    </View>
                  ) : (
                    myReviews.map((review: any) => (
                      <ReviewCard
                        key={review._id}
                        review={review}
                        providerName={myProfileRaw?.name || myProfileRaw?.username || "Provider"}
                        canReply={true}
                        onSubmitReply={async (reviewId, replyText) => {
                          await replyToReview({
                            reviewId: reviewId as Id<"providerReviews">,
                            reply: replyText,
                          });
                        }}
                      />
                    ))
                  )}
                </>
              )}
            </View>
          </View>
        ) : null}

        {/* ==================== HELP AND SUPPORT ==================== */}
        {subView === "support" ? (
          <View style={styles.sectionWrapper}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="heart-circle" size={24} color="#FFFFFF" />
              <Text style={styles.sectionHeaderTitle}>Help and Support</Text>
            </View>

            <View style={styles.emptyCard}>
              <Text style={styles.subCardTitle}>Ambrosia Member Care</Text>
              <Text style={styles.emptySubtitle}>
                Need assistance with appointments, wallet billing, or your health profile? Reach our care team anytime at support@ambrosia.health.
              </Text>
              <TouchableOpacity
                style={[styles.authSignInBtn, { marginTop: 12 }]}
                onPress={() => handleOpenSubView("health")}
              >
                <Text style={styles.authSignInText}>Update Health Profile</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Gender Picker Modal */}
      <Modal
        visible={genderPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setGenderPickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setGenderPickerVisible(false)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Select Gender</Text>
            {GENDER_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[
                  styles.pickerOption,
                  editGender === opt ? styles.pickerOptionActive : null,
                ]}
                onPress={() => {
                  setEditGender(opt);
                  setGenderPickerVisible(false);
                }}
              >
                <Text style={styles.pickerOptionText}>{opt}</Text>
                {editGender === opt ? (
                  <Ionicons name="checkmark" size={18} color="#2CE51A" />
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Location Quick Picker Modal */}
      <Modal
        visible={locationPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLocationPickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setLocationPickerVisible(false)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Select Location</Text>
            {LOCATION_SUGGESTIONS.map((loc) => (
              <TouchableOpacity
                key={loc}
                style={[
                  styles.pickerOption,
                  editLocation === loc ? styles.pickerOptionActive : null,
                ]}
                onPress={() => {
                  setEditLocation(loc);
                  setLocationPickerVisible(false);
                }}
              >
                <Text style={styles.pickerOptionText}>{loc}</Text>
                {editLocation === loc ? (
                  <Ionicons name="checkmark" size={18} color="#2CE51A" />
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Date of Birth Quick Picker Modal */}
      <Modal
        visible={dobPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDobPickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setDobPickerVisible(false)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Set Date of Birth</Text>
            <View style={styles.dobInputRow}>
              <TextInput
                style={styles.dobPartInput}
                value={dobMonth}
                onChangeText={setDobMonth}
                placeholder="Month (e.g. Mar)"
                placeholderTextColor="#64748B"
              />
              <TextInput
                style={styles.dobPartInput}
                value={dobDay}
                onChangeText={setDobDay}
                placeholder="Day"
                keyboardType="number-pad"
                placeholderTextColor="#64748B"
              />
              <TextInput
                style={styles.dobPartInput}
                value={dobYear}
                onChangeText={setDobYear}
                placeholder="Year"
                keyboardType="number-pad"
                placeholderTextColor="#64748B"
              />
            </View>
            <TouchableOpacity
              style={styles.authSignInBtn}
              onPress={() => {
                setEditDob(`${dobMonth.trim()}.${dobDay.trim()}, ${dobYear.trim()}`);
                setDobPickerVisible(false);
              }}
            >
              <Text style={styles.authSignInText}>Apply Date</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* Confirm Remove Photo Modal */}
      <Modal
        visible={confirmRemovePhotoVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmRemovePhotoVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setConfirmRemovePhotoVisible(false)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Remove Profile Picture?</Text>
            <Text style={styles.emptySubtitle}>
              Your profile avatar will revert to your initials until you upload a new photo.
            </Text>
            <View style={[styles.actionBtnRow, { marginTop: 16 }]}>
              <TouchableOpacity
                style={styles.dangerBtn}
                onPress={handleConfirmRemovePhoto}
              >
                <Text style={styles.logoutBtnText}>Remove</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setConfirmRemovePhotoVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Confirm Delete Article Modal */}
      <Modal
        visible={articleToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setArticleToDelete(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setArticleToDelete(null)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Delete Post?</Text>
            <Text style={styles.emptySubtitle}>
              This action permanently deletes your article.
            </Text>
            <View style={[styles.actionBtnRow, { marginTop: 16 }]}>
              <TouchableOpacity
                style={styles.dangerBtn}
                onPress={handleDeleteArticleConfirm}
              >
                <Text style={styles.logoutBtnText}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setArticleToDelete(null)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    paddingTop: 4,
  },
  centeredBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 12,
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#CBD5E1",
  },
  authLockCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "#0B2253",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  authLockTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    color: "#FFFFFF",
    marginTop: 6,
  },
  authLockSubtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 13.5,
    color: "#CBD5E1",
    textAlign: "center",
    lineHeight: 20,
  },
  authSignInBtn: {
    marginTop: 8,
    backgroundColor: "#559EFD",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  authSignInText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    color: "#001233",
  },
  subHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  backRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#1D4ED8",
    justifyContent: "center",
    alignItems: "center",
  },
  backRowLabel: {
    fontFamily: "Roboto_500Medium",
    fontSize: 14,
    color: "#FFFFFF",
  },
  editProfilePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#559EFD",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  editProfileText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12.5,
    color: "#001233",
  },
  heroContainer: {
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 4,
  },
  avatarWrapper: {
    position: "relative",
    width: 118,
    height: 118,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarRing: {
    width: 114,
    height: 114,
    borderRadius: 57,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    overflow: "hidden",
    backgroundColor: "#0E2963",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  avatarFallback: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitials: {
    fontFamily: "Roboto_700Bold",
    fontSize: 34,
    color: "#FFFFFF",
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: 6,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#1D3570",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  heroName: {
    marginTop: 10,
    fontFamily: "Roboto_700Bold",
    fontSize: 22,
    color: "#FFFFFF",
    textAlign: "center",
  },
  heroEmail: {
    marginTop: 2,
    fontFamily: "Roboto_400Regular",
    fontSize: 13.5,
    color: "#E5E7EB",
    textAlign: "center",
  },
  verifiedBadge: {
    marginTop: 7,
    backgroundColor: "#2CE51A",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 3,
  },
  verifiedBadgeText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 10.5,
    color: "#001233",
  },
  feedbackBanner: {
    marginHorizontal: 20,
    marginTop: 14,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
  },
  feedbackSuccess: {
    backgroundColor: "rgba(44, 229, 26, 0.14)",
    borderColor: "rgba(44, 229, 26, 0.55)",
  },
  feedbackError: {
    backgroundColor: "rgba(214, 10, 29, 0.22)",
    borderColor: "rgba(248, 113, 113, 0.65)",
  },
  feedbackText: {
    flex: 1,
    fontFamily: "Roboto_500Medium",
    fontSize: 12.5,
    color: "#FFFFFF",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 18,
    marginTop: 22,
  },
  statCardOuter: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    overflow: "hidden",
  },
  statCardGradient: {
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "flex-start",
    minHeight: 98,
  },
  statTitle: {
    marginTop: 8,
    fontFamily: "Roboto_500Medium",
    fontSize: 11.5,
    color: "#FFFFFF",
    textAlign: "center",
    lineHeight: 15,
  },
  statTitleMuted: {
    marginTop: 8,
    fontFamily: "Roboto_500Medium",
    fontSize: 11.5,
    color: "#CBD5E1",
    textAlign: "center",
  },
  statSubtext: {
    marginTop: 4,
    fontFamily: "Roboto_400Regular",
    fontSize: 10,
    color: "#CBD5E1",
    textAlign: "center",
  },
  statSubtextMuted: {
    marginTop: 4,
    fontFamily: "Roboto_400Regular",
    fontSize: 10,
    color: "#94A3B8",
    textAlign: "center",
  },
  menuList: {
    marginTop: 22,
    paddingHorizontal: 22,
    gap: 11,
  },
  menuBar: {
    height: 50,
    borderRadius: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.25)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  menuLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  menuLabel: {
    fontFamily: "Roboto_500Medium",
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  logoutBtn: {
    marginTop: 26,
    width: "78%",
    alignSelf: "center",
    height: 46,
    borderRadius: 10,
    backgroundColor: "#8F111D",
    justifyContent: "center",
    alignItems: "center",
  },
  logoutBtnText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 15.5,
    color: "#FFFFFF",
  },
  sectionWrapper: {
    paddingHorizontal: 20,
    marginTop: 18,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  sectionHeaderTitle: {
    fontFamily: "Roboto_500Medium",
    fontSize: 16,
    color: "#FFFFFF",
  },
  personalForm: {
    gap: 10,
  },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  splitLabelPill: {
    width: 114,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.25)",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  splitLabelText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 13,
    color: "#559EFD",
  },
  splitInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#001233",
  },
  splitInputWithChevron: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  splitInnerInput: {
    flex: 1,
    height: "100%",
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#001233",
    paddingRight: 8,
  },
  splitValueText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#001233",
  },
  placeholderDark: {
    color: "#64748B",
  },
  emergencyLabel: {
    fontFamily: "Roboto_400Regular",
    fontSize: 13,
    color: "#E5E7EB",
    marginBottom: 6,
  },
  emergencyBox: {
    minHeight: 62,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#001233",
    textAlignVertical: "top",
  },
  actionBtnRow: {
    flexDirection: "row",
    gap: 14,
    marginTop: 18,
  },
  savedBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#559EFD",
    justifyContent: "center",
    alignItems: "center",
  },
  savedBtnText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 15,
    color: "#001233",
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#2CE51A",
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBtnText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 15,
    color: "#001233",
  },
  dangerBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#8F111D",
    justifyContent: "center",
    alignItems: "center",
  },
  passwordCard: {
    marginTop: 18,
    backgroundColor: "rgba(11, 34, 83, 0.85)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    padding: 14,
    gap: 10,
  },
  passwordHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  passwordSectionTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  passwordHint: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#CBD5E1",
  },
  updatePasswordBtn: {
    marginTop: 4,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#0B3B8F",
    borderWidth: 1,
    borderColor: "#559EFD",
    justifyContent: "center",
    alignItems: "center",
  },
  updatePasswordBtnText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
  bioCard: {
    marginTop: 12,
  },
  removePhotoLink: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  removePhotoLinkText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12.5,
    color: "#FCA5A5",
  },
  healthList: {
    gap: 12,
  },
  healthAccordionContainer: {
    borderRadius: 10,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.25)",
    overflow: "hidden",
  },
  healthBarHeader: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  healthBarTextGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    paddingRight: 8,
  },
  healthBarLabel: {
    fontFamily: "Roboto_400Regular",
    fontSize: 14.5,
    color: "#559EFD",
  },
  healthBarHint: {
    flexShrink: 1,
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    color: "#CBD5E1",
  },
  healthBarValueActive: {
    color: "#FFFFFF",
    fontFamily: "Roboto_500Medium",
  },
  healthAccordionBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 10,
  },
  healthTextInput: {
    minHeight: 46,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: "Roboto_400Regular",
    fontSize: 13.5,
    color: "#001233",
  },
  suggestionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  suggestionChip: {
    backgroundColor: "#0B2253",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  suggestionChipText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    color: "#E2E8F0",
  },
  interestsHelperText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#CBD5E1",
  },
  interestsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  interestPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#0B2253",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  interestPillSelected: {
    backgroundColor: "#2CE51A",
    borderColor: "#2CE51A",
  },
  interestPillText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12,
    color: "#E2E8F0",
  },
  interestPillTextSelected: {
    color: "#001233",
    fontFamily: "Roboto_700Bold",
  },
  customInterestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  customInterestInput: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    fontFamily: "Roboto_400Regular",
    fontSize: 13,
    color: "#001233",
  },
  addCustomInterestBtn: {
    height: 38,
    borderRadius: 8,
    backgroundColor: "#559EFD",
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  addCustomInterestText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12.5,
    color: "#001233",
  },
  segmentRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  segmentPill: {
    backgroundColor: "#0B2253",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.4)",
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  segmentPillActive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#FFFFFF",
  },
  segmentText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12.5,
    color: "#559EFD",
  },
  segmentTextActive: {
    color: "#0B2253",
    fontFamily: "Roboto_700Bold",
  },
  subCardItem: {
    backgroundColor: "#0B2253",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  subCardTitle: {
    fontFamily: "Roboto_500Medium",
    fontSize: 14,
    color: "#FFFFFF",
  },
  subCardMeta: {
    marginTop: 3,
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#94A3B8",
  },
  emptyCard: {
    backgroundColor: "#0B2253",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  emptySubtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 13,
    color: "#CBD5E1",
    textAlign: "center",
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 10, 30, 0.72)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  pickerModal: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#0B2253",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.5)",
    padding: 18,
    gap: 8,
  },
  pickerTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 16,
    color: "#FFFFFF",
    marginBottom: 4,
  },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#10357E",
  },
  pickerOptionActive: {
    borderWidth: 1,
    borderColor: "#2CE51A",
  },
  pickerOptionText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 14,
    color: "#FFFFFF",
  },
  dobInputRow: {
    flexDirection: "row",
    gap: 8,
  },
  dobPartInput: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    fontFamily: "Roboto_400Regular",
    fontSize: 13.5,
    color: "#001233",
    textAlign: "center",
  },
});
