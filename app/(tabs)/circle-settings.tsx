/**
 * Circle Settings Screen
 *
 * Edit circle details (creator/admin). Delete circle (creator only).
 * Phase 8 — PLAN.MD
 */

import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useMutation } from "convex/react";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { MobileCard } from "@/components/MobileCard";
import { Colors } from "@/constants/Colors";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { CategoryMultiSelect } from "@/components/CategoryMultiSelect";

const STANDARD_FEATURES = [
  "Expert Articles",
  "Health guide",
  "Question & Answers",
  "Shared Experiences",
  "Community",
  "Nutrition & Wellness",
];

export default function CircleSettingsScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const { circleId } = useLocalSearchParams<{ circleId: string }>();

  // ── Data ────────────────────────────────────────────────────────────────────
  const circle = useQuery(
    api.circles.getCircleById,
    circleId ? { circleId: circleId as Id<"circles"> } : "skip"
  );
  const updateCircle = useMutation(api.circles.updateCircle);
  const deleteCircle = useMutation(api.circles.deleteCircle);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  // ── Form state ─────────────────────────────────────────────────────────────
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverMime, setCoverMime] = useState<string>("image/jpeg");
  const [coverStorageId, setCoverStorageId] = useState<string | undefined>(undefined);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([...STANDARD_FEATURES]);
  const [maxMembers, setMaxMembers] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<Id<"categories">[]>([]);
  const [postingPermission, setPostingPermission] = useState<"EVERYONE" | "ADMINS_ONLY">("EVERYONE");
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [showDeleteSection, setShowDeleteSection] = useState(false);

  // ── Populate from circle ───────────────────────────────────────────────────
  useEffect(() => {
    if (circle) {
      setName(circle.name ?? "");
      setDescription(circle.description ?? "");
      setSubtitle((circle as any).subtitle ?? "");
      setCoverStorageId(circle.coverImage ?? undefined);
      setCoverUri(null);
      setSelectedFeatures(
        (circle as any).featuresOffered && (circle as any).featuresOffered.length > 0
          ? (circle as any).featuresOffered
          : [...STANDARD_FEATURES]
      );
      setMaxMembers(circle.maxMembers ? String(circle.maxMembers) : "");
      setTagsInput((circle.tags ?? []).join(", "));
      setSelectedCategories((circle as any).categories ?? (circle.category ? [circle.category] : []));
      setSelectedCategoryIds((circle as any).categoryIds ?? []);
      setPostingPermission(
        (circle.postingPermission as "EVERYONE" | "ADMINS_ONLY") ?? "EVERYONE"
      );
    }
  }, [circle?._id]);

  // ── Derived ─────────────────────────────────────────────────────────────────
  const isCreator = circle?.membership?.role === "CREATOR";
  const isAdmin =
    circle?.membership?.role === "CREATOR" ||
    circle?.membership?.role === "ADMIN";

  // ── Save ────────────────────────────────────────────────────────────────────
  const pickCoverImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setCoverUri(result.assets[0].uri);
        setCoverMime(result.assets[0].mimeType ?? "image/jpeg");
      }
    } catch (e: any) {
      Alert.alert("Error", "Could not pick image: " + (e?.message || "Unknown error"));
    }
  };

  const toggleFeature = (feat: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(feat) ? prev.filter((f) => f !== feat) : [...prev, feat]
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert("Validation", "Circle name is required.");
      return;
    }
    if (!circleId) return;
    setIsSaving(true);
    try {
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      let finalCoverId = coverStorageId;
      if (coverUri) {
        try {
          const uploadUrl = await generateUploadUrl({});
          const res = await fetch(coverUri);
          const blob = await res.blob();
          const uploadRes = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": coverMime || blob.type || "image/jpeg" },
            body: blob,
          });
          if (uploadRes.ok) {
            const json = await uploadRes.json();
            finalCoverId = json.storageId;
            setCoverStorageId(finalCoverId);
          }
        } catch (uploadErr) {
          console.warn("Cover update upload failed:", uploadErr);
        }
      }

      await updateCircle({
        circleId: circleId as Id<"circles">,
        name: name.trim(),
        subtitle: subtitle.trim() ? subtitle.trim().slice(0, 60) : undefined,
        coverImage: finalCoverId,
        featuresOffered: selectedFeatures.length > 0 ? selectedFeatures : undefined,
        description: description.trim(),
        categoryIds: selectedCategoryIds.length > 0 ? selectedCategoryIds : undefined,
        categories: selectedCategories.length > 0 ? selectedCategories : undefined,
        maxMembers: maxMembers ? parseInt(maxMembers, 10) : undefined,
        tags,
        postingPermission,
      });
      Alert.alert("Saved", "Circle settings updated.");
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to save.");
    } finally {
      setIsSaving(false);
    }
  };

  // ── Delete ───────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (deleteConfirmText !== circle?.name) {
      Alert.alert("Incorrect Name", "Please type the exact circle name to confirm deletion.");
      return;
    }
    if (!circleId) return;
    try {
      await deleteCircle({ circleId: circleId as Id<"circles"> });
      router.replace("/(tabs)/circle" as any);
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to delete.");
    }
  };

  const copyInviteCode = async () => {
    if (circle?.inviteCode) {
      await Clipboard.setStringAsync(circle.inviteCode);
      Alert.alert("Copied", "Invite code copied.");
    }
  };

  if (circle === undefined) {
    return (
      <AppBackground>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      </AppBackground>
    );
  }

  if (circle === null || !isAdmin) {
    return (
      <AppBackground>
        <View style={styles.loadingWrap}>
          <Text style={styles.errorText}>No access.</Text>
          <TouchableOpacity onPress={() => history.goBack(router, "/(tabs)/circle")}>
            <Text style={styles.backLink}>Go back</Text>
          </TouchableOpacity>
        </View>
      </AppBackground>
    );
  }

  return (
    <AppBackground>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
      >
        <MobileCard>
          <TopNav showBackButton={false} feedLabel="CIRCLES" />
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => history.goBack(router, "/(tabs)/circle")}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Circle Settings</Text>
            <View style={{ width: 36 }} />
          </View>

          <View style={styles.form}>
            {/* Cover Image */}
            <View style={styles.field}>
              <Text style={styles.label}>Cover Image</Text>
              {coverUri || coverStorageId ? (
                <View style={styles.coverPreviewContainer}>
                  <Image
                    source={{ uri: coverUri || coverStorageId }}
                    style={styles.coverPreviewImage}
                    resizeMode="cover"
                  />
                  <View style={styles.coverPreviewOverlay}>
                    <TouchableOpacity
                      style={styles.coverActionBtn}
                      onPress={pickCoverImage}
                      accessibilityRole="button"
                      accessibilityLabel="Change cover image"
                    >
                      <Ionicons name="camera" size={15} color="#fff" />
                      <Text style={styles.coverActionBtnText}>Change</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.coverActionBtn, styles.coverRemoveBtn]}
                      onPress={() => {
                        setCoverUri(null);
                        setCoverStorageId(undefined);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Remove cover image"
                    >
                      <Ionicons name="trash" size={15} color="#fff" />
                      <Text style={styles.coverActionBtnText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.coverPlaceholder}
                  onPress={pickCoverImage}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Upload cover image"
                >
                  <Ionicons name="image-outline" size={26} color={Colors.textMuted} />
                  <Text style={styles.coverPlaceholderText}>Upload Cover Image (16:9)</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Name */}
            <View style={styles.field}>
              <Text style={styles.label}>Circle Name *</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                maxLength={60}
                accessibilityLabel="Circle name"
              />
            </View>

            {/* Subtitle / Tagline */}
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Subtitle / Tagline (optional)</Text>
                <Text style={styles.charCountText}>{subtitle.length}/60</Text>
              </View>
              <TextInput
                style={styles.input}
                placeholder="e.g. Primary Health Care"
                placeholderTextColor={Colors.textMuted}
                value={subtitle}
                onChangeText={setSubtitle}
                maxLength={60}
                accessibilityLabel="Circle subtitle"
              />
            </View>

            {/* Description */}
            <View style={styles.field}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                multiline
                textAlignVertical="top"
                maxLength={500}
                accessibilityLabel="Description"
              />
            </View>

            {/* Type & Access (read-only) */}
            <View style={styles.readOnlyCard}>
              <Ionicons name="information-circle-outline" size={16} color={Colors.statusInfo} />
              <Text style={styles.readOnlyText}>
                Circle type ({circle.type}) and access type ({circle.accessType}) cannot be changed
                after creation.
              </Text>
            </View>

            {/* Posting Permission */}
            <View style={styles.field}>
              <Text style={styles.label}>Posting Permission</Text>
              <View style={styles.tileRow}>
                {(["EVERYONE", "ADMINS_ONLY"] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.tile, postingPermission === p && styles.tileActive]}
                    onPress={() => setPostingPermission(p)}
                    activeOpacity={0.8}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: postingPermission === p }}
                  >
                    <Ionicons
                      name={p === "EVERYONE" ? "chatbubbles-outline" : "shield-outline"}
                      size={16}
                      color={postingPermission === p ? Colors.primary : Colors.textMuted}
                    />
                    <Text style={[styles.tileText, postingPermission === p && styles.tileTextActive]}>
                      {p === "EVERYONE" ? "Everyone" : "Admins Only"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Max Members */}
            <View style={styles.field}>
              <Text style={styles.label}>Max Members (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="No limit"
                placeholderTextColor={Colors.textMuted}
                value={maxMembers}
                onChangeText={setMaxMembers}
                keyboardType="number-pad"
                accessibilityLabel="Max members"
              />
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

            {/* Tags */}
            <View style={styles.field}>
              <Text style={styles.label}>Tags (comma-separated)</Text>
              <TextInput
                style={styles.input}
                value={tagsInput}
                onChangeText={setTagsInput}
                placeholder="health, wellness"
                placeholderTextColor={Colors.textMuted}
                accessibilityLabel="Tags"
              />
            </View>

            {/* What you will find here (Features Offered) */}
            <View style={styles.field}>
              <Text style={styles.label}>What you will find here (Features Offered)</Text>
              <Text style={styles.fieldSubtext}>Select the offerings available in this circle:</Text>
              <View style={styles.featuresChipGrid}>
                {STANDARD_FEATURES.map((feat) => {
                  const isSelected = selectedFeatures.includes(feat);
                  return (
                    <TouchableOpacity
                      key={feat}
                      style={[styles.featureChip, isSelected && styles.featureChipActive]}
                      onPress={() => toggleFeature(feat)}
                      activeOpacity={0.8}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                    >
                      <View style={[styles.featureDot, isSelected && styles.featureDotActive]} />
                      <Text style={[styles.featureChipText, isSelected && styles.featureChipTextActive]}>
                        {feat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Invite code (private circles) */}
            {circle.type === "PRIVATE" && circle.inviteCode && (
              <View style={styles.field}>
                <Text style={styles.label}>Invite Code</Text>
                <View style={styles.inviteRow}>
                  <Text style={styles.inviteCode}>{circle.inviteCode}</Text>
                  <TouchableOpacity
                    style={styles.copyBtn}
                    onPress={copyInviteCode}
                    accessibilityRole="button"
                    accessibilityLabel="Copy invite code"
                  >
                    <Ionicons name="copy-outline" size={14} color={Colors.statusInfo} />
                    <Text style={styles.copyBtnText}>Copy</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Save button */}
            <TouchableOpacity
              style={[styles.saveBtn, isSaving && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Save settings"
            >
              {isSaving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Save Settings</Text>
              )}
            </TouchableOpacity>

            {/* ── Danger Zone (creator only) ─────────────────────────────── */}
            {isCreator && (
              <View style={styles.dangerZone}>
                <TouchableOpacity
                  style={styles.dangerHeader}
                  onPress={() => setShowDeleteSection(!showDeleteSection)}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle danger zone"
                >
                  <Ionicons name="warning-outline" size={18} color={Colors.statusDanger} />
                  <Text style={styles.dangerTitle}>Danger Zone</Text>
                  <Ionicons
                    name={showDeleteSection ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={Colors.statusDanger}
                    style={{ marginLeft: "auto" }}
                  />
                </TouchableOpacity>

                {showDeleteSection && (
                  <View style={styles.dangerContent}>
                    <Text style={styles.dangerWarning}>
                      Deleting this circle is permanent and cannot be undone. All messages and
                      memberships will be lost.
                    </Text>
                    <Text style={styles.dangerInstructions}>
                      Type the circle name{" "}
                      <Text style={{ fontWeight: "700", color: Colors.textPrimary }}>
                        {circle.name}
                      </Text>{" "}
                      to confirm:
                    </Text>
                    <TextInput
                      style={styles.deleteInput}
                      placeholder={circle.name}
                      placeholderTextColor={Colors.textMuted}
                      value={deleteConfirmText}
                      onChangeText={setDeleteConfirmText}
                      accessibilityLabel="Confirm circle name to delete"
                    />
                    <TouchableOpacity
                      style={[
                        styles.deleteBtn,
                        deleteConfirmText !== circle.name && styles.deleteBtnDisabled,
                      ]}
                      onPress={handleDelete}
                      disabled={deleteConfirmText !== circle.name}
                      accessibilityRole="button"
                      accessibilityLabel="Delete circle"
                    >
                      <Ionicons name="trash-outline" size={16} color="#fff" />
                      <Text style={styles.deleteBtnText}>Delete Circle Forever</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        </MobileCard>
      </ScrollView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  errorText: { fontSize: 15, color: Colors.textMuted },
  backLink: { fontSize: 14, color: Colors.primary, marginTop: 8 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.bgElevated,
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: Colors.textPrimary,
  },

  form: {
    padding: 16,
    gap: 16,
  },
  field: { gap: 8 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: Colors.textSecondary,
  },
  input: {
    height: 48,
    backgroundColor: Colors.bgElevated,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
    paddingHorizontal: 14,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  textArea: {
    height: 90,
    paddingTop: 12,
    paddingBottom: 12,
    textAlignVertical: "top",
  },

  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  charCountText: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  fieldSubtext: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 4,
  },
  coverPlaceholder: {
    height: 120,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
    borderStyle: "dashed",
    backgroundColor: Colors.bgElevated,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  coverPlaceholderText: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: "500",
  },
  coverPreviewContainer: {
    height: 140,
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
  },
  coverPreviewImage: {
    width: "100%",
    height: "100%",
  },
  coverPreviewOverlay: {
    position: "absolute",
    bottom: 8,
    right: 8,
    flexDirection: "row",
    gap: 8,
  },
  coverActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0, 18, 51, 0.85)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  coverActionBtnText: {
    fontSize: 12,
    color: "#fff",
    fontWeight: "600",
  },
  coverRemoveBtn: {
    backgroundColor: "rgba(214, 10, 29, 0.85)",
  },
  featuresChipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  featureChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
  },
  featureChipActive: {
    backgroundColor: "rgba(0, 230, 0, 0.12)",
    borderColor: "#00E600",
  },
  featureDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.textMuted,
  },
  featureDotActive: {
    backgroundColor: "#00E600",
  },
  featureChipText: {
    fontSize: 12,
    fontWeight: "500",
    color: Colors.textSecondary,
  },
  featureChipTextActive: {
    color: Colors.textPrimary,
    fontWeight: "600",
  },

  readOnlyCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    backgroundColor: Colors.statusInfoBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.blueBorder,
  },
  readOnlyText: {
    flex: 1,
    fontSize: 12,
    color: Colors.statusInfo,
    lineHeight: 18,
  },

  tileRow: { flexDirection: "row", gap: 10 },
  tile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
    backgroundColor: Colors.bgElevated,
  },
  tileActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.bgPrimarySubtle,
  },
  tileText: { fontSize: 13, fontWeight: "600", color: Colors.textMuted },
  tileTextActive: { color: Colors.primary },

  inviteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.bgElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inviteCode: {
    fontSize: 18,
    fontWeight: "700",
    color: Colors.textPrimary,
    letterSpacing: 4,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: Colors.statusInfoBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.blueBorder,
  },
  copyBtnText: { fontSize: 12, fontWeight: "600", color: Colors.statusInfo },

  saveBtn: {
    height: 50,
    borderRadius: 999,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { fontSize: 15, fontWeight: "700", color: "#fff" },

  // Danger Zone
  dangerZone: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderError,
    backgroundColor: Colors.errorSurface,
    overflow: "hidden",
  },
  dangerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 14,
  },
  dangerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: Colors.statusDanger,
  },
  dangerContent: {
    padding: 14,
    paddingTop: 0,
    gap: 10,
  },
  dangerWarning: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 18,
  },
  dangerInstructions: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  deleteInput: {
    height: 44,
    backgroundColor: Colors.bgBase,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.borderError,
    paddingHorizontal: 12,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 46,
    borderRadius: 10,
    backgroundColor: Colors.actionDestructive,
  },
  deleteBtnDisabled: { opacity: 0.4 },
  deleteBtnText: { fontSize: 14, fontWeight: "700", color: "#fff" },
});
