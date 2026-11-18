/**
 * Write Reel Screen — 3-step wizard
 * Route: /(tabs)/write-reel
 *
 * Step 1 — Media     video + cover image
 * Step 2 — Details   caption, tags, visibility
 * Step 3 — Settings  sensitive, premium/price → Publish
 */

import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Switch,
  Image,
  Platform,
  KeyboardAvoidingView,
  Modal,
} from "react-native";
import { useRouter, Redirect, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import * as ImagePicker from "expo-image-picker";
import { VideoView, useVideoPlayer } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { AppLoader } from "@/components/AppLoader";
import { MobileCard } from "@/components/MobileCard";
import { Colors } from "@/tokens/colors";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";
import { WizardProgressBar } from "@/components/ui/ScreenHeader";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { CURRENCIES, Currency, CURRENCY_SYMBOLS } from "@/utils/currency";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";
import { CategoryMultiSelect } from "@/components/CategoryMultiSelect";
import { SafeAreaView } from "react-native-safe-area-context";

// ─── Constants ────────────────────────────────────────────────────────────────
const TOTAL_STEPS = 3;
const STEP_LABELS    = ["Media", "Details", "Settings"];
const STEP_SUBTITLES = [
  "Upload your video and cover image",
  "Add a caption, tags, and set visibility",
  "Final settings before publishing",
];

// ─── Form content ─────────────────────────────────────────────────────────────
function WriteReelContent() {
  const router  = useRouter();
  const history = useNavigationHistory();
  const { circleId: paramCircleId } = useLocalSearchParams<{ circleId?: string }>();
  const insets       = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const bottomPad    = tabBarHeight + insets.bottom + spacing.space8;

  const scrollRef = useRef<ScrollView>(null);

  // ── Wizard state ──────────────────────────────────────────────────────────
  const [step, setStep] = useState(1);

  // ── Form state ────────────────────────────────────────────────────────────
  const [caption,       setCaption]       = useState("");
  const [tags,          setTags]          = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<Id<"categories">[]>([]);
  const [isGated,       setIsGated]       = useState(false);
  const [priceAmount,   setPriceAmount]   = useState("1");
  const [priceCurrency, setPriceCurrency] = useState<Currency>("USD");
  const [isSensitive,   setIsSensitive]   = useState(false);
  const [isPublic,      setIsPublic]      = useState(true);
  const [videoUri,      setVideoUri]      = useState<string | null>(null);
  const [coverUri,      setCoverUri]      = useState<string | null>(null);
  const [coverMime,     setCoverMime]     = useState("image/jpeg");
  const [submitting,    setSubmitting]    = useState(false);
  const isSubmittingRef = useRef(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<{ isReview: boolean } | null>(null);
  const [currencyOpen,  setCurrencyOpen]  = useState(false);

  // Auto-navigate away after successful submission
  React.useEffect(() => {
    if (submissionSuccess) {
      const timer = setTimeout(() => {
        router.replace("/(tabs)/for-you");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [submissionSuccess, router]);

  // ── Circle-only content ───────────────────────────────────────────────────
  type ReelVisMode = "public" | "course-only" | "circle-only";
  const [reelVisMode, setReelVisMode] = useState<ReelVisMode>(paramCircleId ? "circle-only" : "public");
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(paramCircleId ?? null);

  const { isApprovedProvider } = useIsApprovedProvider();

  // Get circles where user is admin (for picker)
  const myAdminCircles = useQuery(api.circles.getMyCircles, {});
  const adminCircles = (myAdminCircles as any[] ?? []).filter(
    (c: any) => (c.membership?.role === "CREATOR" || c.membership?.role === "ADMIN")
      && !c.isConsultationCircle && !c.isReferralCircle
  );

  const isCircleAdmin = paramCircleId
    ? adminCircles.some((c: any) => c._id === paramCircleId)
    : false;

  if (!isApprovedProvider && (!paramCircleId || !isCircleAdmin)) {
    return (
      <AppBackground>
        <SafeAreaView style={{ flex: 1 }}>
          <MobileCard style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
            <Ionicons name="lock-closed-outline" size={64} color={Colors.primary} />
            <Text style={{ fontSize: 20, fontWeight: "700", color: Colors.textPrimary, marginTop: 16, textAlign: "center" }}>
              Approved Provider Required
            </Text>
            <Text style={{ fontSize: 14, color: Colors.textMuted, marginTop: 8, textAlign: "center", lineHeight: 20 }}>
              To publish global pulses on Ambrosia, you must be an approved provider. Become a provider to get started.
            </Text>
            <TouchableOpacity
              style={{ backgroundColor: Colors.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8, marginTop: 24 }}
              onPress={() => router.push("/(tabs)/booking/provider-signup" as any)}
            >
              <Text style={{ color: "#fff", fontWeight: "600", fontSize: 15 }}>Become a Provider</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ marginTop: 16 }}
              onPress={() => history.goBack(router, "/(tabs)/pulse")}
            >
              <Text style={{ color: Colors.textMuted, fontSize: 14 }}>Go Back</Text>
            </TouchableOpacity>
          </MobileCard>
        </SafeAreaView>
      </AppBackground>
    );
  }

  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const createReel        = useMutation(api.reels.createReel);
  const walletData        = useQuery((api as any)["wallets/getWalletBalance"].getWalletBalance, {});

  const walletSynced = useRef(false);
  React.useEffect(() => {
    if (!walletSynced.current && walletData?.primaryCurrency) {
      setPriceCurrency(walletData.primaryCurrency as Currency);
      walletSynced.current = true;
    }
  }, [walletData]);

  const previewPlayer = useVideoPlayer(videoUri ?? null, (p) => {
    p.loop  = true;
    p.muted = true;
  });

  // ── Media pickers ─────────────────────────────────────────────────────────
  const handlePickVideo = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert("Permission required", "Please allow access to your photo library.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"] as any,
      allowsEditing: false,
      quality: 1,
    });
    if (!result.canceled && result.assets?.[0]) setVideoUri(result.assets[0].uri);
  }, []);

  const handlePickCover = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert("Permission required", "Please allow access to your photo library.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.[0]) {
      setCoverUri(result.assets[0].uri);
      setCoverMime(result.assets[0].mimeType ?? "image/jpeg");
    }
  }, []);

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (isSubmittingRef.current || submitting || submissionSuccess !== null) return;
    if (!videoUri) { Alert.alert("No video", "Please select a video first."); return; }
    if (!coverUri) { Alert.alert("Cover required", "Please upload a cover image."); return; }
    const parsedPrice = parseFloat(priceAmount);
    if (isGated && (isNaN(parsedPrice) || parsedPrice <= 0)) {
      Alert.alert("Invalid price", "Please enter a valid price."); return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      const uploadUrl  = await generateUploadUrl();
      const response   = await fetch(videoUri);
      const blob       = await response.blob();
      const uploadRes  = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": blob.type || "video/mp4" }, body: blob });
      if (!uploadRes.ok) throw new Error("Upload failed");
      const { storageId } = await uploadRes.json();

      const coverUploadUrl = await generateUploadUrl();
      const coverResponse  = await fetch(coverUri);
      const coverBlob      = await coverResponse.blob();
      const coverUploadRes = await fetch(coverUploadUrl, { method: "POST", headers: { "Content-Type": coverMime }, body: coverBlob });
      if (!coverUploadRes.ok) throw new Error("Cover upload failed");
      const { storageId: posterStorageId } = await coverUploadRes.json();

      const tagsArray = tags.split(",").map((t) => t.trim()).filter(Boolean);
      const result = await createReel({
        video: storageId, poster: posterStorageId,
        caption: caption.trim() || undefined,
        tags: tagsArray, isGated,
        categoryIds: selectedCategoryIds.length > 0 ? selectedCategoryIds : undefined,
        categories: selectedCategories.length > 0 ? selectedCategories : undefined,
        priceToken: isGated ? priceCurrency : undefined,
        priceAmount: isGated ? parsedPrice : undefined,
        isSensitive, isPublic,
        circleId: reelVisMode === "circle-only" && selectedCircleId ? selectedCircleId as Id<"circles"> : undefined,
        isCircleOnly: reelVisMode === "circle-only" ? true : undefined,
      });

      const requiresApproval = (result as any)?.requiresApproval ?? true;
      setSubmissionSuccess({ isReview: requiresApproval });
    } catch (e: any) {
      isSubmittingRef.current = false;
      setSubmitting(false);
      Alert.alert("Error", e.message ?? "Failed to publish reel.");
    }
  }, [videoUri, coverUri, coverMime, caption, tags, selectedCategories, selectedCategoryIds, isGated, priceAmount, priceCurrency, isSensitive, isPublic, generateUploadUrl, createReel, reelVisMode, selectedCircleId, submitting, submissionSuccess]);

  // ── Navigation ────────────────────────────────────────────────────────────
  function handleNext() {
    if (step === 1) {
      if (!videoUri) { Alert.alert("Video required", "Please select a video before continuing."); return; }
      if (!coverUri) { Alert.alert("Cover required", "Please upload a cover image before continuing."); return; }
    }
    setStep((s) => Math.min(s + 1, TOTAL_STEPS) as any);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function handleBack() {
    if (step === 1) { history.goBack(router); return; }
    setStep((s) => Math.max(s - 1, 1) as any);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  return (
    <AppBackground style={styles.root}>
      <MobileCard style={styles.formCard} containerStyle={styles.formCardContainer}>
        <TopNav showBackButton={false} feedLabel="CREATE PULSE" />
        {/* ── Screen header ──────────────────────────────────────────── */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.headerBtn}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={step === 1 ? "Cancel" : "Back"}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} allowFontScaling={false}>Create Pulse</Text>
          <View style={styles.headerBtn} />
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* ── Progress header ──────────────────────────────────── */}
            <View style={styles.progressSection}>
              <View style={styles.progressLabels}>
                <Text style={styles.stepCounter} allowFontScaling={false}>
                  Step {step} of {TOTAL_STEPS}
                </Text>
                <Text style={styles.stepName} allowFontScaling={false}>
                  {STEP_LABELS[step - 1]}
                </Text>
              </View>
              <WizardProgressBar step={step} total={TOTAL_STEPS} />
            </View>

            {/* ── Step title ───────────────────────────────────────── */}
            <View style={styles.stepHeader}>
              <Text style={styles.stepTitle} allowFontScaling={false}>{STEP_LABELS[step - 1]}</Text>
              <Text style={styles.stepSubtitle} allowFontScaling={false}>{STEP_SUBTITLES[step - 1]}</Text>
            </View>

            {/* ════════════════════════════════════════════════════════
                STEP 1 — Media
            ════════════════════════════════════════════════════════ */}
            {step === 1 && (
              <View style={styles.stepBody}>
                {/* Video picker */}
                {!videoUri ? (
                  <TouchableOpacity style={styles.videoPicker} onPress={handlePickVideo} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Select video">
                    <Ionicons name="videocam-outline" size={48} color={Colors.iconDisabled} />
                    <Text style={styles.videoPickerTitle} allowFontScaling={false}>Select a Video</Text>
                    <Text style={styles.videoPickerSub} allowFontScaling={false}>MP4, MOV up to 100 MB</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.videoPreviewWrap}>
                    <VideoView player={previewPlayer} style={styles.videoPreview} contentFit="cover" nativeControls={false} accessibilityLabel="Video preview" />
                    <TouchableOpacity style={styles.removeVideoBtn} onPress={() => setVideoUri(null)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Remove video">
                      <Ionicons name="close-circle" size={28} color="#fff" />
                    </TouchableOpacity>
                  </View>
                )}

                {/* Cover image picker */}
                <View style={styles.field}>
                  <View style={styles.fieldLabelRow}>
                    <Text style={styles.fieldLabel} allowFontScaling={false}>Cover Image</Text>
                    <Text style={styles.fieldRequired} allowFontScaling={false}>Required</Text>
                  </View>
                  <Text style={styles.fieldHint} allowFontScaling={false}>Shown in the feed instead of the video thumbnail</Text>
                  {!coverUri ? (
                    <TouchableOpacity style={styles.coverPicker} onPress={handlePickCover} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Select cover image">
                      <Ionicons name="image-outline" size={32} color={Colors.iconDisabled} />
                      <Text style={styles.coverPickerTitle} allowFontScaling={false}>Select Cover Image</Text>
                      <Text style={styles.coverPickerSub} allowFontScaling={false}>JPG, PNG · 16:9 recommended</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.coverPreviewWrap}>
                      <Image source={{ uri: coverUri }} style={styles.coverPreview} resizeMode="cover" accessibilityLabel="Cover image preview" />
                      <TouchableOpacity style={styles.removeCoverBtn} onPress={() => setCoverUri(null)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Remove cover image">
                        <Ionicons name="close-circle" size={28} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.changeCoverBtn} onPress={handlePickCover} activeOpacity={0.8}>
                        <Ionicons name="camera-outline" size={14} color="#fff" />
                        <Text style={styles.changeCoverText} allowFontScaling={false}>Change</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* ════════════════════════════════════════════════════════
                STEP 2 — Details
            ════════════════════════════════════════════════════════ */}
            {step === 2 && (
              <View style={styles.stepBody}>
                {/* Caption */}
                <View style={styles.field}>
                  <Text style={styles.fieldLabel} allowFontScaling={false}>Caption</Text>
                  <TextInput
                    style={styles.textArea}
                    placeholder="Write a caption…"
                    placeholderTextColor={Colors.textDisabled}
                    value={caption}
                    onChangeText={setCaption}
                    maxLength={500}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    accessibilityLabel="Caption"
                  />
                  <Text style={styles.charCount} allowFontScaling={false}>{caption.length}/500</Text>
                </View>

                {/* Tags */}
                <View style={styles.field}>
                  <Text style={styles.fieldLabel} allowFontScaling={false}>Tags</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="fitness, health, wellness"
                    placeholderTextColor={Colors.textDisabled}
                    value={tags}
                    onChangeText={setTags}
                    accessibilityLabel="Tags"
                  />
                  <Text style={styles.fieldHint} allowFontScaling={false}>Comma-separated</Text>
                </View>

                {/* Categories (Multi-select) */}
                <View style={styles.field}>
                  <CategoryMultiSelect
                    selectedCategories={selectedCategories}
                    selectedCategoryIds={selectedCategoryIds}
                    onCategoriesChange={(cats, ids) => {
                      setSelectedCategories(cats);
                      if (ids) setSelectedCategoryIds(ids);
                    }}
                  />
                </View>

                {/* Visibility */}
                <View style={styles.field}>
                  <Text style={styles.fieldLabel} allowFontScaling={false}>Visibility</Text>
                  <View style={styles.radioGroup}>
                    {[
                      { value: "public" as ReelVisMode,      label: "Public",      sub: "Shows in the Reels feed" },
                      { value: "course-only" as ReelVisMode, label: "Course-only", sub: "Only available in courses" },
                      { value: "circle-only" as ReelVisMode, label: "Circle-only", sub: "Only circle members" },
                    ].map(({ value, label, sub }) => (
                      <TouchableOpacity
                        key={value}
                        style={[styles.radioRow, reelVisMode === value && styles.radioRowActive]}
                        onPress={() => {
                          setReelVisMode(value);
                          if (value === "public") { setIsPublic(true); setSelectedCircleId(null); }
                          else if (value === "course-only") { setIsPublic(false); setSelectedCircleId(null); }
                          else { setIsPublic(false); }
                        }}
                        activeOpacity={0.8}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: reelVisMode === value }}
                      >
                        <View style={[styles.radioCircle, reelVisMode === value && styles.radioCircleActive]}>
                          {reelVisMode === value && <View style={styles.radioDot} />}
                        </View>
                        <View style={styles.radioText}>
                          <Text style={styles.radioLabel} allowFontScaling={false}>{label}</Text>
                          <Text style={styles.radioSub} allowFontScaling={false}>{sub}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Circle picker when circle-only selected */}
                  {reelVisMode === "circle-only" && (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      {selectedCircleId ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.bgElevated, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: Colors.borderDefault }}>
                            <Ionicons name="people-circle" size={20} color={Colors.primary} />
                            <Text style={{ fontSize: 13, fontWeight: "600", color: Colors.textPrimary, flex: 1 }} numberOfLines={1}>
                              {adminCircles.find((c: any) => c._id === selectedCircleId)?.name ?? "Selected circle"}
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => setSelectedCircleId(null)} style={{ padding: 8 }}>
                            <Text style={{ fontSize: 12, fontWeight: "600", color: Colors.primary }}>Change</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={{ gap: 6 }}>
                          {adminCircles.slice(0, 5).map((c: any) => (
                            <TouchableOpacity
                              key={c._id}
                              style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.bgElevated, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: Colors.borderDefault }}
                              onPress={() => setSelectedCircleId(c._id)}
                            >
                              <Ionicons name="people-circle-outline" size={18} color={Colors.textMuted} />
                              <Text style={{ fontSize: 13, color: Colors.textPrimary, flex: 1 }} numberOfLines={1}>{c.name}</Text>
                              <Text style={{ fontSize: 11, color: Colors.textMuted }}>{c.currentMembers} members</Text>
                            </TouchableOpacity>
                          ))}
                          {adminCircles.length === 0 && (
                            <Text style={{ fontSize: 12, color: Colors.textMuted, textAlign: "center", padding: 10 }}>
                              No circles available. Create a circle first.
                            </Text>
                          )}
                        </View>
                      )}
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* ════════════════════════════════════════════════════════
                STEP 3 — Settings
            ════════════════════════════════════════════════════════ */}
            {step === 3 && (
              <View style={styles.stepBody}>
                {/* Sensitive toggle */}
                <View style={styles.toggleRow}>
                  <View style={styles.toggleInfo}>
                    <Text style={styles.toggleLabel} allowFontScaling={false}>Sensitive Content</Text>
                    <Text style={styles.toggleSub} allowFontScaling={false}>Adds a warning before playback</Text>
                  </View>
                  <Switch value={isSensitive} onValueChange={setIsSensitive} trackColor={{ false: Colors.bgElevated, true: Colors.actionPrimary }} thumbColor="#fff" accessibilityLabel="Mark as sensitive" />
                </View>

                {/* Gated toggle */}
                <View style={styles.toggleRow}>
                  <View style={styles.toggleInfo}>
                    <Text style={styles.toggleLabel} allowFontScaling={false}>Premium (Paid)</Text>
                    <Text style={styles.toggleSub} allowFontScaling={false}>Viewers must pay to watch</Text>
                  </View>
                  <Switch value={isGated} onValueChange={setIsGated} trackColor={{ false: Colors.bgElevated, true: Colors.actionPrimary }} thumbColor="#fff" accessibilityLabel="Make premium" />
                </View>

                {/* Price fields */}
                {isGated && (
                  <View style={styles.priceRow}>
                    <View style={styles.priceAmountWrap}>
                      <Text style={styles.fieldLabel} allowFontScaling={false}>Price</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="1.00"
                        placeholderTextColor={Colors.textDisabled}
                        value={priceAmount}
                        onChangeText={setPriceAmount}
                        keyboardType="decimal-pad"
                        accessibilityLabel="Price amount"
                      />
                    </View>
                    <View style={styles.priceCurrencyWrap}>
                      <Text style={styles.fieldLabel} allowFontScaling={false}>Currency</Text>
                      <TouchableOpacity style={styles.textInput} onPress={() => setCurrencyOpen((o) => !o)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Select currency">
                        <Text style={styles.currencyBtnText} allowFontScaling={false}>{CURRENCY_SYMBOLS[priceCurrency]} {priceCurrency}</Text>
                      </TouchableOpacity>
                      {currencyOpen && (
                        <View style={styles.currencyDropdown}>
                          {CURRENCIES.map((c) => (
                            <TouchableOpacity key={c} style={[styles.currencyItem, priceCurrency === c && styles.currencyItemActive]} onPress={() => { setPriceCurrency(c as Currency); setCurrencyOpen(false); }} activeOpacity={0.8}>
                              <Text style={styles.currencyItemText} allowFontScaling={false}>{CURRENCY_SYMBOLS[c as Currency]} {c}</Text>
                              {priceCurrency === c && <Ionicons name="checkmark" size={14} color={Colors.actionPrimary} />}
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* ── Nav buttons ──────────────────────────────────────── */}
            <View style={styles.navRow}>
              <TouchableOpacity style={styles.backBtn} onPress={handleBack} disabled={submitting} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={step === 1 ? "Cancel" : "Back"}>
                <Ionicons name="chevron-back" size={18} color={Colors.textSecondary} />
                <Text style={styles.backBtnText} allowFontScaling={false}>{step === 1 ? "Cancel" : "Back"}</Text>
              </TouchableOpacity>

              {step < TOTAL_STEPS ? (
                <TouchableOpacity style={styles.nextBtn} onPress={handleNext} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Next">
                  <Text style={styles.nextBtnText} allowFontScaling={false}>Next</Text>
                  <Ionicons name="chevron-forward" size={18} color="#fff" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={[styles.nextBtn, (submitting || submissionSuccess !== null) && styles.nextBtnDisabled]} onPress={handleSubmit} disabled={submitting || submissionSuccess !== null} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Publish">
                  {submitting ? (
                    <><ActivityIndicator size="small" color="#fff" /><Text style={styles.nextBtnText} allowFontScaling={false}>Publishing…</Text></>
                  ) : (
                    <><Ionicons name="send-outline" size={18} color="#fff" /><Text style={styles.nextBtnText} allowFontScaling={false}>Publish</Text></>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>

          {/* ── Submission Confirmation Modal ── */}
          <Modal
            visible={submissionSuccess !== null}
            transparent
            animationType="fade"
            onRequestClose={() => router.replace("/(tabs)/for-you")}
          >
            <View style={sModalStyles.overlay}>
              <View style={sModalStyles.card}>
                <View style={[sModalStyles.iconCircle, { backgroundColor: submissionSuccess?.isReview ? "rgba(234, 179, 8, 0.15)" : "rgba(34, 197, 94, 0.15)" }]}>
                  <Ionicons
                    name={submissionSuccess?.isReview ? "time" : "checkmark-circle"}
                    size={48}
                    color={submissionSuccess?.isReview ? "#eab308" : "#22c55e"}
                  />
                </View>
                <Text style={sModalStyles.title}>
                  {submissionSuccess?.isReview ? "Submitted for Review" : "Pulse Published!"}
                </Text>
                <Text style={sModalStyles.message}>
                  {submissionSuccess?.isReview
                    ? "Your pulse has been submitted and is currently under review by our moderation team. You will receive an in-app notification once it is approved."
                    : "Your pulse is now live and visible to the Ambrosia community."}
                </Text>
                <TouchableOpacity
                  style={sModalStyles.button}
                  onPress={() => router.replace("/(tabs)/for-you")}
                  activeOpacity={0.85}
                >
                  <Text style={sModalStyles.buttonText}>Return to Feed</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </KeyboardAvoidingView>
      </MobileCard>
    </AppBackground>
  );
}

export default function WriteReelScreen() {
  return (
    <>
      <AuthLoading><AppLoader /></AuthLoading>
      <Unauthenticated><Redirect href="/" /></Unauthenticated>
      <Authenticated><WriteReelContent /></Authenticated>
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1 },
  formCardContainer: { flex: 1, paddingTop: 0, paddingBottom: 0 },
  formCard: { flex: 1, padding: 0 },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.space4,
    paddingBottom: spacing.space3,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  headerBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, ...typeScale.headingMD, color: Colors.textPrimary, textAlign: "center" },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { padding: spacing.space4, gap: spacing.space4 },

  // Progress
  progressSection: { marginBottom: spacing.space2 },
  progressLabels: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.space2 },
  stepCounter: { ...typeScale.labelSM, color: Colors.textSecondary, fontWeight: "600" },
  stepName: { ...typeScale.caption, color: Colors.textMuted },

  // Step header
  stepHeader: { marginBottom: spacing.space4, gap: spacing.space1 },
  stepTitle: { ...typeScale.headingLG, color: Colors.textPrimary, fontWeight: "700" },
  stepSubtitle: { ...typeScale.bodyMD, color: Colors.textMuted, lineHeight: 22 },

  // Step body
  stepBody: { gap: spacing.space4 },

  // Video picker
  videoPicker: {
    height: 220, borderRadius: 16, borderWidth: 2,
    borderColor: Colors.borderDefault, borderStyle: "dashed",
    backgroundColor: Colors.bgElevated,
    alignItems: "center", justifyContent: "center", gap: spacing.space2,
  },
  videoPickerTitle: { ...typeScale.headingSM, color: Colors.textSecondary },
  videoPickerSub:   { ...typeScale.bodySM, color: Colors.textDisabled },
  videoPreviewWrap: { height: 220, borderRadius: 16, overflow: "hidden", backgroundColor: "#000" },
  videoPreview:     { width: "100%", height: "100%" },
  removeVideoBtn:   { position: "absolute", top: spacing.space2, right: spacing.space2 },

  // Fields
  field: { gap: spacing.space2 },
  fieldLabel:    { ...typeScale.labelSM, color: Colors.textSecondary, fontWeight: "600" },
  fieldLabelRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.space2 },
  fieldRequired: { ...typeScale.caption, color: Colors.actionPrimary, fontWeight: "700" },
  fieldHint:     { ...typeScale.caption, color: Colors.textDisabled },
  charCount:     { ...typeScale.caption, color: Colors.textDisabled, textAlign: "right" },
  textInput: {
    height: 48, backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderDefault,
    borderRadius: 12, paddingHorizontal: spacing.space4,
    ...typeScale.bodyMD, color: Colors.textPrimary, justifyContent: "center",
  },
  textArea: {
    minHeight: 80, backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderDefault,
    borderRadius: 12, paddingHorizontal: spacing.space4, paddingTop: spacing.space3,
    ...typeScale.bodyMD, color: Colors.textPrimary,
  },

  // Cover picker
  coverPicker: {
    height: 160, borderRadius: 12, borderWidth: 2,
    borderColor: Colors.borderDefault, borderStyle: "dashed",
    backgroundColor: Colors.bgElevated,
    alignItems: "center", justifyContent: "center", gap: spacing.space2,
  },
  coverPickerTitle: { ...typeScale.labelMD, color: Colors.textSecondary },
  coverPickerSub:   { ...typeScale.bodySM, color: Colors.textDisabled },
  coverPreviewWrap: { height: 160, borderRadius: 12, overflow: "hidden", backgroundColor: Colors.bgElevated },
  coverPreview:     { width: "100%", height: "100%" },
  removeCoverBtn:   { position: "absolute", top: spacing.space2, right: spacing.space2 },
  changeCoverBtn: {
    position: "absolute", bottom: spacing.space2, right: spacing.space2,
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "rgba(0,0,0,0.65)", borderRadius: 8,
    paddingHorizontal: spacing.space3, paddingVertical: spacing.space1,
  },
  changeCoverText: { ...typeScale.caption, color: "#fff", fontWeight: "600" },

  // Radio group
  radioGroup: { gap: spacing.space2 },
  radioRow: {
    flexDirection: "row", alignItems: "center", gap: spacing.space3,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderDefault,
    borderRadius: 12, padding: spacing.space3,
  },
  radioRowActive: { borderColor: Colors.actionPrimary, backgroundColor: Colors.bgPrimarySubtle },
  radioCircle: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: Colors.borderDefault,
    alignItems: "center", justifyContent: "center",
  },
  radioCircleActive: { borderColor: Colors.actionPrimary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.actionPrimary },
  radioText:  { flex: 1 },
  radioLabel: { ...typeScale.labelMD, color: Colors.textPrimary },
  radioSub:   { ...typeScale.caption, color: Colors.textMuted, marginTop: 2 },

  // Toggles
  toggleRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderDefault,
    borderRadius: 12, padding: spacing.space4,
  },
  toggleInfo:  { flex: 1, marginRight: spacing.space4 },
  toggleLabel: { ...typeScale.labelMD, color: Colors.textPrimary },
  toggleSub:   { ...typeScale.caption, color: Colors.textMuted, marginTop: 2 },

  // Price row
  priceRow:         { flexDirection: "row", gap: spacing.space3 },
  priceAmountWrap:  { flex: 1, gap: spacing.space2 },
  priceCurrencyWrap:{ flex: 1, gap: spacing.space2, zIndex: 10 },
  currencyBtnText:  { ...typeScale.bodyMD, color: Colors.textPrimary },
  currencyDropdown: {
    position: "absolute", top: 80, left: 0, right: 0,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderDefault,
    borderRadius: 12, overflow: "hidden", zIndex: 100,
  },
  currencyItem: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.space4, paddingVertical: spacing.space3,
    borderBottomWidth: 1, borderBottomColor: Colors.borderSubtle,
  },
  currencyItemActive: { backgroundColor: Colors.bgPrimarySubtle },
  currencyItemText:   { ...typeScale.bodyMD, color: Colors.textPrimary },

  // Nav buttons
  navRow: { flexDirection: "row", gap: spacing.space3, marginTop: spacing.space4 },
  backBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4,
    height: 50, borderRadius: radius.radiusMD,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1, borderColor: Colors.borderSubtle,
  },
  backBtnText: { ...typeScale.labelSM, color: Colors.textSecondary, fontWeight: "600", fontSize: 15 },
  nextBtn: {
    flex: 2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    height: 50, borderRadius: radius.radiusMD, backgroundColor: Colors.actionPrimary,
  },
  nextBtnDisabled: { opacity: 0.7 },
  nextBtnText: { fontSize: 15, fontWeight: "700", color: "#fff" },
});

const sModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: Colors.bgElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    padding: 24,
    alignItems: "center",
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: Colors.textPrimary,
    textAlign: "center",
    marginBottom: 10,
  },
  message: {
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  button: {
    backgroundColor: Colors.actionPrimary,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 28,
    width: "100%",
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
});
