/**
 * SignatureProviderCard
 *
 * Navy provider hero card with the signature overlapping portrait photo on the
 * top-right, optional specialization banner aligned at the same top level,
 * Ambrosia Certified badge, star rating, and optional bio/details.
 * Used across the multi-step Booking Flow (`booking/[id].tsx`) and Profile
 * (`profile.tsx` for providers & content creators).
 */

import React from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { Ionicons, FontAwesome } from "@expo/vector-icons";

const DEFAULT_AVATAR = require("@/assets/images/providerPicture1.png");

export interface SignatureProviderCardProps {
  name: string;
  /** Optional uppercase green specialization label aligned level with the portrait */
  bannerTitle?: string | null;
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
  certifications?: string[];
  /** On confirmation screen the photo sits inside the card rather than overflowing */
  compactPhoto?: boolean;
}

export function SignatureProviderCard({
  name,
  bannerTitle,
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
  certifications,
  compactPhoto = false,
}: SignatureProviderCardProps) {
  const { width } = useWindowDimensions();
  const s = (size: number) =>
    Math.round(Math.min(Math.max(width / 375, 0.85), 1.35) * size * 100) / 100;

  const starCount = Math.max(1, Math.min(5, Math.round(rating ?? 1)));
  const photoWidth = s(134);
  const photoHeight = s(146);
  const photoRightOffset = s(14);
  const borderW = s(3.56);

  const photoElement = (
    <View
      style={[
        styles.photoFrame,
        compactPhoto
          ? {
              width: s(96),
              height: s(104),
              borderRadius: s(12),
              borderWidth: borderW,
              marginTop: s(10),
              marginRight: s(12),
            }
          : {
              position: "absolute",
              top: 0,
              right: photoRightOffset,
              width: photoWidth,
              height: photoHeight,
              borderRadius: s(12),
              borderWidth: borderW,
              zIndex: 10,
            },
      ]}
    >
      <Image
        source={avatarUrl ? { uri: avatarUrl } : DEFAULT_AVATAR}
        style={styles.photo}
        resizeMode="cover"
      />
    </View>
  );

  return (
    <View style={styles.heroWrapper}>
      {/* Specialization banner aligned at the exact same top level as the photo */}
      {!compactPhoto && bannerTitle ? (
        <View
          style={{
            paddingRight: photoWidth + photoRightOffset + s(16),
            minHeight: s(30),
            justifyContent: "flex-end",
            marginBottom: s(8),
          }}
        >
          <Text
            style={{
              fontFamily: "Roboto_700Bold",
              fontSize: s(22),
              lineHeight: s(26),
              fontWeight: "700",
              color: "#00E600",
              letterSpacing: 0.4,
            }}
            allowFontScaling={false}
          >
            {bannerTitle}
          </Text>
        </View>
      ) : null}

      {/* Overlapping portrait photo positioned at top: 0 of heroWrapper */}
      {!compactPhoto ? photoElement : null}

      <View
        style={[
          styles.card,
          {
            borderRadius: s(14),
            paddingBottom: compactPhoto ? s(10) : s(14),
            marginTop: compactPhoto ? s(8) : bannerTitle ? 0 : s(24),
          },
        ]}
      >
        <View
          style={[
            styles.headerRow,
            !compactPhoto && { minHeight: s(116) },
          ]}
        >
          {/* Left Info Column */}
          <View
            style={[
              styles.leftCol,
              {
                paddingTop: s(14),
                paddingLeft: s(16),
                paddingRight: compactPhoto
                  ? s(10)
                  : photoWidth + photoRightOffset + s(14),
                gap: s(3),
              },
            ]}
          >
            <Text
              style={{
                fontFamily: "Roboto_500Medium",
                fontWeight: "500",
                fontSize: s(13),
                lineHeight: s(14),
                letterSpacing: 0,
                color: "#FFFFFF",
                includeFontPadding: false,
                marginBottom: s(2),
              }}
              numberOfLines={2}
              allowFontScaling={false}
            >
              {name}
            </Text>

            {experience ? (
              <Text
                style={[styles.metaText, { fontSize: s(10.5) }]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {experience}
              </Text>
            ) : null}

            {location ? (
              <Text
                style={[styles.metaText, { fontSize: s(10.5) }]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {location}
              </Text>
            ) : null}

            <View style={[styles.ratingRow, { gap: s(14), marginTop: s(1) }]}>
              <Text
                style={[styles.metaText, { fontSize: s(10.5) }]}
                allowFontScaling={false}
              >
                Rating
              </Text>
              <View style={[styles.starsRow, { gap: s(2) }]}>
                {Array.from({ length: starCount }).map((_, idx) => (
                  <FontAwesome
                    key={idx}
                    name="star"
                    size={s(11)}
                    color="#FBBF24"
                  />
                ))}
              </View>
            </View>

            <Text
              style={[
                styles.modesText,
                { fontSize: s(10.5), marginTop: s(1) },
              ]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {modesLabel}
            </Text>

            {(certifications && certifications.length > 0) || roleLabel ? (
              <Text
                style={[styles.roleText, { fontSize: s(10.5) }]}
                numberOfLines={2}
                allowFontScaling={false}
              >
                {certifications && certifications.length > 0
                  ? certifications.join(" · ")
                  : roleLabel}
              </Text>
            ) : null}

            {isCertified && (
              <View
                style={[
                  styles.certifiedBadge,
                  {
                    paddingHorizontal: s(8),
                    paddingVertical: s(2.5),
                    gap: s(4),
                    marginTop: s(5),
                  },
                ]}
              >
                <Text
                  style={[styles.certifiedText, { fontSize: s(9) }]}
                  allowFontScaling={false}
                >
                  Ambrosia Certified
                </Text>
                <Ionicons name="checkmark-circle" size={s(12)} color="#FFFFFF" />
              </View>
            )}
          </View>

          {/* Compact photo sits inside the card row on confirmation screen */}
          {compactPhoto ? photoElement : null}
        </View>

        {/* Optional Extended Bio & Specialties */}
        {showBio && (
          <View style={[styles.bioSection, { paddingHorizontal: s(16), paddingTop: s(12) }]}>
            <View style={[styles.divider, { marginBottom: s(10) }]} />
            {jobTitle ? (
              <Text
                style={[styles.jobTitle, { fontSize: s(12.5) }]}
                allowFontScaling={false}
              >
                {jobTitle}
              </Text>
            ) : null}
            {bio ? (
              <Text
                style={[
                  styles.bioText,
                  { fontSize: s(11.5), lineHeight: s(16.5), marginTop: s(4) },
                ]}
                allowFontScaling={false}
              >
                {bio}
              </Text>
            ) : null}
            {specialties && specialties.length > 0 ? (
              <Text
                style={[
                  styles.extraMeta,
                  { fontSize: s(11.5), lineHeight: s(16.5), marginTop: s(6) },
                ]}
                allowFontScaling={false}
              >
                Specialties: {specialties.join(" · ")}
              </Text>
            ) : null}
            {experience ? (
              <Text
                style={[
                  styles.extraMeta,
                  { fontSize: s(11.5), lineHeight: s(16.5), marginTop: s(6) },
                ]}
                allowFontScaling={false}
              >
                Experience: {experience}
              </Text>
            ) : null}
            {languages && languages.length > 0 ? (
              <Text
                style={[
                  styles.extraMeta,
                  { fontSize: s(11.5), lineHeight: s(16.5), marginTop: s(6) },
                ]}
                allowFontScaling={false}
              >
                Languages: {languages.join(", ")}
              </Text>
            ) : null}
            {certifications && certifications.length > 0 ? (
              <Text
                style={[
                  styles.extraMeta,
                  { fontSize: s(11.5), lineHeight: s(16.5), marginTop: s(6) },
                ]}
                allowFontScaling={false}
              >
                Certifications: {certifications.join(" · ")}
              </Text>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroWrapper: {
    position: "relative",
    overflow: "visible",
  },
  card: {
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.75)",
    overflow: "visible",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  leftCol: {
    flex: 1,
    alignItems: "flex-start",
  },
  metaText: {
    fontFamily: "Roboto_400Regular",
    color: "#E2E8F0",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  modesText: {
    fontFamily: "Roboto_500Medium",
    fontWeight: "500",
    color: "#FFFFFF",
  },
  roleText: {
    fontFamily: "Roboto_500Medium",
    fontWeight: "600",
    color: "#559EFD",
  },
  certifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#00E600",
    borderRadius: 999,
  },
  certifiedText: {
    fontFamily: "Roboto_700Bold",
    fontWeight: "700",
    color: "#001233",
  },
  photoFrame: {
    borderColor: "#559EFD",
    backgroundColor: "#0E2963",
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  bioSection: {},
  divider: {
    height: 1,
    backgroundColor: "rgba(85, 158, 253, 0.25)",
  },
  jobTitle: {
    fontFamily: "Roboto_500Medium",
    fontWeight: "600",
    color: "#FFFFFF",
  },
  bioText: {
    fontFamily: "Roboto_400Regular",
    color: "#E2E8F0",
  },
  extraMeta: {
    fontFamily: "Roboto_400Regular",
    color: "#FFFFFF",
  },
});
