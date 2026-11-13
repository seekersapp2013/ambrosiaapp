/**
 * SignatureProviderCard
 *
 * Navy provider hero card with the signature overlapping portrait photo on the
 * top-right, Ambrosia Certified badge, star rating, and optional bio/details.
 * Used across the multi-step Booking Flow (`booking/[id].tsx`) and Profile
 * (`profile.tsx` for providers & content creators).
 */

import React from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

const DEFAULT_AVATAR = require("@/assets/images/profile.png");

export interface SignatureProviderCardProps {
  name: string;
  experience?: string | null;
  location?: string | null;
  rating?: number | null;
  modesLabel?: string;
  roleLabel?: string;
  isCertified?: boolean;
  avatarUrl?: string | null;
  showBio?: boolean;
  jobTitle?: string | null;
  bio?: string | null;
  specialties?: string[];
  languages?: string[];
  /** On confirmation screen the photo sits inside the card rather than overflowing */
  compactPhoto?: boolean;
}

export function SignatureProviderCard({
  name,
  experience,
  location,
  rating = 5,
  modesLabel = "Online / In-Person",
  roleLabel,
  isCertified = true,
  avatarUrl,
  showBio = false,
  jobTitle,
  bio,
  specialties,
  languages,
  compactPhoto = false,
}: SignatureProviderCardProps) {
  const starCount = Math.max(1, Math.min(5, Math.round(rating ?? 5)));

  return (
    <View style={[styles.card, compactPhoto && styles.cardCompact]}>
      <View style={styles.headerRow}>
        {/* Left Info Column */}
        <View style={styles.leftCol}>
          <Text style={styles.name} numberOfLines={1} allowFontScaling={false}>
            {name}
          </Text>

          {experience ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaText} numberOfLines={1} allowFontScaling={false}>
                {experience}
              </Text>
              <Ionicons name="calendar-outline" size={11} color="#FFFFFF" />
            </View>
          ) : null}

          {location ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaText} numberOfLines={1} allowFontScaling={false}>
                {location}
              </Text>
              <Ionicons name="location-sharp" size={11} color="#FFFFFF" />
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <Text style={styles.metaText} allowFontScaling={false}>
              Rating
            </Text>
            <View style={styles.starsRow}>
              {Array.from({ length: starCount }).map((_, idx) => (
                <Ionicons key={idx} name="star" size={10} color="#FBBF24" />
              ))}
            </View>
          </View>

          <Text style={styles.modesText} numberOfLines={1} allowFontScaling={false}>
            {modesLabel}
          </Text>

          {roleLabel ? (
            <Text style={styles.roleText} numberOfLines={1} allowFontScaling={false}>
              {roleLabel}
            </Text>
          ) : null}

          {isCertified && (
            <View style={styles.certifiedBadge}>
              <Text style={styles.certifiedText} allowFontScaling={false}>
                Ambrosia Certified
              </Text>
              <Ionicons name="checkmark-circle" size={12} color="#FFFFFF" />
            </View>
          )}
        </View>

        {/* Right Overlapping Portrait Photo */}
        <View
          style={[
            styles.photoFrame,
            compactPhoto ? styles.photoFrameCompact : styles.photoFrameOverlap,
          ]}
        >
          <Image
            source={avatarUrl ? { uri: avatarUrl } : DEFAULT_AVATAR}
            style={styles.photo}
            resizeMode="cover"
          />
        </View>
      </View>

      {/* Optional Extended Bio & Specialties */}
      {showBio && (
        <View style={styles.bioSection}>
          <View style={styles.divider} />
          {jobTitle ? (
            <Text style={styles.jobTitle} allowFontScaling={false}>
              {jobTitle}
            </Text>
          ) : null}
          {bio ? (
            <Text style={styles.bioText} allowFontScaling={false}>
              {bio}
            </Text>
          ) : null}
          {specialties && specialties.length > 0 ? (
            <Text style={styles.extraMeta} allowFontScaling={false}>
              Specialties: {specialties.join(" · ")}
            </Text>
          ) : null}
          {experience ? (
            <Text style={styles.extraMeta} allowFontScaling={false}>
              Experience: {experience}
            </Text>
          ) : null}
          {languages && languages.length > 0 ? (
            <Text style={styles.extraMeta} allowFontScaling={false}>
              Languages: {languages.join(", ")}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.75)",
    borderRadius: 14,
    marginTop: 20,
    overflow: "visible",
    paddingBottom: 12,
  },
  cardCompact: {
    marginTop: 8,
    paddingBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  leftCol: {
    flex: 1,
    paddingTop: 12,
    paddingLeft: 14,
    paddingRight: 10,
    gap: 2,
  },
  name: {
    fontFamily: "Roboto_700Bold",
    fontSize: 15.5,
    fontWeight: "700",
    color: "#FFFFFF",
    marginBottom: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    maxWidth: 170,
  },
  metaText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 10.5,
    color: "#E2E8F0",
    flexShrink: 1,
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1.5,
  },
  modesText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 10.5,
    fontWeight: "500",
    color: "#FFFFFF",
    marginTop: 1,
  },
  roleText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 10.5,
    fontWeight: "600",
    color: "#559EFD",
  },
  certifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#00E600",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    gap: 4,
    marginTop: 5,
  },
  certifiedText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 9,
    fontWeight: "700",
    color: "#001233",
  },
  photoFrame: {
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#60A5FA",
    backgroundColor: "#0E2963",
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  photoFrameOverlap: {
    width: 122,
    height: 148,
    marginTop: -22,
    marginBottom: -4,
    marginRight: 14,
  },
  photoFrameCompact: {
    width: 96,
    height: 104,
    marginTop: 10,
    marginRight: 12,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  bioSection: {
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(85, 158, 253, 0.25)",
    marginBottom: 10,
  },
  jobTitle: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12.5,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  bioText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    lineHeight: 16.5,
    color: "#E2E8F0",
    marginTop: 4,
  },
  extraMeta: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    lineHeight: 16.5,
    color: "#FFFFFF",
    marginTop: 6,
  },
});
