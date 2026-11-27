/**
 * FeedSignatureCard — Pixel-perfect scalable Figma implementation.
 *
 * Figma spec reference (342px base width):
 *   Card:        w: 342, h: 146, borderRadius: 19, borderWidth: 1
 *   Top Section: Image fills card, visible image above bar = 99px (146 - 47)
 *   Bottom Bar:  w: 342, h: 47,  borderRadius: 8, sits at bottom: 0
 *                Blue gradient: 166.97deg, #559EFD -> #0E2D56
 *   Red Block:   w: 154, h: 47,  borderRadius: 8, overlaps left side of blue bar
 *                Red gradient: 90deg, #D00C0C -> #6A0606
 *   Badge:       w: 34.13, h: 14.63, top: 11, left: 13, borderRadius: 5.57
 *                Vertical gradient (0deg): #113174 (bottom) -> #30D521 (88.1% top)
 *                Typography: font 7.66px, line-height 9px, color #FFFFFF
 *   Icons:       Heart, Chatbubble, Floppy-disk Save, Share, Follow pill
 *
 * All dimensions scale proportionally via `scale = cardW / 342`.
 */

import React from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";

export type FeedBadgeKind = "pulse" | "article";

export interface FeedEngagementState {
  liked?: boolean;
  bookmarked?: boolean;
  likeCount?: number | null;
  commentCount?: number | null;
  bookmarkCount?: number | null;
  shareCount?: number | null;
}

