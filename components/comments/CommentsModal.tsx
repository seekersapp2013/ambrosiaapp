/**
 * CommentsModal
 * Shared slide-up bottom sheet container for both Article and Pulse (Reel) comments.
 * Ensures a solid navy-blue surface so underlying content and engagement bars
 * never bleed through.
 */

import React, { useRef, useEffect } from "react";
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
import { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { useCardInsets } from "@/components/MobileCard";
import { ThreadedComments, type CommentRecord } from "@/components/comments/ThreadedComments";

interface CommentsModalProps {
  visible: boolean;
  onClose: () => void;
  comments: CommentRecord[] | undefined;
  onSubmitComment: (content: string, parentId?: Id<"comments">) => Promise<void>;
}

export function CommentsModal({
  visible,
  onClose,
  comments,
  onSubmitComment,
}: CommentsModalProps) {
  const cardInsets = useCardInsets();
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: visible ? 1 : 0,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();
  }, [visible, slideAnim]);

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [500, 0],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* Navy-tinted backdrop */}
      <Pressable style={styles.backdrop} onPress={onClose} />

      {/* Solid navy-blue sheet */}
      <Animated.View
        style={[
          styles.sheetOuter,
          { left: cardInsets.left, right: cardInsets.right, transform: [{ translateY }] },
        ]}
      >
        <View style={styles.sheetCard}>
          {/* Handle bar + Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.handleWrap}>
              <View style={styles.handle} />
            </View>
            <View style={styles.headerRow}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>
                Comments
                {comments !== undefined && (
                  <Text style={styles.sheetCount}> ({comments.length})</Text>
                )}
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Close comments"
              >
                <Ionicons name="close" size={22} color="#D1D5DB" />
              </TouchableOpacity>
            </View>
          </View>

          <KeyboardAvoidingView
            style={styles.sheetBody}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={0}
          >
            <ThreadedComments
              comments={comments}
              onSubmitComment={onSubmitComment}
            />
          </KeyboardAvoidingView>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 18, 51, 0.80)",
  },

  sheetOuter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "65%",
  },

  sheetCard: {
    flex: 1,
    backgroundColor: "#0B2253",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.30)",
    overflow: "hidden",
  },

  sheetHeader: {
    paddingHorizontal: spacing.space4,
    paddingBottom: spacing.space3,
    backgroundColor: "#001233",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.10)",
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
    backgroundColor: "rgba(255, 255, 255, 0.25)",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sheetTitle: {
    flex: 1,
    ...typeScale.headingMD,
    color: "#FFFFFF",
    textAlign: "center",
  },
  sheetCount: {
    color: "#9CA3AF",
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },

  sheetBody: {
    flex: 1,
    backgroundColor: "#0B2253",
  },
});
