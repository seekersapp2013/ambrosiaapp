/**
 * ArticleCard
 * Feed card for an article item — rendered with the signature FOR YOU card
 * layout (brand-design-guide Phase 6): cover image + Article badge, red
 * gradient title/author block, royal-blue action strip with a Follow pill.
 *
 * Keeps the existing Convex engagement/follow queries so like/bookmark state
 * and the Follow action behave exactly as before; only the presentation
 * moved into FeedSignatureCard.
 */

import React from "react";
import { View, StyleSheet, Alert } from "react-native";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { CommunityBadge } from "@/components/CommunityBadge";
import { FeedSignatureCard } from "./FeedSignatureCard";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export interface ArticleCardItem {
  _id: string;
  title: string;
  subtitle?: string;
  coverImage?: string;
  /** Resolved public URL for the cover image (preferred over coverImage storage ID) */
  coverImageUrl?: string;
  contentHtml?: string;
  readTimeMin?: number;
  tags?: string[];
  isGated?: boolean;
  priceAmount?: number;
  priceToken?: string;
  createdAt: number;
  /** The Convex user ID of the article author — used for the follow button */
  authorId?: string;
  /** If this article is part of a course, contains the course title and 1-based position */
  courseInfo?: { courseTitle: string; order: number };
  /** If this article belongs to a circle, contains community attribution info */
  circleInfo?: { circleId: string; circleName: string; parentCircleId?: string; parentCircleName?: string; coverImage?: string } | null;
  author?: {
    name?: string;
    username?: string;
    avatar?: string;
  };
  likeCount?: number;
  commentCount?: number;
  bookmarkCount?: number;
  shareCount?: number;
}

interface ArticleCardProps {
  article: ArticleCardItem;
  onPress: () => void;
  /** Called instead of onPress when the article is gated and the user has no access */
  onGatedPress?: () => void;
  /** True when the current user is the author — bypasses gating, shows "You" */
  isOwnContent?: boolean;
  /** Called when the trash button is tapped — parent opens the confirmation dialog */
  onDeleteRequest?: () => void;
  /** True when the current user has the delete_content moderation permission */
  canDeleteContent?: boolean;
}