export function formatEngagementCount(count?: number | null): string {
  if (count == null || count <= 0) return "0";
  if (count >= 1_000_000) {
    return (count / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  }
  if (count >= 1_000) {
    return (count / 1_000).toFixed(1).replace(/\.0$/, "") + "k";
  }
  return String(count);
}

interface FeedSignatureCardProps {
  kind: FeedBadgeKind;
  title: string;
  authorName: string;
  authorAvatarUri?: string | null;
  authorId?: string;
  onAuthorPress?: () => void;
  circleInfo?: { circleId: string; circleName: string; coverImage?: string } | null;
  onCirclePress?: () => void;
  isCircleMember?: boolean;
  onJoinCirclePress?: () => void;
  joinCirclePending?: boolean;
  imageUri?: string | null;
  placeholderIcon?: keyof typeof Ionicons.glyphMap;
  isGated?: boolean;
  isOwnContent?: boolean;
  isReposted?: boolean;
  engagement?: FeedEngagementState;
  /** When undefined — follow pill is hidden entirely.
   *  When false    — show FOLLOW pill.
   *  When true     — hide pill (already following; no "FOLLOWING" label). */
  isFollowing?: boolean;
  followPending?: boolean;
  onFollowPress?: () => void;
  onPress: () => void;
  showDelete?: boolean;
  onDeleteRequest?: () => void;
  footerSlot?: React.ReactNode;
}

// ── Figma Reference Base (342px width) ─────────────────────────────────────────
const REF_W = 342;
const CARD_BORDER = "#2E72E7"; // Radiant electric blue border matching Figma

// Gradient definitions matching exact Figma tokens:
// Badge: 0deg vertical bottom-to-top from navy #113174 to vibrant green #30D521
const BADGE_GRAD = ["#113174", "#30D521"] as const;
// Blue bottom bar: vibrant azure blue on top to deep navy at bottom
const BLUE_GRAD = ["#4A9AFE", "#0E2D56"] as const;
// Red title block: #D00C0C to #6A0606
const RED_GRAD = ["#D00C0C", "#6A0606"] as const;
// Follow pill: vivid crimson red
const FOLLOW_GRAD = ["#C40C0C", "#9A0404"] as const;
// Join circle pill: electric green brand gradient
const JOIN_GRAD = ["#00E600", "#07501C"] as const;

export function FeedSignatureCard({
  kind,
  title,
  authorName,
  authorAvatarUri,
  authorId,
  onAuthorPress,
  circleInfo,
  onCirclePress,
  isCircleMember = false,
  onJoinCirclePress,
  joinCirclePending = false,
  imageUri,
  placeholderIcon = "image-outline",
  isGated = false,
  isOwnContent = false,
  isReposted = false,
  engagement = {},
  isFollowing,
  followPending = false,
  onFollowPress,
  onPress,
  showDelete = false,
  onDeleteRequest,
  footerSlot,
}: FeedSignatureCardProps) {
  const C = useColors();
  const { width: screenW } = useWindowDimensions();

  // Bounded responsive card width (14px horizontal margin each side, max 500 for tablets)
  const cardW = Math.min(screenW - 28, 500);
  const scale = cardW / REF_W;

  // Proportional dimensions derived from Figma spec
  // Card height scaled to 136 so top cover image is proportional
  const cardH = Math.round(136 * scale);
  const cardRadius = Math.round(18 * scale);
  const barH = Math.round(46 * scale);
  const barRadius = Math.round(8 * scale);
  const redW = Math.round(136 * scale);

  // Badge dimensions (scaled from 34.13 x 14.63 at top: 11, left: 13)
  const badgeTop = Math.round(11 * scale);
  const badgeLeft = Math.round(13 * scale);
  const badgeH = Math.round(14.63 * scale);
  const badgeRadius = Math.round(5.57 * scale);
  const badgeFontSize = Math.max(7, Math.round(7.66 * scale * 10) / 10);
  const badgeLineHeight = Math.max(8, Math.round(9 * scale));

  const badgeLabel = kind === "pulse" ? "Pulse" : "Article";

  // Show follow pill only when NOT following
  const showFollow = !isOwnContent && isFollowing === false && !!onFollowPress;

  // Validate image URI — must be an actual URL
  const hasValidUri =
    typeof imageUri === "string" &&
    (imageUri.startsWith("http://") ||
      imageUri.startsWith("https://") ||
      imageUri.startsWith("data:") ||
      imageUri.startsWith("blob:") ||
      imageUri.startsWith("file:"));

  const [imageError, setImageError] = React.useState(false);
  React.useEffect(() => {
    setImageError(false);
  }, [imageUri]);

  return (
    <View style={[styles.card, { width: cardW, height: cardH, borderRadius: cardRadius, marginBottom: Math.round(14 * scale) }]}>
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${badgeLabel}: ${title}`}
        style={styles.touchArea}
      >
        {/* ── Background cover image (explicit dimensions prevent 0x0 collapse on Android) ── */}
        <View style={styles.imageLayer}>
          {hasValidUri && !imageError ? (
            <Image
              source={{ uri: imageUri }}
              style={[styles.image, { width: cardW, height: cardH }]}
              resizeMode="cover"
              onError={() => setImageError(true)}
            />
          ) : (
            <View style={[styles.imagePlaceholder, { backgroundColor: C.bgElevated, width: cardW, height: cardH }]}>
              <Ionicons name={placeholderIcon} size={Math.round(28 * scale)} color="rgba(255,255,255,0.3)" />
            </View>
          )}
        </View>

        {/* ── Category badge (Article / Pulse) — Top-Left ────────────── */}
        <LinearGradient
          colors={BADGE_GRAD}
          start={{ x: 0.5, y: 1 }}
          end={{ x: 0.5, y: 0.12 }}
          locations={[0, 0.88]}
          style={[
            styles.badge,
            {
              top: badgeTop,
              left: badgeLeft,
              height: badgeH,
              minWidth: Math.round(34.13 * scale),
              borderRadius: badgeRadius,
              paddingHorizontal: Math.round(5.5 * scale),
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              {
                fontSize: badgeFontSize,
                lineHeight: badgeLineHeight,
              },
            ]}
            allowFontScaling={false}
          >
            {badgeLabel}
          </Text>
        </LinearGradient>

        {/* ── Circle Attribution Badge (Clickable → Circle Detail) ── */}
        {circleInfo && (
          <TouchableOpacity
            style={[
              styles.circleBadge,
              {
                top: badgeTop,
                left: badgeLeft + Math.round(44 * scale),
                height: badgeH,
                borderRadius: badgeRadius,
                paddingHorizontal: Math.round(6 * scale),
                backgroundColor: "rgba(11, 34, 83, 0.88)",
                borderColor: "rgba(85, 158, 253, 0.50)",
                borderWidth: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 3,
                zIndex: 10,
              },
            ]}
            onPress={(e) => {
              e.stopPropagation?.();
              onCirclePress?.();
            }}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Circle: ${circleInfo.circleName}`}
          >
            <Ionicons name="people" size={Math.round(10 * scale)} color="#00E600" />
            <Text
              style={[
                styles.circleBadgeText,
                {
                  fontSize: badgeFontSize,
                  lineHeight: badgeLineHeight,
                  color: "#FFFFFF",
                  fontWeight: "600",
                  maxWidth: Math.round(110 * scale),
                },
              ]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {circleInfo.circleName}
            </Text>
          </TouchableOpacity>
        )}

        {/* ── Premium / Gated indicator ──────────────────────────────── */}
        {isGated && !isOwnContent && (
          <View
            style={[
              styles.premiumBadge,
              {
                top: badgeTop,
                right: Math.round(10 * scale),
                borderRadius: Math.round(6 * scale),
                paddingHorizontal: Math.round(6 * scale),
                paddingVertical: Math.round(2.5 * scale),
              },
            ]}
          >
            <Ionicons name="lock-closed" size={Math.round(10 * scale)} color="#FFFFFF" />
            <Text style={[styles.premiumText, { fontSize: Math.round(8.5 * scale) }]} allowFontScaling={false}>
              Premium
            </Text>
          </View>
        )}

        {/* ── Delete Button (Admin / Author) ────────────────────────── */}
        {showDelete && (
          <TouchableOpacity
            onPress={onDeleteRequest}
            style={[
              styles.deleteBtn,
              {
                top: badgeTop,
                right: isGated && !isOwnContent ? Math.round(75 * scale) : Math.round(10 * scale),
                width: Math.round(24 * scale),
                height: Math.round(24 * scale),
                borderRadius: Math.round(12 * scale),
              },
            ]}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${badgeLabel.toLowerCase()}`}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="trash-outline" size={Math.round(12 * scale)} color="#fff" />
          </TouchableOpacity>
        )}

        {/* ── Bottom Section (Blue Bar with Red Title Block) ─────────── */}
        <View style={[styles.bottomBar, { height: barH }]}>
          {/* Layer 1: Blue Bar (Full width background) */}
          <LinearGradient
            colors={BLUE_GRAD}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[styles.blueBlock, { height: barH, borderRadius: barRadius }]}
          >
            {/* Action icons + Follow pill spanning the blue area */}
            <View
              style={[
                styles.actionIcons,
                {
                  left: redW,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  flexDirection: "row",
                  alignItems: "center",
                  paddingLeft: Math.round(6 * scale),
                  paddingRight: Math.round(8 * scale),
                },
              ]}
              pointerEvents="box-none"
            >
              <View
                style={[
                  styles.iconCluster,
                  {
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-evenly",
                  },
                ]}
              >
                {/* 1. Like */}
                <View style={styles.engagementBtn}>
                  <Ionicons
                    name={engagement.liked ? "heart" : "heart-outline"}
                    size={Math.round(18 * scale)}
                    color={engagement.liked ? "#FF3B5C" : "#FFFFFF"}
                  />
                  <Text
                    style={[
                      styles.engagementCountText,
                      {
                        fontSize: Math.max(7.5, Math.round(8.5 * scale * 10) / 10),
                        marginTop: Math.round(1 * scale),
                      },
                    ]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {formatEngagementCount(engagement.likeCount)}
                  </Text>
                </View>

                {/* 2. Comment */}
                <View style={styles.engagementBtn}>
                  <Ionicons
                    name="chatbubble-outline"
                    size={Math.round(17 * scale)}
                    color="#FFFFFF"
                  />
                  <Text
                    style={[
                      styles.engagementCountText,
                      {
                        fontSize: Math.max(7.5, Math.round(8.5 * scale * 10) / 10),
                        marginTop: Math.round(1 * scale),
                      },
                    ]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {formatEngagementCount(engagement.commentCount)}
                  </Text>
                </View>

                {/* 3. Bookmark / Save */}
                <View style={styles.engagementBtn}>
                  <Ionicons
                    name={engagement.bookmarked ? "save" : "save-outline"}
                    size={Math.round(17 * scale)}
                    color={engagement.bookmarked ? "#559EFD" : "#FFFFFF"}
                  />
                  <Text
                    style={[
                      styles.engagementCountText,
                      {
                        fontSize: Math.max(7.5, Math.round(8.5 * scale * 10) / 10),
                        marginTop: Math.round(1 * scale),
                      },
                    ]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {formatEngagementCount(engagement.bookmarkCount)}
                  </Text>
                </View>

                {/* 4. Share */}
                <View style={styles.engagementBtn}>
                  <Ionicons
                    name="share-social-outline"
                    size={Math.round(17 * scale)}
                    color="#FFFFFF"
                  />
                  <Text
                    style={[
                      styles.engagementCountText,
                      {
                        fontSize: Math.max(7.5, Math.round(8.5 * scale * 10) / 10),
                        marginTop: Math.round(1 * scale),
                      },
                    ]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {formatEngagementCount(engagement.shareCount)}
                  </Text>
                </View>

                {/* 5. Repost indicator (shown in green when reposted) */}
                {isReposted && (
                  <View
                    style={styles.engagementBtn}
                    accessibilityLabel="Reposted"
                  >
                    <Ionicons
                      name="repeat"
                      size={Math.round(17 * scale)}
                      color="#00E600"
                    />
                    <Text
                      style={[
                        styles.engagementCountText,
                        {
                          fontSize: Math.max(7.5, Math.round(8.5 * scale * 10) / 10),
                          marginTop: Math.round(1 * scale),
                          color: "#00E600",
                          fontWeight: "700",
                        },
                      ]}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      Reposted
                    </Text>
                  </View>
                )}
              </View>

              {/* Circle Join pill or Creator Follow pill */}
              {circleInfo && !isOwnContent && !isCircleMember && onJoinCirclePress ? (
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation?.();
                    onJoinCirclePress();
                  }}
                  activeOpacity={0.8}
                  disabled={joinCirclePending}
                  accessibilityRole="button"
                  accessibilityLabel="Join Circle and Follow Creator"
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  style={{ marginLeft: Math.round(6 * scale) }}
                >
                  <LinearGradient
                    colors={JOIN_GRAD}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                    style={[
                      styles.followPill,
                      {
                        height: Math.round(22 * scale),
                        paddingHorizontal: Math.round(9 * scale),
                        borderRadius: Math.round(11 * scale),
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 2,
                      },
                    ]}
                  >
                    {joinCirclePending ? (
                      <ActivityIndicator size={9} color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="add" size={Math.round(11 * scale)} color="#FFFFFF" />
                        <Text
                          style={[
                            styles.followText,
                            { fontSize: Math.round(9.5 * scale), fontWeight: "700" },
                          ]}
                          allowFontScaling={false}
                        >
                          Join
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              ) : showFollow ? (
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation?.();
                    onFollowPress?.();
                  }}
                  activeOpacity={0.8}
                  disabled={followPending}
                  accessibilityRole="button"
                  accessibilityLabel="Follow creator"
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  style={{ marginLeft: Math.round(6 * scale) }}
                >
                  <LinearGradient
                    colors={FOLLOW_GRAD}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                    style={[
                      styles.followPill,
                      {
                        height: Math.round(22 * scale),
                        paddingHorizontal: Math.round(9 * scale),
                        borderRadius: Math.round(11 * scale),
                      },
                    ]}
                  >
                    {followPending ? (
                      <ActivityIndicator size={9} color="#FFFFFF" />
                    ) : (
                      <Text
                        style={[
                          styles.followText,
                          { fontSize: Math.round(9.5 * scale) },
                        ]}
                        allowFontScaling={false}
                      >
                        Follow
                      </Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}
            </View>
          </LinearGradient>

          {/* Layer 2: Red Block (Refined curved edge on right, not bulbous) */}
          <LinearGradient
            colors={RED_GRAD}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[
              styles.redBlock,
              {
                width: redW,
                height: barH,
                borderTopRightRadius: Math.round(10 * scale),
                borderBottomRightRadius: Math.round(10 * scale),
                borderTopLeftRadius: barRadius,
                borderBottomLeftRadius: barRadius,
                paddingLeft: Math.round(11 * scale),
                paddingRight: Math.round(8 * scale),
              },
            ]}
            pointerEvents="box-none"
          >
            <Text
              style={[
                styles.title,
                {
                  fontSize: Math.round(13 * scale),
                  lineHeight: Math.round(16 * scale),
                },
              ]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {title}
            </Text>

            {/* Clickable Author Profile Row */}
            <TouchableOpacity
              style={[styles.authorRow, { marginTop: Math.round(2 * scale), gap: Math.round(5 * scale) }]}
              onPress={(e) => {
                e.stopPropagation?.();
                onAuthorPress?.();
              }}
              disabled={!onAuthorPress}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`View profile of ${authorName}`}
            >
              <View
                style={[
                  styles.authorAvatar,
                  {
                    width: Math.round(16 * scale),
                    height: Math.round(16 * scale),
                    borderRadius: Math.round(8 * scale),
                    backgroundColor: "#FFFFFF",
                  },
                ]}
              >
                {authorAvatarUri ? (
                  <Image source={{ uri: authorAvatarUri }} style={styles.authorAvatarImg} />
                ) : (
                  <Ionicons name="person" size={Math.round(11 * scale)} color="#C40C0C" />
                )}
              </View>
              <Text
                style={[
                  styles.authorName,
                  { fontSize: Math.round(10.5 * scale) },
                ]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {authorName}
              </Text>
            </TouchableOpacity>
          </LinearGradient>
        </View>

        {/* ── Thin Electric Blue Border Overlay (Guaranteed visible on all platforms) ── */}
        <View
          style={[
            styles.cardBorderOverlay,
            {
              borderRadius: cardRadius,
              borderColor: CARD_BORDER,
              borderWidth: 1.5,
            },
          ]}
          pointerEvents="none"
        />
      </TouchableOpacity>

      {footerSlot}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    alignSelf: "center",
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: "#0A1020",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  touchArea: {
    width: "100%",
    height: "100%",
    position: "relative",
  },
  imageLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  // Badge
  badge: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 3,
  },
  badgeText: {
    fontFamily: Platform.OS === "android" ? "Roboto" : undefined,
    fontWeight: "400",
    color: "#FFFFFF",
    textAlign: "center",
    includeFontPadding: false,
  },

  // Circle Attribution Badge
  circleBadge: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 4,
  },
  circleBadgeText: {
    fontFamily: Platform.OS === "android" ? "Roboto" : undefined,
    includeFontPadding: false,
  },

  // Premium badge
  premiumBadge: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
    zIndex: 3,
  },
  premiumText: {
    fontWeight: "700",
    color: "#FFFFFF",
  },

  // Delete button
  deleteBtn: {
    position: "absolute",
    backgroundColor: "rgba(180,20,20,0.9)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,120,120,0.5)",
    zIndex: 3,
  },

  // Bottom bar container
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 2,
  },

  // Thin Electric Blue Border Overlay
  cardBorderOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },

  // Blue background layer
  blueBlock: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  actionIcons: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
  },

  // Follow pill
  followPill: {
    alignItems: "center",
    justifyContent: "center",
  },
  followText: {
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },

  // Red title block
  redBlock: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    zIndex: 2,
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 3, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 4,
  },
  title: {
    fontWeight: "700",
    color: "#FFFFFF",
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  authorAvatar: {
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  authorAvatarImg: {
    width: "100%",
    height: "100%",
  },
  authorName: {
    fontWeight: "500",
    color: "#FFFFFF",
    flexShrink: 1,
  },
  iconCluster: {
    flexDirection: "row",
    alignItems: "center",
  },
  engagementBtn: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 20,
  },
  engagementCountText: {
    color: "#FFFFFF",
    fontWeight: "600",
    textAlign: "center",
    letterSpacing: -0.2,
  },
});
