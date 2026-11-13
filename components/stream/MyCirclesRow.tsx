/**
 * MyCirclesRow
 *
 * Horizontal card layout for the "My Circles" list view.
 * Pixel-perfect adaptation of design specification:
 * - Dimensions: 340 × 58 (Figma spec), scaling responsively to screen bounds (maxWidth 340, width "92%")
 * - Background: Solid #D9D9D9
 * - Flush 58×58 square image on the left edge
 * - Title (11.5px bold navy #0B2253), 2-line description snippet (8px #2D3748), meta row (10px people icon + follower/member count + author)
 * - Red pill Explore button (22px height, 12px border radius, right-aligned, vertically centered)
 */

import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

type Role = "CREATOR" | "ADMIN" | "MODERATOR" | "MEMBER";

interface MyCirclesRowProps {
  circle: {
    _id: string;
    name: string;
    description?: string;
    subtitle?: string;
    coverImage?: string;
    currentMembers: number;
    membership?: {
      role: Role;
    };
    creator?: {
      name?: string | null;
      username?: string | null;
      avatar?: string | null;
      jobTitle?: string | null;
      specialization?: string | null;
    } | null;
    lastMessage?: {
      content?: string;
      createdAt?: number;
    } | null;
    isReferralCircle?: boolean;
    referralId?: string | null;
    isConsultationCircle?: boolean;
  };
  onPress: () => void;
}

export function MyCirclesRow({ circle, onPress }: MyCirclesRowProps) {
  // Author/doctor attribution
  const creatorJob = circle.creator?.jobTitle || circle.creator?.specialization;
  const creatorName = circle.creator?.name || circle.creator?.username;
  const authorDisplay = creatorJob && creatorName
    ? `${creatorJob} ${creatorName}`
    : creatorName || circle.subtitle || "Ped. Ngozi Alubari. Bsc.Mti";

  // Description / snippet (stripped of HTML tags)
  const snippet = (circle.description || circle.subtitle || circle.lastMessage?.content || "fdjfhdjghdfjhgfjhu uehrjwehjgh jnfedhrwgdjdfhjklghrk nkdfghrth jeyudhjfghjkh gfjghjghdjhdjhbd kgyrifyhwuhejhf yaqwtywhrfekgjek upiwoudfijvn")
    .replace(/<[^>]*>/g, "")
    .trim();

  // Cover image fallback
  const hasCover = Boolean(circle.coverImage && circle.coverImage.startsWith("http"));

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.88}
      accessibilityRole="button"
      accessibilityLabel={`Circle: ${circle.name}`}
    >
      {/* 1. Flush square cover image on the left (58×58) */}
      <View style={styles.imageContainer}>
        {hasCover ? (
          <Image
            source={{ uri: circle.coverImage }}
            style={styles.coverImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.coverPlaceholder}>
            <Ionicons
              name={
                circle.isReferralCircle
                  ? "git-network-outline"
                  : circle.isConsultationCircle
                  ? "chatbubble-ellipses-outline"
                  : "people-circle-outline"
              }
              size={26}
              color="#559EFD"
            />
          </View>
        )}
      </View>

      {/* 2. Middle Content Section */}
      <View style={styles.detailsContainer}>
        {/* Title */}
        <Text style={styles.title} numberOfLines={1}>
          {circle.name}
        </Text>

        {/* 2-line snippet */}
        <Text style={styles.description} numberOfLines={2}>
          {snippet}
        </Text>

        {/* Meta row: member count + doctor / author info */}
        <View style={styles.metaRow}>
          <View style={styles.membersWrap}>
            <Ionicons name="people" size={10} color="#0B2253" />
            <Text style={styles.membersText}>
              {circle.currentMembers ?? 0} {circle.currentMembers === 1 ? "member" : "members"}
            </Text>
          </View>
          <Text style={styles.authorText} numberOfLines={1}>
            {authorDisplay}
          </Text>
        </View>
      </View>

      {/* 3. Right Section: Optional Member Avatars Bubble + Explore Action Pill */}
      <View style={styles.actionContainer}>
        {circle.currentMembers > 1 && (
          <View style={styles.avatarStackWrap}>
            <View style={styles.avatarStackPill}>
              <Image
                source={{ uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80" }}
                style={styles.stackedAvatar}
              />
              <Image
                source={{ uri: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=80&q=80" }}
                style={[styles.stackedAvatar, styles.stackedAvatarOverlap]}
              />
            </View>
          </View>
        )}

        <TouchableOpacity
          style={styles.exploreBtn}
          onPress={onPress}
          activeOpacity={0.8}
        >
          <Text style={styles.exploreBtnText}>Explore</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#D9D9D9", // Pixel-perfect card background per requirement
    width: "92%",
    maxWidth: 340,              // 340px width per Figma 340 × 58 spec
    height: 58,                 // 58px height per Figma 340 × 58 spec
    alignSelf: "center",
    marginBottom: 8,
    borderRadius: 0,            // Sharp rectangular boundary matching design
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 1.5,
    elevation: 2,
  },
  imageContainer: {
    width: 58,                  // 58×58 flush square image
    height: 58,
    backgroundColor: "#000D2C",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  coverImage: {
    width: "100%",
    height: "100%",
  },
  coverPlaceholder: {
    width: "100%",
    height: "100%",
    backgroundColor: "#061A40",
    alignItems: "center",
    justifyContent: "center",
  },
  detailsContainer: {
    flex: 1,
    height: 58,
    paddingVertical: 4,
    paddingLeft: 8,
    paddingRight: 4,
    justifyContent: "space-between",
    minWidth: 0,
  },
  title: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0B2253",
    lineHeight: 14,
  },
  description: {
    fontSize: 8,
    color: "#2D3748",
    lineHeight: 10,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minWidth: 0,
  },
  membersWrap: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: 2,
  },
  membersText: {
    fontSize: 8,
    fontWeight: "500",
    color: "#0B2253",
  },
  authorText: {
    fontSize: 8,
    fontWeight: "700",
    color: "#0B2253",
    flex: 1,
  },
  actionContainer: {
    paddingRight: 8,
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  avatarStackWrap: {
    position: "absolute",
    top: -8,
    right: 8,
    zIndex: 10,
  },
  avatarStackPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 2,
    elevation: 3,
  },
  stackedAvatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#FFFFFF",
  },
  stackedAvatarOverlap: {
    marginLeft: -4,
  },
  exploreBtn: {
    backgroundColor: "#C62229", // Ambrosia Brand Red
    paddingHorizontal: 12,
    height: 22,
    borderRadius: 12,           // Pill shape
    justifyContent: "center",
    alignItems: "center",
    minWidth: 54,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
    elevation: 2,
  },
  exploreBtnText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
});