export function ArticleCard({
  article,
  onPress,
  onGatedPress,
  isOwnContent,
  onDeleteRequest,
  canDeleteContent,
}: ArticleCardProps) {
  const C = useColors();

  const authorName = isOwnContent
    ? "You"
    : (article.author?.name ?? article.author?.username ?? "Unknown");

  const isUrl = (val?: string | null) =>
    typeof val === "string" && (
      val.startsWith("http://") ||
      val.startsWith("https://") ||
      val.startsWith("data:") ||
      val.startsWith("blob:") ||
      val.startsWith("file:") ||
      val.startsWith("//")
    );

  const anyArt = article as any;
  const candidateUrl =
    (isUrl(anyArt.coverImageUrl) && anyArt.coverImageUrl) ||
    (isUrl(anyArt.coverImage) && anyArt.coverImage) ||
    (isUrl(anyArt.imageUrl) && anyArt.imageUrl) ||
    (isUrl(anyArt.image) && anyArt.image) ||
    (isUrl(anyArt.posterUrl) && anyArt.posterUrl) ||
    (isUrl(anyArt.poster) && anyArt.poster) ||
    (isUrl(anyArt.thumbnail) && anyArt.thumbnail) ||
    null;

  const rawStorageId = !candidateUrl && (
    anyArt.coverImage ||
    anyArt.image ||
    anyArt.poster ||
    undefined
  );

  const fallbackStorageUrl = useQuery(
    api.files.getFileUrl,
    rawStorageId && typeof rawStorageId === "string" && !rawStorageId.startsWith("http")
      ? { storageId: rawStorageId }
      : "skip"
  );

  const imageUri = candidateUrl || (isUrl(fallbackStorageUrl) ? fallbackStorageUrl : undefined);

  // ── Engagement state (read-only — interaction happens in the viewer) ──
  const engagementData = useQuery(api.engagement.getContentEngagement, {
    contentType: "article",
    contentId: article._id,
  });

  const isLiked = engagementData?.liked ?? false;
  const isBookmarked = engagementData?.bookmarked ?? false;
  const likeCount = engagementData?.likeCount ?? article.likeCount ?? 0;
  const commentCount = engagementData?.commentCount ?? article.commentCount ?? 0;
  const bookmarkCount = engagementData?.bookmarkCount ?? article.bookmarkCount ?? 0;
  const shareCount = engagementData?.shareCount ?? article.shareCount ?? 0;

  const router = useRouter();

  // ── Follow state ──
  // Show Follow pill ONLY when not following (isFollowing === false).
  // When already following, we hide the pill entirely (no "FOLLOWING" text).
  const showFollow = !isOwnContent && !!article.authorId && !article.circleInfo;
  const isFollowing = useQuery(
    api.follows.isFollowing,
    article.authorId ? { userId: article.authorId as Id<"users"> } : "skip"
  );

  const followUser = useMutation(api.follows.followUser);
  const [followPending, setFollowPending] = React.useState(false);

  const handleFollow = async () => {
    if (followPending || !article.authorId) return;
    setFollowPending(true);
    try {
      await followUser({ followingId: article.authorId as Id<"users"> });
    } finally {
      setFollowPending(false);
    }
  };

  // ── Circle Join & Navigation state ──
  const circleId = article.circleInfo?.circleId as Id<"circles"> | undefined;
  const isCircleMember = useQuery(
    api.circles.isCircleMember,
    circleId ? { circleId } : "skip"
  ) ?? false;

  const joinCircle = useMutation(api.circles.joinCircle);
  const [joinCirclePending, setJoinCirclePending] = React.useState(false);

  const handleJoinCircle = async () => {
    if (joinCirclePending || !circleId) return;
    setJoinCirclePending(true);
    try {
      await joinCircle({ circleId });
      // Requirement 4: Auto-follow this specific content creator when joining their circle
      if (article.authorId && !isFollowing) {
        try {
          await followUser({ followingId: article.authorId as Id<"users"> });
        } catch {}
      }
      Alert.alert(
        "Joined Circle!",
        `You have joined ${article.circleInfo?.circleName} and are now following ${authorName}!`
      );
    } catch (err: any) {
      Alert.alert("Could not join circle", err?.message ?? "Something went wrong.");
    } finally {
      setJoinCirclePending(false);
    }
  };

  const handleAuthorPress = () => {
    const username = article.author?.username?.replace(/^@/, "").trim();
    if (username) {
      router.push(`/${username}` as any);
      return;
    }
    if (!article.authorId) return;
    router.push({
      pathname: "/(tabs)/profile",
      params: { userId: article.authorId },
    } as any);
  };

  const handleCirclePress = () => {
    if (!circleId) return;
    router.push({
      pathname: "/(tabs)/circle-detail",
      params: { circleId },
    } as any);
  };

  // Own content always navigates directly — never open the paywall
  const handlePress =
    !isOwnContent && article.isGated && onGatedPress ? onGatedPress : onPress;

  const showDelete = (isOwnContent || canDeleteContent) && !!onDeleteRequest;

  return (
    <FeedSignatureCard
      kind="article"
      title={article.title}
      authorName={authorName}
      authorAvatarUri={article.author?.avatar}
      authorId={article.authorId}
      onAuthorPress={handleAuthorPress}
      circleInfo={article.circleInfo}
      onCirclePress={handleCirclePress}
      isCircleMember={Boolean(isCircleMember)}
      onJoinCirclePress={handleJoinCircle}
      joinCirclePending={joinCirclePending}
      imageUri={imageUri}
      placeholderIcon="newspaper-outline"
      isGated={article.isGated}
      isOwnContent={isOwnContent}
      isReposted={Boolean((article as any).repostedBy)}
      engagement={{
        liked: isLiked,
        bookmarked: isBookmarked,
        likeCount,
        commentCount,
        bookmarkCount,
        shareCount,
      }}
      isFollowing={showFollow ? isFollowing : undefined}
      followPending={followPending}
      onFollowPress={showFollow ? handleFollow : undefined}
      onPress={handlePress}
      showDelete={showDelete}
      onDeleteRequest={onDeleteRequest}
      footerSlot={
        article.circleInfo ? (
          <View style={styles.footer}>
            <CommunityBadge circleInfo={article.circleInfo} variant="inline" />
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "transparent",
  },
});
