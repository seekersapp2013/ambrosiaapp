/**
 * ThreadedComments
 * Shared threaded comment list + reply-aware input bar used across
 * ArticleCommentsSheet, ReelCommentsSheet, and the full-screen reel-comments route.
 *
 * Supports:
 * - Top-level comments (newest first)
 * - Unlimited-depth replies (oldest first within each branch)
 * - Replying to either a top-level comment or any nested reply
 * - Collapsible reply threads with reply count badges
 * - Visual thread connector lines with capped indentation for narrow screens
 */

import React, { useState, useRef, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Image,
  Alert,
} from "react-native";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";

export interface CommentAuthor {
  id?: Id<"users">;
  name?: string;
  username?: string;
  avatar?: string;
}

export interface CommentRecord {
  _id: Id<"comments">;
  _creationTime: number;
  articleId?: Id<"articles">;
  reelId?: Id<"reels">;
  authorId: Id<"users">;
  parentId?: Id<"comments">;
  content: string;
  createdAt: number;
  author?: CommentAuthor;
}

interface CommentNode {
  comment: CommentRecord;
  parentAuthorLabel?: string;
  replies: CommentNode[];
  totalDescendants: number;
}

const MAX_VISUAL_DEPTH = 3;

function getAuthorDisplayName(author?: CommentAuthor): string {
  return author?.username ?? author?.name ?? "Unknown";
}

function formatTimeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  if (m > 0) return `${m}m ago`;
  return "just now";
}

/**
 * Build a hierarchical comment tree from a flat list of comments.
 * Top-level comments stay newest-first; replies sort oldest-first so threads read naturally.
 */
function buildCommentTree(comments: CommentRecord[]): CommentNode[] {
  const byId = new Map<string, CommentRecord>();
  const childrenByParent = new Map<string, CommentRecord[]>();

  for (const c of comments) {
    byId.set(c._id, c);
  }

  const roots: CommentRecord[] = [];
  for (const c of comments) {
    if (c.parentId && byId.has(c.parentId)) {
      const list = childrenByParent.get(c.parentId) ?? [];
      list.push(c);
      childrenByParent.set(c.parentId, list);
    } else {
      roots.push(c);
    }
  }

  // Sort roots newest-first
  roots.sort((a, b) => b.createdAt - a.createdAt);

  const buildNode = (comment: CommentRecord, parentAuthorLabel?: string): CommentNode => {
    const rawChildren = childrenByParent.get(comment._id) ?? [];
    // Sort replies oldest-first for chronological conversation flow
    rawChildren.sort((a, b) => a.createdAt - b.createdAt);

    const thisAuthor = getAuthorDisplayName(comment.author);
    const replies = rawChildren.map((child) => buildNode(child, thisAuthor));
    const totalDescendants = replies.reduce(
      (sum, child) => sum + 1 + child.totalDescendants,
      0
    );

    return {
      comment,
      parentAuthorLabel,
      replies,
      totalDescendants,
    };
  };

  return roots.map((root) => buildNode(root));
}

// ─── Single Comment Item ──────────────────────────────────────────────────────
interface CommentItemProps {
  node: CommentNode;
  depth: number;
  collapsedIds: Record<string, boolean>;
  onToggleCollapse: (commentId: string) => void;
  onReply: (comment: CommentRecord) => void;
  replyingToId?: string;
}

const SHEET_BG = "#0B2253";
const SHEET_ELEVATED = "#10357E";
const SHEET_INPUT_BAR = "#001233";
const SHEET_TEXT_PRIMARY = "#FFFFFF";
const SHEET_TEXT_SECONDARY = "#E0E6ED";
const SHEET_TEXT_MUTED = "#9CA3AF";
const SHEET_BORDER = "rgba(255, 255, 255, 0.10)";
const SHEET_ACCENT = "#559EFD";

