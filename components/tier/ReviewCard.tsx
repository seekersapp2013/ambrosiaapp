import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { radius } from "@/tokens/radius";

const STRENGTH_LABELS: Record<string, string> = {
  professionalism: "Professionalism",
  communication: "Clear Communication",
  punctuality: "Punctuality",
  compassion: "Compassion & Empathy",
  clarity: "Clarity of Advice",
  followUp: "Thorough Follow-up",
  respect: "Respect & Dignity",
  confidentiality: "Confidentiality",
};

interface ReviewCardProps {
  review: {
    _id: string;
    overallRating: number;
    comment?: string;
    isAnonymous: boolean;
    reviewerName?: string;
    reviewerAvatar?: string;
    highlightedStrengths?: string[];
    providerReply?: string;
    providerReplyAt?: number;
    createdAt: number;
  };
  providerName?: string;
  canReply?: boolean;
  onSubmitReply?: (reviewId: string, replyText: string) => Promise<void>;
}

export function ReviewCard({
  review,
  providerName,
  canReply = false,
  onSubmitReply,
}: ReviewCardProps) {
  const [isReplying, setIsReplying] = useState(false);
  const [replyText, setReplyText] = useState(review.providerReply || "");
  const [submitting, setSubmitting] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  const formattedDate = new Date(review.createdAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const formattedReplyDate = review.providerReplyAt
    ? new Date(review.providerReplyAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const handleSaveReply = async () => {
    const trimmed = replyText.trim();
    if (!trimmed) {
      setReplyError("Please enter a reply.");
      return;
    }
    if (!onSubmitReply) return;
    setReplyError(null);
    setSubmitting(true);
    try {
      await onSubmitReply(review._id, trimmed);
      setIsReplying(false);
    } catch (err: any) {
      setReplyError(err?.message || "Failed to send reply.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.userRow}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitial}>
              {(review.reviewerName || "A")[0].toUpperCase()}
            </Text>
          </View>
          <View>
            <Text style={styles.userName} allowFontScaling={false}>
              {review.reviewerName || "Anonymous Patient"}
            </Text>
            <Text style={styles.dateText} allowFontScaling={false}>
              {formattedDate}
            </Text>
          </View>
        </View>

        <View style={styles.starRow}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Ionicons
              key={star}
              name={star <= review.overallRating ? "star" : "star-outline"}
              size={15}
              color={star <= review.overallRating ? "#FFD700" : "#4B5563"}
            />
          ))}
        </View>
      </View>

      {review.highlightedStrengths && review.highlightedStrengths.length > 0 && (
        <View style={styles.pillsRow}>
          {review.highlightedStrengths.map((s) => (
            <View key={s} style={styles.strengthPill}>
              <Ionicons name="checkmark-circle-outline" size={12} color="#00E600" />
              <Text style={styles.strengthPillText} allowFontScaling={false}>
                {STRENGTH_LABELS[s] || s}
              </Text>
            </View>
          ))}
        </View>
      )}

      {review.comment ? (
        <Text style={styles.commentText} allowFontScaling={false}>
          {review.comment}
        </Text>
      ) : null}

      {/* Provider Response (visible to all visitors) */}
      {review.providerReply && !isReplying ? (
        <View style={styles.replyBox}>
          <View style={styles.replyHeader}>
            <View style={styles.replyAuthorRow}>
              <Ionicons name="return-down-forward-outline" size={14} color="#559EFD" />
              <Text style={styles.replyAuthorText} allowFontScaling={false}>
                {providerName ? `${providerName} · Provider Response` : "Provider Response"}
              </Text>
            </View>
            {formattedReplyDate ? (
              <Text style={styles.replyDateText} allowFontScaling={false}>
                {formattedReplyDate}
              </Text>
            ) : null}
          </View>
          <Text style={styles.replyBodyText} allowFontScaling={false}>
            {review.providerReply}
          </Text>
        </View>
      ) : null}

      {/* Provider Reply Action / Inline Composer (only for the reviewed provider) */}
      {canReply && !isReplying && (
        <TouchableOpacity
          style={styles.replyTriggerBtn}
          onPress={() => {
            setReplyText(review.providerReply || "");
            setReplyError(null);
            setIsReplying(true);
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={14} color="#559EFD" />
          <Text style={styles.replyTriggerText} allowFontScaling={false}>
            {review.providerReply ? "Edit Reply" : "Reply to Review"}
          </Text>
        </TouchableOpacity>
      )}

      {canReply && isReplying && (
        <View style={styles.composerBox}>
          <TextInput
            style={styles.composerInput}
            value={replyText}
            onChangeText={setReplyText}
            placeholder="Write your response to this patient..."
            placeholderTextColor="#6B7280"
            multiline
            maxLength={500}
            editable={!submitting}
          />
          {replyError ? (
            <Text style={styles.replyErrorText} allowFontScaling={false}>
              {replyError}
            </Text>
          ) : null}
          <View style={styles.composerActions}>
            <TouchableOpacity
              style={styles.cancelReplyBtn}
              onPress={() => {
                setIsReplying(false);
                setReplyError(null);
              }}
              disabled={submitting}
            >
              <Text style={styles.cancelReplyText} allowFontScaling={false}>
                Cancel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sendReplyBtn}
              onPress={handleSaveReply}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.sendReplyText} allowFontScaling={false}>
                  Send Reply
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#031240",
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#0E2963",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.55)",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitial: {
    ...typeScale.labelMedium,
    color: "#00E600",
    fontWeight: "700",
  },
  userName: {
    ...typeScale.labelMedium,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  dateText: {
    ...typeScale.bodySmall,
    color: "#93C5FD",
    fontSize: 11,
  },
  starRow: {
    flexDirection: "row",
    gap: 2,
  },
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  strengthPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0, 230, 0, 0.12)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  strengthPillText: {
    ...typeScale.labelSmall,
    color: "#00E600",
    fontWeight: "600",
  },
  commentText: {
    ...typeScale.bodyMedium,
    color: "#E2E8F0",
    marginTop: 4,
    lineHeight: 20,
  },
  replyBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#0B2253",
    borderLeftWidth: 3,
    borderLeftColor: "#559EFD",
  },
  replyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
    gap: 8,
  },
  replyAuthorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  replyAuthorText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#93C5FD",
  },
  replyDateText: {
    fontSize: 10.5,
    color: "#9CA3AF",
  },
  replyBodyText: {
    fontSize: 13,
    color: "#FFFFFF",
    lineHeight: 19,
  },
  replyTriggerBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(85, 158, 253, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
  },
  replyTriggerText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#559EFD",
  },
  composerBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#011B45",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
  },
  composerInput: {
    color: "#FFFFFF",
    fontSize: 13,
    minHeight: 64,
    textAlignVertical: "top",
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  replyErrorText: {
    color: "#EF4444",
    fontSize: 11.5,
    marginTop: 6,
  },
  composerActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  cancelReplyBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  cancelReplyText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#D1D5DB",
  },
  sendReplyBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "#0B3B8F",
    minWidth: 88,
    alignItems: "center",
  },
  sendReplyText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
