import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Image,
  ImageBackground,
  ImageSourcePropType,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import {
  ProviderFilters,
  type FilterState,
  DEFAULT_FILTERS,
} from "@/components/booking/ProviderFilters";

const SPECIALTY_IMAGE_MAP: Record<string, ImageSourcePropType> = {
  "general practice": require("@/assets/images/bk1.png"),
  cardiology: require("@/assets/images/bk2.png"),
  "obstetrics & gynaecology": require("@/assets/images/bk3.png"),
  dermatology: require("@/assets/images/bk4.png"),
  pediatrics: require("@/assets/images/bk5.png"),
  "mental health": require("@/assets/images/bk6.png"),
  "food nutritionist": require("@/assets/images/bk7.png"),
  neurology: require("@/assets/images/bk8.png"),
  "fitness coach": require("@/assets/images/bk9.png"),
  veterinary: require("@/assets/images/bk10.png"),
};

const BOTTOM_CARD_IMAGE = require("@/assets/images/bottomCard.png");
const DEFAULT_AVATAR_IMAGE = require("@/assets/images/profile.png");

function extractExperience(aboutUser?: string, fallbackJobTitle?: string): string {
  if (aboutUser) {
    const match = aboutUser.match(/(\d+\s*yrs?\s*experience)/i);
    if (match) return match[1].replace(/\s+/g, " ");
  }
  return fallbackJobTitle || "Certified Specialist";
}

