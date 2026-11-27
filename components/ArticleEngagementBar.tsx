/**
 * ArticleEngagementBar
 * Horizontal bar inside article-viewer MobileCard.
 *
 * Lock rule:
 *   Gated  → must have purchased (hasAccess === true)
 *   Free   → must have read the article (hasReadArticle === true)
 *
 * Cross-platform: pointerEvents in style (not prop) + Btn swaps
 * TouchableOpacity → View when locked, giving zero click surface on web too.
 * Share is always available regardless of lock state.
 */

import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Share,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useMutation, useQuery, useConvexAuth } from "convex/react";
import { useRouter } from "expo-router";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { ArticleCommentsSheet } from "@/components/ArticleCommentsSheet";
import { ConsultationPaymentSheet } from "@/components/ConsultationPaymentSheet";
import { GuestAuthModal } from "@/components/GuestAuthModal";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";

interface ArticleEngagementBarProps {
  articleId: Id<"articles">;
  title?: string;
  authorUsername?: string;
  authorId?: Id<"users">;
  isGated?: boolean;
  /** True when the current user has paid for or owns the article */
  hasAccess?: boolean;
}

export function ArticleEngagementBar({
  articleId,
  title,
  authorUsername,
  authorId,
  isGated = false,
  hasAccess = false,
}: ArticleEngagementBarProps) {
  const { isAuthenticated } = useConvexAuth();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [clapLoading, setClapLoading]   = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [repostLoading, setRepostLoading] = useState(false);
  const [askLoading, setAskLoading]     = useState(false);
  const [showPayment, setShowPayment]   = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionName, setGuestActionName] = useState("engage");
  const [consultationData, setConsultationData] = useState<{
    circleId: string;
    fee: number;
    currency: string;
    expertName: string;
    specialization?: string | null;
  } | null>(null);
  const C = useColors();
  const router = useRouter();

  // Lock determination:
  //   Gated  → locked if user does not have access (must purchase / unlock)
  //   Free   → unlocked (viewing the article in viewer implies reading it)
  const locked = isGated ? !hasAccess : false;

  const promptGuestAuth = (action: string) => {
    setGuestActionName(action);
    setGuestModalOpen(true);
  };

  // ── Queries ───────────────────────────────────────────────────────────────
  const myClaps      = useQuery(api.engagement.myClapsForArticle, { articleId });
  const totalClaps   = useQuery(api.engagement.totalClapsForArticle, { articleId });
  const isLiked      = useQuery(api.engagement.isLiked,      { contentType: "article", contentId: articleId });
  const isBookmarked = useQuery(api.engagement.isBookmarked, { contentType: "article", contentId: articleId });
  const commentCount = useQuery(api.engagement.getArticleComments, { articleId });
  const expertConsultationInfo = useQuery(
    api.consultations.getExpertConsultationInfo,
    authorId ? { expertId: authorId } : "skip"
  );
  const isAskEnabled = expertConsultationInfo?.askEnabled !== false;
  const { isApprovedProvider } = useIsApprovedProvider();
  const currentUser = useQuery(api.users.viewer);
  const canRepost =
    isAuthenticated &&
    isApprovedProvider &&
    !!authorId &&
    !!currentUser?._id &&
    authorId !== currentUser._id;
  const repostStatus = useQuery(
    api.reposts.getRepostStatus,
    canRepost ? { contentType: "article", contentId: articleId } : "skip"
  );

  // ── Mutations ─────────────────────────────────────────────────────────────
  const clapArticle     = useMutation(api.engagement.clapArticle);
  const likeArticle     = useMutation(api.engagement.likeArticle);
  const bookmarkArticle = useMutation(api.engagement.bookmarkArticle);
  const toggleRepost    = useMutation(api.reposts.toggleRepost);
  const startConsultation = useMutation(api.consultations.startConsultation);

  // ── Handlers (only reachable when unlocked) ───────────────────────────────
  const handleClap = useCallback(async () => {
    if (!isAuthenticated) {
      promptGuestAuth("clap");
      return;
    }
    if (clapLoading) return;
    setClapLoading(true);
    try {
      await clapArticle({ articleId, delta: 1 });
    } catch { /* server will reject if read record missing */ }
    finally { setClapLoading(false); }
  }, [isAuthenticated, clapLoading, articleId, clapArticle]);

  const handleLike = useCallback(async () => {
    if (!isAuthenticated) {
      promptGuestAuth("like articles");
      return;
    }
    try { await likeArticle({ articleId }); } catch { /* silent */ }
  }, [isAuthenticated, articleId, likeArticle]);

  const handleBookmark = useCallback(async () => {
    if (!isAuthenticated) {
      promptGuestAuth("save articles");
      return;
    }
    try { await bookmarkArticle({ articleId }); } catch { /* silent */ }
  }, [isAuthenticated, articleId, bookmarkArticle]);

  const handleRepost = useCallback(async () => {
    if (!isAuthenticated) {
      promptGuestAuth("repost content");
      return;
    }
    if (repostLoading) return;
    setRepostLoading(true);
    try {
      await toggleRepost({ contentType: "article", contentId: articleId });
    } catch (e: any) {
      Alert.alert("Repost", e?.message ?? "Could not repost this article.");
    } finally {
      setRepostLoading(false);
    }
  }, [isAuthenticated, repostLoading, toggleRepost, articleId]);

  const handleCommentOpen = useCallback(() => {
    if (!isAuthenticated) {
      promptGuestAuth("comment");
      return;
    }
    setCommentsOpen(true);
  }, [isAuthenticated]);

  const handleAskQuestion = useCallback(async () => {
    if (!isAuthenticated) {
      promptGuestAuth("ask questions");
      return;
    }
    if (!authorId || askLoading) return;
    setAskLoading(true);
    try {
      const result = await startConsultation({
        expertId: authorId,
        contentType: "article",
        contentId: articleId,
      });

      if (result.requiresPayment) {
        // Need to fetch expert info for the payment sheet
        setConsultationData({
          circleId: result.circleId,
          fee: result.fee ?? 0,
          currency: result.currency ?? expertConsultationInfo?.currency ?? "USD",
          expertName: expertConsultationInfo?.expertName ?? authorUsername ?? "Expert",
          specialization: expertConsultationInfo?.specialization ?? null,
        });
        setShowPayment(true);
      } else {
        // Navigate directly to the consultation circle chat
        router.push({
          pathname: "/(tabs)/circle-chat",
          params: { circleId: result.circleId },
        } as any);
      }
    } catch (e: any) {
      Alert.alert("Error", e.message ?? "Could not start consultation.");
    } finally {
      setAskLoading(false);
    }
  }, [isAuthenticated, authorId, articleId, askLoading, startConsultation, authorUsername, router]);

  const handleShare = useCallback(async () => {
    if (shareLoading) return;
    setShareLoading(true);
    try {
      const shareUrl = `https://app.ambrosia.africa/article-viewer?articleId=${articleId}`;
      await Share.share({
        message: `Check out "${title ?? "this article"}" by @${authorUsername ?? "creator"} on Ambrosia:\n${shareUrl}`,
        url: shareUrl,
        title: title ?? "Ambrosia Article",
      });
    } catch { /* user cancelled */ }
    finally { setShareLoading(false); }
  }, [shareLoading, articleId, title, authorUsername]);

  // ── Btn helper — TouchableOpacity when unlocked, plain View when locked ───
  const Btn = locked
    ? ({ children, style }: any) => <View style={[styles.btn, style]}>{children}</View>
    : ({ children, style, onPress, label }: any) => (
        <TouchableOpacity
          style={[styles.btn, style]}
          onPress={onPress}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          {children}
        </TouchableOpacity>
      );

  const lockReason = isGated ? "Purchase to engage" : "Read the article to engage";

  // Engagement bar is always on dark surface — use light icons/text
  const engIcon = C.isDark ? C.iconSecondary : '#9CA3AF';
  const engText = C.isDark ? C.textMuted : '#9CA3AF';

  return (
    <View style={styles.wrapper}>
      {/* Lock tooltip */}
      {locked && (
        <View style={[styles.lockTooltip, { backgroundColor: C.amberSurface, borderColor: C.amberBorder }]}>
          <Ionicons name="lock-closed" size={10} color={C.statusWarning} />
          <Text style={[styles.lockTooltipText, { color: C.statusWarning }]} allowFontScaling={false}>
            {lockReason}
          </Text>
        </View>
      )}

      {/* Bar — style-level pointerEvents for web compatibility */}
      <View style={[styles.container, { borderTopColor: C.isDark ? C.borderSubtle : 'rgba(255,255,255,0.08)', backgroundColor: C.isDark ? C.bgSurface : '#0F0F1E' }, locked && styles.containerLocked]}>

        {/* Clap */}
        <Btn onPress={handleClap} label={`Clap (${myClaps ?? 0})`}>
          {clapLoading ? (
            <ActivityIndicator size="small" color={C.actionPrimary} />
          ) : (
            <Ionicons
              name="hand-left-outline"
              size={22}
              color={(myClaps ?? 0) > 0 ? C.actionPrimary : engIcon}
            />
          )}
          <Text style={[styles.btnLabel, { color: engText }, (myClaps ?? 0) > 0 && { color: C.actionPrimary }]}
            allowFontScaling={false}>
            {totalClaps ?? 0}
          </Text>
        </Btn>

        {/* Like */}
        <Btn onPress={handleLike} label={isLiked ? "Unlike" : "Like"}>
          <Ionicons
            name={isLiked ? "heart" : "heart-outline"}
            size={22}
            color={isLiked ? "#FF3B5C" : engIcon}
          />
          <Text style={[styles.btnLabel, { color: engText }, isLiked && { color: "#FF3B5C" }]}
            allowFontScaling={false}>
            Like
          </Text>
        </Btn>

        {/* Comment */}
        <Btn onPress={handleCommentOpen} label="Comments">
          <Ionicons name="chatbubble-ellipses-outline" size={22} color={engIcon} />
          <Text style={[styles.btnLabel, { color: engText }]} allowFontScaling={false}>
            {commentCount !== undefined ? commentCount.length : "–"}
          </Text>
        </Btn>

        {/* Ask a Question — hidden if provider turned Ask off */}
        {authorId && isAskEnabled && (
          <Btn onPress={handleAskQuestion} label="Ask a question">
            {askLoading ? (
              <ActivityIndicator size="small" color={C.actionPrimary} />
            ) : (
              <Ionicons name="chatbubbles-outline" size={22} color={engIcon} />
            )}
            <Text style={[styles.btnLabel, { color: engText }]} allowFontScaling={false}>
              Ask
            </Text>
          </Btn>
        )}

        {/* Bookmark */}
        <Btn onPress={handleBookmark} label={isBookmarked ? "Remove bookmark" : "Bookmark"}>
          <Ionicons
            name={isBookmarked ? "bookmark" : "bookmark-outline"}
            size={22}
            color={isBookmarked ? C.actionPrimary : engIcon}
          />
          <Text style={[styles.btnLabel, { color: engText }, isBookmarked && { color: C.actionPrimary }]}
            allowFontScaling={false}>
            Save
          </Text>
        </Btn>

        {/* Repost — visible to other approved providers */}
        {canRepost && (
          <Btn
            onPress={handleRepost}
            label={repostStatus?.reposted ? "Undo repost" : "Repost to followers"}
          >
            {repostLoading ? (
              <ActivityIndicator size="small" color="#00E600" />
            ) : (
              <Ionicons
                name="repeat"
                size={22}
                color={repostStatus?.reposted ? "#00E600" : engIcon}
              />
            )}
            <Text
              style={[
                styles.btnLabel,
                { color: engText },
                repostStatus?.reposted && { color: "#00E600" },
              ]}
              allowFontScaling={false}
            >
              {repostStatus?.reposted ? "Reposted" : "Repost"}
            </Text>
          </Btn>
        )}

        {/* Share — always available */}
        <TouchableOpacity
          style={styles.btn}
          onPress={handleShare}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Share"
        >
          {shareLoading ? (
            <ActivityIndicator size="small" color={engIcon} />
          ) : (
            <Ionicons name="share-social-outline" size={22} color={engIcon} />
          )}
          <Text style={[styles.btnLabel, { color: engText }]} allowFontScaling={false}>Share</Text>
        </TouchableOpacity>

      </View>

      {/* Guest Auth Prompt Modal */}
      <GuestAuthModal
        visible={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        actionName={guestActionName}
      />

      {/* Comments sheet — only mounts when unlocked */}
      {!locked && (
        <ArticleCommentsSheet
          articleId={articleId}
          visible={commentsOpen}
          onClose={() => setCommentsOpen(false)}
        />
      )}

      {/* Consultation payment sheet */}
      {consultationData && (
        <ConsultationPaymentSheet
          visible={showPayment}
          circleId={consultationData.circleId}
          expertName={consultationData.expertName}
          specialization={consultationData.specialization}
          fee={consultationData.fee}
          currency={consultationData.currency}
          onClose={() => setShowPayment(false)}
          onSuccess={(circleId) => {
            setShowPayment(false);
            router.push({
              pathname: "/(tabs)/circle-chat",
              params: { circleId },
            } as any);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 4 },

  lockTooltip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "center",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    marginBottom: 2,
  },
  lockTooltipText: {
    fontSize: 10,
    fontWeight: "700",
  },

  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingVertical: spacing.space4,
    paddingHorizontal: spacing.space2,
    borderTopWidth: 1,
    marginBottom: 0,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  containerLocked: {
    opacity: 0.35,
    pointerEvents: "none" as any,
  },

  btn: {
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.space2,
    minWidth: 48,
  },
  btnLabel: {
    ...typeScale.caption,
    fontWeight: "500",
  },
});
