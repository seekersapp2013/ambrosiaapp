/**
 * ReelCardFeed
 * Feed card for a reel/pulse item — rendered with the signature FOR YOU card
 * layout (brand-design-guide Phase 6): poster image + Pulse badge, red
 * gradient title/author block, royal-blue action strip with a Follow pill.
 *
 * Tapping the card navigates to the full Pulse viewer (where audio plays).
 * Engagement state (like/bookmark) is read-only here — interaction happens
 * in the viewer, matching the previous behaviour.
 */

import React, { useState } from "react";
import { View, StyleSheet, Alert } from "react-native";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { CommunityBadge } from "@/components/CommunityBadge";
import { FeedSignatureCard } from "./FeedSignatureCard";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export interface ReelCardItem {
  _id: string;
  caption?: string;
  poster?: string;
  posterUrl?: string;
  videoUrl?: string;
  tags?: string[];
  isGated?: boolean;
  priceAmount?: number;
  priceToken?: string;
  durationS?: number;
  createdAt: number;
  /** The Convex user ID of the reel author — used for the follow button */
  authorId?: string;
  /** If this reel is part of a course, contains the course title and 1-based position */
  courseInfo?: { courseTitle: string; order: number };
  /** If this reel belongs to a circle, contains community attribution info */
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

interface ReelCardFeedProps {
  reel: ReelCardItem;
  onPress: () => void;
  isOwnContent?: boolean;
  /** Called when the trash button is tapped — parent opens the confirmation dialog */
  onDeleteRequest?: () => void;
  /** True when the current user has the delete_content moderation permission */
  canDeleteContent?: boolean;
}

export function ReelCardFeed({
  reel,
  onPress,
  isOwnContent,
  onDeleteRequest,
  canDeleteContent,
}: ReelCardFeedProps) {
  const C = useColors();

  const authorName = isOwnContent
    ? "You"
    : (reel.author?.name ?? reel.author?.username ?? "Unknown");

  const title = reel.caption?.trim()
    ? reel.caption.length > 60
      ? `${reel.caption.slice(0, 60)}…`
      : reel.caption
    : "Pulse";

  const isUrl = (val?: string | null) =>
    typeof val === "string" && (
      val.startsWith("http://") ||
      val.startsWith("https://") ||
      val.startsWith("data:") ||
      val.startsWith("blob:") ||
      val.startsWith("file:") ||
      val.startsWith("//")
    );

  const anyReel = reel as any;
  const candidateUrl =
    (isUrl(anyReel.posterUrl) && anyReel.posterUrl) ||
    (isUrl(anyReel.poster) && anyReel.poster) ||
    (isUrl(anyReel.coverImageUrl) && anyReel.coverImageUrl) ||
    (isUrl(anyReel.coverImage) && anyReel.coverImage) ||
    (isUrl(anyReel.imageUrl) && anyReel.imageUrl) ||
    (isUrl(anyReel.image) && anyReel.image) ||
    (isUrl(anyReel.thumbnail) && anyReel.thumbnail) ||
    null;

  const rawStorageId = !candidateUrl && (
    anyReel.poster ||
    anyReel.coverImage ||
    anyReel.image ||
    undefined
  );

  const fallbackStorageUrl = useQuery(
    api.files.getFileUrl,
    rawStorageId && typeof rawStorageId === "string" && !rawStorageId.startsWith("http")
      ? { storageId: rawStorageId }
      : "skip"
  );

  const imageUri = candidateUrl || (isUrl(fallbackStorageUrl) ? fallbackStorageUrl : undefined);

  // ── Engagement state (read-only) ──
  const engagementData = useQuery(api.engagement.getContentEngagement, {
    contentType: "reel",
    contentId: reel._id,
  });

  const isLiked = engagementData?.liked ?? false;
  const isBookmarked = engagementData?.bookmarked ?? false;
  const likeCount = engagementData?.likeCount ?? reel.likeCount ?? 0;
  const commentCount = engagementData?.commentCount ?? reel.commentCount ?? 0;
  const bookmarkCount = engagementData?.bookmarkCount ?? reel.bookmarkCount ?? 0;
  const shareCount = engagementData?.shareCount ?? reel.shareCount ?? 0;

  const router = useRouter();

  // ── Follow state ──
  const showFollow = !isOwnContent && !!reel.authorId && !reel.circleInfo;
  const isFollowing = useQuery(
    api.follows.isFollowing,
    reel.authorId ? { userId: reel.authorId as Id<"users"> } : "skip"
  );
  const followUser = useMutation(api.follows.followUser);
  const [followPending, setFollowPending] = useState(false);

  const handleFollow = async () => {
    if (followPending || !reel.authorId) return;
    setFollowPending(true);
    try {
      await followUser({ followingId: reel.authorId as Id<"users"> });
    } finally {
      setFollowPending(false);
    }
  };

  // ── Circle Join & Navigation state ──
  const circleId = reel.circleInfo?.circleId as Id<"circles"> | undefined;
  const isCircleMember = useQuery(
    api.circles.isCircleMember,
    circleId ? { circleId } : "skip"
  ) ?? false;

  const joinCircle = useMutation(api.circles.joinCircle);
  const [joinCirclePending, setJoinCirclePending] = useState(false);

  const handleJoinCircle = async () => {
    if (joinCirclePending || !circleId) return;
    setJoinCirclePending(true);
    try {
      await joinCircle({ circleId });
      // Requirement 4: Auto-follow this specific content creator when joining their circle
      if (reel.authorId && !isFollowing) {
        try {
          await followUser({ followingId: reel.authorId as Id<"users"> });
        } catch {}
      }
      Alert.alert(
        "Joined Circle!",
        `You have joined ${reel.circleInfo?.circleName} and are now following ${authorName}!`
      );
    } catch (err: any) {
      Alert.alert("Could not join circle", err?.message ?? "Something went wrong.");
    } finally {
      setJoinCirclePending(false);
    }
  };

  const handleAuthorPress = () => {
    const username = reel.author?.username?.replace(/^@/, "").trim();
    if (username) {
      router.push(`/${username}` as any);
      return;
    }
    if (!reel.authorId) return;
    router.push({
      pathname: "/(tabs)/profile",
      params: { userId: reel.authorId },
    } as any);
  };

  const handleCirclePress = () => {
    if (!circleId) return;
    router.push({
      pathname: "/(tabs)/circle-detail",
      params: { circleId },
    } as any);
  };

  const showDelete = (isOwnContent || canDeleteContent) && !!onDeleteRequest;

  return (
    <FeedSignatureCard
      kind="pulse"
      title={title}
      authorName={authorName}
      authorAvatarUri={reel.author?.avatar}
      authorId={reel.authorId}
      onAuthorPress={handleAuthorPress}
      circleInfo={reel.circleInfo}
      onCirclePress={handleCirclePress}
      isCircleMember={Boolean(isCircleMember)}
      onJoinCirclePress={handleJoinCircle}
      joinCirclePending={joinCirclePending}
      imageUri={imageUri}
      placeholderIcon="videocam-outline"
      isGated={reel.isGated}
      isOwnContent={isOwnContent}
      isReposted={Boolean((reel as any).repostedBy)}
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
      onPress={onPress}
      showDelete={showDelete}
      onDeleteRequest={onDeleteRequest}
      footerSlot={
        reel.circleInfo ? (
          <View style={styles.footer}>
            <CommunityBadge circleInfo={reel.circleInfo} variant="inline" />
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
