/**
 * ReelCommentsSheet
 * Slide-up bottom sheet with threaded comment list + reply input.
 * Renders as a Modal so it sits above the reel video without clipping issues.
 */

import React, { useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Animated,
  Pressable,
} from "react-native";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { MobileCard, useCardInsets } from "@/components/MobileCard";
import { ThreadedComments, type CommentRecord } from "@/components/comments/ThreadedComments";

// ─── Props ────────────────────────────────────────────────────────────────────
interface ReelCommentsSheetProps {
  reelId: Id<"reels"> | null;
  visible: boolean;
  onClose: () => void;
}

// ─── Sheet ────────────────────────────────────────────────────────────────────
export function ReelCommentsSheet({
  reelId,
  visible,
  onClose,
}: ReelCommentsSheetProps) {
  const cardInsets = useCardInsets();
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Header always uses dark-mode appearance for contrast
  const headerBg = "#0F0F1E";
  const headerText = "#FFFFFF";
  const headerIcon = "#D1D5DB";
  const headerBorder = "rgba(255,255,255,0.08)";

  const comments = useQuery(
    api.engagement.getReelComments,
    reelId ? { reelId } : "skip"
  );
  const commentReel = useMutation(api.engagement.commentReel);

  // Slide in/out animation
  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: visible ? 1 : 0,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();
  }, [visible, slideAnim]);

  const handleSubmitComment = useCallback(
    async (content: string, parentId?: Id<"comments">) => {
      if (!reelId) return;
      await commentReel({ reelId, content, parentId });
    },
    [reelId, commentReel]
  );

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [500, 0],
  });

  if (!visible && !reelId) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* Backdrop */}
      <Pressable style={styles.backdrop} onPress={onClose} />

      {/* Sheet — MobileCard wraps everything including the header */}
      <Animated.View
        style={[
          styles.sheetOuter,
          { left: cardInsets.left, right: cardInsets.right, transform: [{ translateY }] },
        ]}
      >
        <MobileCard style={styles.card} containerStyle={styles.cardContainer}>
          {/* Handle bar + Header — merged so dark bg starts at top */}
          <View
            style={[
              styles.sheetHeader,
              { backgroundColor: headerBg, borderBottomColor: headerBorder },
            ]}
          >
            <View style={styles.handleWrap}>
              <View style={styles.handle} />
            </View>
            <View style={styles.headerRow}>
              <Text style={[styles.sheetTitle, { color: headerText }]} allowFontScaling={false}>
                Comments
                {comments !== undefined && (
                  <Text style={{ color: "#9CA3AF" }}> ({comments.length})</Text>
                )}
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Close comments"
              >
                <Ionicons name="close" size={22} color={headerIcon} />
              </TouchableOpacity>
            </View>
          </View>

          <KeyboardAvoidingView
            style={styles.sheetBody}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={0}
          >
            <ThreadedComments
              comments={comments as CommentRecord[] | undefined}
              onSubmitComment={handleSubmitComment}
            />
          </KeyboardAvoidingView>
        </MobileCard>
      </Animated.View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },

  // Animated wrapper — anchored to bottom of screen
  sheetOuter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "65%",
  },

  // MobileCard container fills the sheetOuter, no extra padding
  cardContainer: {
    flex: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },

  // MobileCard panel — square bottom corners so it sits flush at screen edge
  card: {
    flex: 1,
    padding: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },

  sheetHeader: {
    paddingHorizontal: spacing.space4,
    paddingBottom: spacing.space3,
    borderBottomWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleWrap: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.20)",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sheetTitle: {
    flex: 1,
    ...typeScale.headingMD,
    textAlign: "center",
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },

  sheetBody: {
    flex: 1,
    backgroundColor: "transparent",
  },
});
