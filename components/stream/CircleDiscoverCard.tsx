/**
 * CircleDiscoverCard
 *
 * Pixel-perfect signature card for the Circles feed matching the Ambrosia Figma Design:
 * - Outer card:
 *   * border: 2px solid #559EFD
 *   * border-radius: 16px
 *   * height: 134px (Figma content 100px + padding 16px top + 16px bottom)
 *   * background: #051336
 *   * marginHorizontal: 16, marginBottom: 14
 * - Left column (image):
 *   * Cover photo (~44% width) with smooth organic gradient fade into navy (#051336)
 *   * Dynamic fallback to assets/images/circle1.png when coverImage is not uploaded
 * - Right column (text content):
 *   * Heading: Roboto SemiBold (weight 600), 16px, line-height 100% (18px in RN), color #FFFFFF
 *   * Description: Roboto Light (weight 300), 10px, line-height 100% (13px in RN), color rgba(255,255,255,0.9)
 *   * Facilitator/doctor subtitle: Roboto Light (weight 300), 8.5px, color #8A9BB8
 *   * Member count: Roboto Light (weight 300), 7px, line-height 17px, letter-spacing 2% (0.14), color #FFFFFF
 *   * Member icon: Triple-people silhouette icon
 *   * Explore Circle button:
 *     - width / minWidth: 65, height: 19, border-radius: 10px
 *     - padding: top 3px, bottom 3px, left 9px, right 9px
 *     - background: linear-gradient(180deg, #559EFD 52%, #335E97 132%)
 *     - text: Roboto SemiBold, 8.5px, color #051336
 */

import React, { useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { fontFamily } from "@/tokens/typography";

function formatMemberCount(count: number): string {
  if (count >= 10000) {
    const formatted = (count / 1000).toFixed(1);
    return `${formatted.endsWith(".0") ? formatted.slice(0, -2) : formatted}k members`;
  }
  return `${count} members`;
}

export interface CircleDiscoverCardProps {
  circle: {
    _id: string;
    name: string;
    description: string;
    category?: string;
    subtitle?: string;
    coverImage?: string;
    currentMembers: number;
    maxMembers?: number;
    accessType?: string;
    isMember?: boolean;
    creator?: {
      name?: string;
      username?: string;
      jobTitle?: string | null;
      specialization?: string | null;
    };
  };
  onPress: () => void;
  onExplore?: () => void;
}

export function CircleDiscoverCard({ circle, onPress, onExplore }: CircleDiscoverCardProps) {
  const handleAction = onExplore ?? onPress;

  // Dynamic cover image: if user has not uploaded an image, fallback to circle2.png
  const imageSource = useMemo(() => {
    if (circle.coverImage && typeof circle.coverImage === "string" && circle.coverImage.trim().length > 0) {
      return { uri: circle.coverImage };
    }
    return require("@/assets/images/circle2.png");
  }, [circle.coverImage]);

  // Facilitator / doctor text
  const subtitleText = circle.subtitle?.trim() ||
    (circle.creator?.jobTitle
      ? `${circle.creator.name ? circle.creator.name + " - " : ""}${circle.creator.jobTitle}`
      : undefined);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.88}
      accessibilityRole="button"
      accessibilityLabel={`Circle: ${circle.name}`}
    >
      {/* ── Left photo section with organic fade into navy ── */}
      <View style={styles.imageContainer}>
        <Image
          source={imageSource}
          style={styles.coverImage}
          resizeMode="cover"
        />
        {/* Horizontal gradient overlay that dissolves image into navy */}
        <LinearGradient
          colors={["transparent", "rgba(5, 19, 54, 0.25)", "rgba(5, 19, 54, 0.75)", "#051336"]}
          start={{ x: 0.35, y: 0.5 }}
          end={{ x: 1.0, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </View>

      {/* ── Right content section ── */}
      <View style={styles.contentContainer}>
        <View style={styles.topInfo}>
          <Text style={styles.title} numberOfLines={1}>
            {circle.name}
          </Text>

          <Text style={styles.description} numberOfLines={3}>
            {circle.description}
          </Text>

          {subtitleText ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitleText}
            </Text>
          ) : null}
        </View>

        {/* ── Bottom row: Members + Explore button ── */}
        <View style={styles.bottomRow}>
          <View style={styles.membersCluster}>
            <Ionicons name="people" size={15} color="#FFFFFF" />
            <Text style={styles.membersCount}>
              {formatMemberCount(circle.currentMembers ?? 0)}
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleAction}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={circle.isMember ? "Explore Circles (Joined)" : "Explore Circles"}
          >
            <LinearGradient
              colors={["#559EFD", "#335E97"]}
              locations={[0.52, 1.32]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.exploreBtn}
            >
              <Text style={styles.exploreBtnText} numberOfLines={1}>
                {circle.isMember ? "Joined" : "Explore Circles"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#559EFD",
    backgroundColor: "#051336",
    overflow: "hidden",
    flexDirection: "row",
    height: 134,
  },
  imageContainer: {
    width: "44%",
    height: "100%",
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#001233",
  },
  coverImage: {
    width: "100%",
    height: "100%",
  },
  contentContainer: {
    flex: 1,
    paddingTop: 12,
    paddingBottom: 10,
    paddingLeft: 6,
    paddingRight: 12,
    justifyContent: "space-between",
  },
  topInfo: {
    flex: 1,
  },
  title: {
    fontFamily: fontFamily.semiBold,
    fontWeight: "600",
    fontSize: 16,
    color: "#FFFFFF",
    lineHeight: 18,
    marginBottom: 3,
    letterSpacing: 0,
  },
  description: {
    fontFamily: fontFamily.regular,
    fontWeight: "300",
    fontSize: 10,
    color: "rgba(255, 255, 255, 0.9)",
    lineHeight: 13,
    letterSpacing: 0,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontWeight: "300",
    fontSize: 8.5,
    color: "#8A9BB8",
    lineHeight: 11,
    marginTop: 3,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  membersCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  membersCount: {
    fontFamily: fontFamily.regular,
    fontWeight: "300",
    fontSize: 7,
    color: "#FFFFFF",
    lineHeight: 17,
    letterSpacing: 0.14,
  },
  exploreBtn: {
    minWidth: 65,
    height: 19,
    borderRadius: 10,
    paddingTop: 3,
    paddingBottom: 3,
    paddingLeft: 9,
    paddingRight: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  exploreBtnText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: "600",
    fontSize: 8.5,
    color: "#051336",
    lineHeight: 11,
    letterSpacing: 0,
  },
});