export default function ProvidersScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const tabBarHeight = useTabBarHeight();
  const { q, specialization, conditions } = useLocalSearchParams<{
    q?: string;
    specialization?: string;
    conditions?: string;
  }>();

  const [searchTerm, setSearchTerm] = useState(q ?? "");
  const [filters, setFilters] = useState<FilterState>({
    ...DEFAULT_FILTERS,
    specialization: specialization || undefined,
  });
  const [selectedConditions, setSelectedConditions] = useState<string[]>(
    conditions
      ? conditions
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
      : []
  );
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [offset, setOffset] = useState(0);
  const LIMIT = 20;

  useEffect(() => {
    setSearchTerm(q ?? "");
    setOffset(0);
  }, [q]);

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      specialization: specialization || undefined,
    }));
    setOffset(0);
  }, [specialization]);

  useEffect(() => {
    setSelectedConditions(
      conditions
        ? conditions
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean)
        : []
    );
    setOffset(0);
  }, [conditions]);

  const result = useQuery(api.bookingSubscribers.getProvidersWithPagination, {
    searchTerm: searchTerm || undefined,
    specialization: filters.specialization,
    conditionCategories:
      selectedConditions.length > 0 ? selectedConditions : undefined,
    jobTitle: filters.jobTitle,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    offset: 0,
    limit: offset + LIMIT,
  });

  const isLoading = result === undefined;
  const providers = result?.providers ?? [];
  const hasMore = result?.hasMore ?? false;

  const activeSpecialty = filters.specialization || "General Practice";
  const thumbnailSource =
    SPECIALTY_IMAGE_MAP[activeSpecialty.toLowerCase()] ??
    SPECIALTY_IMAGE_MAP["general practice"];

  const headingTitle =
    selectedConditions.length > 0
      ? selectedConditions.join(" · ")
      : searchTerm
      ? `Results for "${searchTerm}"`
      : activeSpecialty;

  const handleBack = () => {
    const fallback = specialization
      ? `/(tabs)/booking/categories?specialty=${encodeURIComponent(specialization)}`
      : "/(tabs)/booking";
    history.goBack(router, fallback);
  };

  return (
    <AppBackground>
      <View style={styles.container}>
        <TopNav variant="feed" feedLabel="BOOKING" />

        <FlatList
          data={providers}
          keyExtractor={(item) => item.subscriber._id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarHeight + 24 },
          ]}
          ListFooterComponentStyle={styles.footerContainer}
          onEndReachedThreshold={0.3}
          onEndReached={() => {
            if (hasMore && !isLoading) setOffset((o) => o + LIMIT);
          }}
          ListHeaderComponent={
            <View>
              {/* Back arrow + Book a Doctor | Specialty Name & Thumbnail */}
              <View style={styles.topHeaderRow}>
                <View style={styles.topHeaderLeft}>
                  <TouchableOpacity
                    onPress={handleBack}
                    style={styles.backBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                  >
                    <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
                  </TouchableOpacity>
                  <Text style={styles.bookADoctorText} allowFontScaling={false}>
                    Book a Doctor
                  </Text>
                </View>

                <View style={styles.topHeaderRight}>
                  <Text
                    style={styles.specialtyTitle}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {activeSpecialty}
                  </Text>
                  <View style={styles.thumbWrap}>
                    <Image
                      source={thumbnailSource}
                      style={styles.thumbImage}
                      resizeMode="contain"
                    />
                  </View>
                </View>
              </View>

              {/* Selected Condition / Category Heading + Subtitle */}
              <View style={styles.conditionBlock}>
                <Text style={styles.conditionTitle} allowFontScaling={false}>
                  {headingTitle}
                </Text>
                <Text style={styles.conditionSubtitle} allowFontScaling={false}>
                  Find a trusted health care provider for your needs
                </Text>
              </View>

              {/* Loading / Empty states */}
              {isLoading && (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator color="#00E600" size="small" />
                </View>
              )}

              {!isLoading && providers.length === 0 && (
                <View style={styles.emptyWrap}>
                  <Ionicons name="search-outline" size={36} color="#559EFD" />
                  <Text style={styles.emptyTitle} allowFontScaling={false}>
                    No providers found
                  </Text>
                  <Text style={styles.emptySub} allowFontScaling={false}>
                    Try selecting different categories or seeding providers from Admin.
                  </Text>
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const name =
              item.profile?.name ||
              item.profile?.username ||
              item.subscriber.jobTitle ||
              "Specialist";
            const experience = extractExperience(
              item.subscriber.aboutUser,
              item.subscriber.jobTitle
            );
            const location =
              item.subscriber.practiceLocation || item.subscriber.specialization;
            const avatarUri = item.profile?.avatarUrl;

            return (
              <TouchableOpacity
                style={styles.providerRow}
                onPress={() =>
                  router.push(`/(tabs)/booking/${item.subscriber.userId}` as any)
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Book with ${name}`}
              >
                {/* Left square-rounded provider photo */}
                <View style={styles.photoWrap}>
                  <Image
                    source={avatarUri ? { uri: avatarUri } : DEFAULT_AVATAR_IMAGE}
                    style={styles.providerPhoto}
                    resizeMode="cover"
                  />
                </View>

                {/* Right sky-blue info card */}
                <View style={styles.providerCard}>
                  <View style={styles.providerInfo}>
                    <Text
                      style={styles.providerName}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      {name}
                    </Text>
                    <Text
                      style={styles.providerMeta}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      {experience}
                    </Text>
                    <Text
                      style={styles.providerMeta}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      {location}
                    </Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#0B2253" />
                </View>
              </TouchableOpacity>
            );
          }}
          ListFooterComponent={
            <View>
              {hasMore && (
                <View style={styles.loadMoreWrap}>
                  <ActivityIndicator color="#00E600" size="small" />
                </View>
              )}

              {/* Bottom Promo Card (bottomCard.png) */}
              <TouchableOpacity
                style={styles.bottomCardWrap}
                onPress={() => setFiltersVisible(true)}
                activeOpacity={0.9}
                accessibilityRole="button"
                accessibilityLabel="Filter or book a session today"
              >
                <ImageBackground
                  source={BOTTOM_CARD_IMAGE}
                  style={styles.bottomCardBg}
                  imageStyle={styles.bottomCardImage}
                  resizeMode="cover"
                >
                  <View style={styles.bottomCardTextCol}>
                    <Text style={styles.bottomCardBody} allowFontScaling={false}>
                      Quality health care closer{"\n"}
                      to you at your finger tips.{"\n"}
                      speak to a certified health care{"\n"}
                      provider today.
                    </Text>
                    <Text style={styles.bottomCardCta} allowFontScaling={false}>
                      BOOK A SESSION TODAY
                    </Text>
                  </View>
                </ImageBackground>
              </TouchableOpacity>
            </View>
          }
        />

        <ProviderFilters
          visible={filtersVisible}
          onClose={() => setFiltersVisible(false)}
          filters={filters}
          onApply={(f) => {
            setFilters(f);
            setOffset(0);
          }}
        />
      </View>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 4,
  },
  footerContainer: {
    flex: 1,
    justifyContent: "flex-end",
    marginTop: 24,
  },
  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  topHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backBtn: {
    width: 32,
    height: 36,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  bookADoctorText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  topHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    justifyContent: "flex-end",
  },
  specialtyTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    fontWeight: "700",
    color: "#00E600",
    flexShrink: 1,
    textAlign: "right",
  },
  thumbWrap: {
    width: 54,
    height: 60,
    borderRadius: 10,
    overflow: "hidden",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  conditionBlock: {
    marginBottom: 16,
    marginTop: 2,
  },
  conditionTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 24,
  },
  conditionSubtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#B4C2D9",
    marginTop: 2,
  },
  loadingWrap: {
    paddingVertical: 32,
    alignItems: "center",
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 16,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  emptySub: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#B4C2D9",
    textAlign: "center",
  },
  providerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  photoWrap: {
    width: 56,
    height: 56,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#0E2963",
  },
  providerPhoto: {
    width: "100%",
    height: "100%",
  },
  providerCard: {
    flex: 1,
    backgroundColor: "#559EFD",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  providerInfo: {
    flex: 1,
    paddingRight: 8,
  },
  providerName: {
    fontFamily: "Roboto_700Bold",
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0B2253",
  },
  providerMeta: {
    fontFamily: "Roboto_400Regular",
    fontSize: 10.5,
    color: "#0B2253",
    marginTop: 1,
  },
  loadMoreWrap: {
    paddingVertical: 16,
    alignItems: "center",
  },
  bottomCardWrap: {
    borderRadius: 14,
    overflow: "hidden",
  },
  bottomCardBg: {
    width: "100%",
    minHeight: 132,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  bottomCardImage: {
    borderRadius: 14,
  },
  bottomCardTextCol: {
    maxWidth: "62%",
  },
  bottomCardBody: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    lineHeight: 15.5,
    color: "#0B2253",
  },
  bottomCardCta: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12,
    fontWeight: "700",
    color: "#0B2253",
    marginTop: 8,
    letterSpacing: 0.3,
  },
});
