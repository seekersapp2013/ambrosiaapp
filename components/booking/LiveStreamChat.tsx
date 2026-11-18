/**
 * LiveStreamChat
 * Slide-up real-time chat panel anchored inside the live stream screen,
 * styled in the Ambrosia Navy Health theme.
 * Subscribes to streamComments via Convex real-time query.
 */

import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  TextInput,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { spacing } from "@/tokens/spacing";

// ─── Types ────────────────────────────────────────────────────────────────────
interface LiveStreamChatProps {
  bookingId: string;
  visible: boolean;
  onClose: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function timeAgo(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  return `${Math.floor(diff / 3600)}h`;
}

// ─── Comment row ──────────────────────────────────────────────────────────────
function CommentRow({ comment }: { comment: any }) {
  const initials = (comment.author?.name ?? comment.author?.username ?? "?")
    .charAt(0)
    .toUpperCase();

  return (
    <View style={styles.commentRow}>
      <View style={styles.commentAvatar}>
        <Text style={styles.commentAvatarText} allowFontScaling={false}>
          {initials}
        </Text>
      </View>
      <View style={styles.commentBody}>
        <View style={styles.commentHeader}>
          <Text style={styles.commentName} numberOfLines={1} allowFontScaling={false}>
            {comment.author?.name ?? comment.author?.username ?? "User"}
          </Text>
          <Text style={styles.commentTime} allowFontScaling={false}>
            {timeAgo(comment.createdAt)}
          </Text>
        </View>
        <Text style={styles.commentContent} allowFontScaling={false}>
          {comment.content}
        </Text>
      </View>
    </View>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function LiveStreamChat({ bookingId, visible, onClose }: LiveStreamChatProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const slideAnim = useRef(new Animated.Value(340)).current;

  // Convex real-time subscription
  const comments = useQuery(
    api.streamComments.getStreamComments,
    { streamId: bookingId as any }
  );
  const addComment = useMutation(api.streamComments.addStreamComment);

  // Slide in/out animation
  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: visible ? 0 : 340,
      useNativeDriver: true,
      damping: 20,
      stiffness: 200,
    }).start();
  }, [visible, slideAnim]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (comments && comments.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [comments?.length]);

  async function handleSend() {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await addComment({
        streamId: bookingId as any,
        content: trimmed,
      });
      setText("");
    } catch {
      // user can retry
    } finally {
      setSending(false);
    }
  }

  if (!visible) return null;

  return (
    <Animated.View
      style={[styles.panel, { transform: [{ translateY: slideAnim }] }]}
      pointerEvents="box-none"
    >
      {/* Header */}
      <View style={styles.panelHeader}>
        <View style={styles.panelHandleBar} />
        <View style={styles.panelHeaderRow}>
          <View style={styles.panelTitleWrap}>
            <Ionicons name="chatbubbles" size={16} color="#00E600" />
            <Text style={styles.panelTitle} allowFontScaling={false}>
              Live Session Chat
            </Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Close chat"
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Messages */}
      {comments === undefined ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color="#559EFD" size="small" />
        </View>
      ) : comments.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="chatbubble-ellipses-outline" size={30} color="#559EFD" />
          <Text style={styles.emptyText} allowFontScaling={false}>
            No messages yet. Say hello to everyone in the stream!
          </Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={comments}
          keyExtractor={(item) => item._id}
          renderItem={({ item }) => <CommentRow comment={item} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: false })
          }
        />
      )}

      {/* Input */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Write a message…"
            placeholderTextColor="#64748B"
            returnKeyType="send"
            onSubmitEditing={handleSend}
            editable={!sending}
            maxLength={500}
            selectionColor="#0B2253"
            accessibilityLabel="Chat message input"
            allowFontScaling={false}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!text.trim() || sending) && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!text.trim() || sending}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            {sending ? (
              <ActivityIndicator size="small" color="#001233" />
            ) : (
              <Ionicons name="send" size={17} color="#001233" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    bottom: 92,
    left: 12,
    right: 12,
    height: 320,
    backgroundColor: "rgba(11, 34, 83, 0.97)",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.55)",
    overflow: "hidden",
    zIndex: 40,
  },

  // Header
  panelHeader: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(85, 158, 253, 0.28)",
    backgroundColor: "rgba(0, 18, 51, 0.55)",
  },
  panelHandleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(85, 158, 253, 0.45)",
    alignSelf: "center",
    marginBottom: 8,
  },
  panelHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  panelTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  panelTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#10357E",
    alignItems: "center",
    justifyContent: "center",
  },

  // Loading / empty
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
  },
  emptyText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#93C5FD",
    textAlign: "center",
  },

  // List
  listContent: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },

  // Comment row
  commentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 4,
  },
  commentAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "#559EFD",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  commentAvatarText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  commentBody: {
    flex: 1,
    backgroundColor: "rgba(16, 53, 126, 0.55)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 2,
  },
  commentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.space2,
  },
  commentName: {
    fontFamily: "Roboto_700Bold",
    fontSize: 11.5,
    color: "#93C5FD",
    fontWeight: "700",
  },
  commentTime: {
    fontSize: 10,
    color: "#64748B",
  },
  commentContent: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#FFFFFF",
    lineHeight: 17,
  },

  // Input row
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(85, 158, 253, 0.28)",
    backgroundColor: "#001233",
  },
  input: {
    flex: 1,
    height: 40,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 13,
    color: "#001233",
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#2CE51A",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