function CommentItem({
  node,
  depth,
  collapsedIds,
  onToggleCollapse,
  onReply,
  replyingToId,
}: CommentItemProps) {
  const { comment, parentAuthorLabel, replies, totalDescendants } = node;
  const isReply = depth > 0;
  const isCollapsed = Boolean(collapsedIds[comment._id]);
  const isReplyTarget = replyingToId === comment._id;

  const avatarUrl = useQuery(
    api.files.getFileUrl,
    comment.author?.avatar ? { storageId: comment.author.avatar } : "skip"
  );

  const avatarSize = isReply ? 28 : 36;

  return (
    <View style={isReply ? styles.replyBlock : styles.rootBlock}>
      <View
        style={[
          styles.commentRow,
          isReplyTarget && {
            backgroundColor: "rgba(85, 158, 253, 0.16)",
            borderRadius: 10,
            padding: spacing.space2,
            marginHorizontal: -spacing.space2,
          },
        ]}
      >
        <View
          style={[
            styles.commentAvatar,
            {
              width: avatarSize,
              height: avatarSize,
              borderRadius: avatarSize / 2,
              backgroundColor: SHEET_ELEVATED,
              borderColor: SHEET_BORDER,
            },
          ]}
        >
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={{
                width: avatarSize,
                height: avatarSize,
                borderRadius: avatarSize / 2,
              }}
              accessible={false}
            />
          ) : (
            <Ionicons
              name="person"
              size={isReply ? 14 : 18}
              color={SHEET_TEXT_MUTED}
            />
          )}
        </View>

        <View style={styles.commentBody}>
          <View style={styles.commentMeta}>
            <Text
              style={[styles.commentAuthor, { color: SHEET_TEXT_PRIMARY }]}
              allowFontScaling={false}
            >
              {getAuthorDisplayName(comment.author)}
            </Text>
            {parentAuthorLabel && (
              <Text
                style={[styles.replyingToTag, { color: SHEET_ACCENT }]}
                allowFontScaling={false}
                numberOfLines={1}
              >
                ↳ @{parentAuthorLabel}
              </Text>
            )}
            <Text
              style={[styles.commentTime, { color: SHEET_TEXT_MUTED }]}
              allowFontScaling={false}
            >
              {formatTimeAgo(comment.createdAt)}
            </Text>
          </View>

          <Text style={[styles.commentText, { color: SHEET_TEXT_SECONDARY }]}>
            {comment.content}
          </Text>

          <View style={styles.commentActions}>
            <TouchableOpacity
              onPress={() => onReply(comment)}
              style={styles.actionBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={`Reply to ${getAuthorDisplayName(comment.author)}`}
            >
              <Ionicons
                name="return-down-back-outline"
                size={14}
                color={isReplyTarget ? SHEET_ACCENT : SHEET_TEXT_MUTED}
              />
              <Text
                style={[
                  styles.actionText,
                  { color: isReplyTarget ? SHEET_ACCENT : SHEET_TEXT_MUTED },
                ]}
                allowFontScaling={false}
              >
                Reply
              </Text>
            </TouchableOpacity>

            {totalDescendants > 0 && (
              <TouchableOpacity
                onPress={() => onToggleCollapse(comment._id)}
                style={styles.actionBtn}
                activeOpacity={0.7}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={
                  isCollapsed
                    ? `View ${totalDescendants} replies`
                    : `Hide ${totalDescendants} replies`
                }
              >
                <Text
                  style={[styles.toggleRepliesText, { color: SHEET_ACCENT }]}
                  allowFontScaling={false}
                >
                  {isCollapsed
                    ? `View ${totalDescendants} ${totalDescendants === 1 ? "reply" : "replies"}`
                    : `Hide ${totalDescendants === 1 ? "reply" : "replies"}`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {!isCollapsed && replies.length > 0 && (
        <View
          style={[
            styles.repliesContainer,
            depth < MAX_VISUAL_DEPTH && styles.repliesIndented,
            { borderLeftColor: "rgba(85, 158, 253, 0.35)" },
          ]}
        >
          {replies.map((replyNode) => (
            <CommentItem
              key={replyNode.comment._id}
              node={replyNode}
              depth={depth + 1}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
              onReply={onReply}
              replyingToId={replyingToId}
            />
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Main ThreadedComments Component ──────────────────────────────────────────
interface ThreadedCommentsProps {
  comments: CommentRecord[] | undefined;
  onSubmitComment: (content: string, parentId?: Id<"comments">) => Promise<void>;
  /** Extra bottom padding for full-screen vs sheet contexts */
  bottomPadding?: number;
}

export function ThreadedComments({
  comments,
  onSubmitComment,
  bottomPadding,
}: ThreadedCommentsProps) {
  const insets = useSafeAreaInsets();
  const C = useColors();
  const inputRef = useRef<TextInput>(null);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<CommentRecord | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  // Input bar always uses solid navy-blue appearance for high contrast
  const headerBorder = SHEET_BORDER;
  const inputBarBg = SHEET_INPUT_BAR;
  const inputBg = SHEET_BG;
  const inputBorder = "rgba(85, 158, 253, 0.35)";
  const inputTextColor = SHEET_TEXT_PRIMARY;

  const threadTree = useMemo(
    () => (comments ? buildCommentTree(comments) : []),
    [comments]
  );

  const handleToggleCollapse = useCallback((commentId: string) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [commentId]: !prev[commentId],
    }));
  }, []);

  const handleStartReply = useCallback((comment: CommentRecord) => {
    setReplyingTo(comment);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  }, []);

  const handleCancelReply = useCallback(() => {
    setReplyingTo(null);
  }, []);

  const handleSubmit = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;

    const parentId = replyingTo?._id;
    setSubmitting(true);
    try {
      await onSubmitComment(trimmed, parentId);
      setText("");
      setReplyingTo(null);
      if (parentId) {
        // Ensure parent branch is expanded so the new reply is immediately visible
        setCollapsedIds((prev) => {
          if (!prev[parentId]) return prev;
          const next = { ...prev };
          delete next[parentId];
          return next;
        });
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Failed to post comment");
    } finally {
      setSubmitting(false);
    }
  }, [text, submitting, replyingTo, onSubmitComment]);

  const effectiveBottomPadding = bottomPadding ?? insets.bottom + 8;

  return (
    <View style={styles.container}>
      {comments === undefined ? (
        <View style={styles.centered}>
          <ActivityIndicator color={C.actionPrimary} />
        </View>
      ) : threadTree.length === 0 ? (
        <View style={styles.centered}>
          <Ionicons
            name="chatbubble-outline"
            size={40}
            color={SHEET_TEXT_MUTED}
          />
          <Text
            style={[styles.emptyText, { color: SHEET_TEXT_SECONDARY }]}
            allowFontScaling={false}
          >
            No comments yet
          </Text>
          <Text
            style={[styles.emptySubtext, { color: SHEET_TEXT_MUTED }]}
            allowFontScaling={false}
          >
            Be the first to comment
          </Text>
        </View>
      ) : (
        <FlatList
          data={threadTree}
          keyExtractor={(item) => item.comment._id}
          renderItem={({ item }) => (
            <CommentItem
              node={item}
              depth={0}
              collapsedIds={collapsedIds}
              onToggleCollapse={handleToggleCollapse}
              onReply={handleStartReply}
              replyingToId={replyingTo?._id}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => (
            <View style={[styles.separator, { backgroundColor: SHEET_BORDER }]} />
          )}
          style={styles.list}
          keyboardShouldPersistTaps="handled"
        />
      )}

      {/* Replying-to banner */}
      {replyingTo && (
        <View
          style={[
            styles.replyBanner,
            { backgroundColor: SHEET_ELEVATED, borderTopColor: headerBorder },
          ]}
        >
          <View style={styles.replyBannerTextWrap}>
            <Ionicons name="return-down-back-outline" size={14} color="#559EFD" />
            <Text style={styles.replyBannerLabel} numberOfLines={1} allowFontScaling={false}>
              Replying to{" "}
              <Text style={styles.replyBannerAuthor}>
                @{getAuthorDisplayName(replyingTo.author)}
              </Text>
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleCancelReply}
            style={styles.replyBannerClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cancel reply"
          >
            <Ionicons name="close" size={16} color="#9CA3AF" />
          </TouchableOpacity>
        </View>
      )}

      {/* Input bar */}
      <View
        style={[
          styles.inputBar,
          {
            paddingBottom: effectiveBottomPadding,
            backgroundColor: inputBarBg,
            borderTopColor: headerBorder,
          },
        ]}
      >
        <TextInput
          ref={inputRef}
          style={[
            styles.input,
            {
              backgroundColor: inputBg,
              borderColor: replyingTo ? "rgba(85, 158, 253, 0.55)" : inputBorder,
              color: inputTextColor,
            },
          ]}
          placeholder={
            replyingTo
              ? `Reply to @${getAuthorDisplayName(replyingTo.author)}…`
              : "Add a comment…"
          }
          placeholderTextColor="#6B7280"
          value={text}
          onChangeText={setText}
          maxLength={500}
          multiline={false}
          returnKeyType="send"
          onSubmitEditing={handleSubmit}
          editable={!submitting}
          accessibilityLabel={replyingTo ? "Reply input" : "Comment input"}
          autoFocus={false}
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            { backgroundColor: C.actionPrimary },
            (!text.trim() || submitting) && {
              backgroundColor: C.actionPrimaryDisabled,
            },
          ]}
          onPress={handleSubmit}
          disabled={!text.trim() || submitting}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={replyingTo ? "Post reply" : "Post comment"}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="send" size={18} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SHEET_BG,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: spacing.space4,
    paddingBottom: spacing.space6,
  },
  separator: {
    height: 1,
    marginVertical: spacing.space3,
  },
  rootBlock: {},
  replyBlock: {
    marginTop: spacing.space3,
  },
  commentRow: {
    flexDirection: "row",
    gap: spacing.space3,
  },
  commentAvatar: {
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
  },
  commentBody: {
    flex: 1,
  },
  commentMeta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.space2,
    marginBottom: 3,
  },
  commentAuthor: {
    ...typeScale.labelSM,
  },
  replyingToTag: {
    ...typeScale.caption,
    fontWeight: "500",
  },
  commentTime: {
    ...typeScale.caption,
  },
  commentText: {
    ...typeScale.bodyMD,
    lineHeight: 20,
  },
  commentActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space4,
    marginTop: spacing.space1,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 2,
  },
  actionText: {
    ...typeScale.caption,
    fontWeight: "600",
  },
  toggleRepliesText: {
    ...typeScale.caption,
    fontWeight: "600",
  },
  repliesContainer: {
    marginTop: spacing.space1,
  },
  repliesIndented: {
    marginLeft: spacing.space4,
    paddingLeft: spacing.space3,
    borderLeftWidth: 2,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.space3,
  },
  emptyText: {
    ...typeScale.headingSM,
  },
  emptySubtext: {
    ...typeScale.bodyMD,
  },
  replyBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space2,
    borderTopWidth: 1,
  },
  replyBannerTextWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space2,
  },
  replyBannerLabel: {
    ...typeScale.caption,
    color: "#D1D5DB",
  },
  replyBannerAuthor: {
    color: "#559EFD",
    fontWeight: "600",
  },
  replyBannerClose: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space3,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: spacing.space4,
    ...typeScale.bodyMD,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
