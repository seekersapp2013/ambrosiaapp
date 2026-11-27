/**
 * ArticleCommentsSheet
 * Slide-up bottom sheet with threaded comment list + reply input for articles.
 * Structurally identical to ReelCommentsSheet — only the Convex
 * query/mutation targets differ (engagement.getArticleComments /
 * engagement.commentArticle).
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
interface ArticleCommentsSheetProps {
  articleId: Id<"articles"> | null;
  visible: boolean;
  onClose: () => void;
}

// ─── Sheet ────────────────────────────────────────────────────────────────────
export function ArticleCommentsSheet({
  articleId,
  visible,
  onClose,
}: ArticleCommentsSheetProps) {
  const cardInsets = useCardInsets();
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Header always uses dark-mode appearance for contrast
  const headerBg = "#0F0F1E";
  const headerText = "#FFFFFF";
  const headerIcon = "#D1D5DB";
  const headerBorder = "rgba(255,255,255,0.08)";

  const comments = useQuery(
    api.engagement.getArticleComments,
    articleId ? { articleId } : "skip"
  );
  const commentArticle = useMutation(api.engagement.commentArticle);

  // Slide in/out animation — mirrors ReelCommentsSheet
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
      if (!articleId) return;
      await commentArticle({ articleId, content, parentId });
    },
    [articleId, commentArticle]
  );

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [500, 0],
  });

  if (!visible && !articleId) return null;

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

      {/* Sheet */}
      <Animated.View
        style={[
          styles.sheetOuter,
          { left: cardInsets.left, right: cardInsets.right, transform: [{ translateY }] },
        ]}
      >
        <MobileCard style={styles.card} containerStyle={styles.cardContainer}>
          {/* Handle bar — inside the dark header */}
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

  sheetOuter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "65%",
  },

  cardContainer: {
    flex: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },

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

  sheetBody: { flex: 1, backgroundColor: "transparent" },
});
