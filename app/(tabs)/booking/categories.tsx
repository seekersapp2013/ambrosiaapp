import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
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
  BookingCategoryMultiSelect,
  BookingCategoryItem,
} from "@/components/booking/BookingCategoryMultiSelect";

const SPECIALTY_IMAGE_MAP: Record<string, ImageSourcePropType> = {
  bk1: require("@/assets/images/bk1.png"),
  bk2: require("@/assets/images/bk2.png"),
  bk3: require("@/assets/images/bk3.png"),
  bk4: require("@/assets/images/bk4.png"),
  bk5: require("@/assets/images/bk5.png"),
  bk6: require("@/assets/images/bk6.png"),
  bk7: require("@/assets/images/bk7.png"),
  bk8: require("@/assets/images/bk8.png"),
  bk9: require("@/assets/images/bk9.png"),
  bk10: require("@/assets/images/bk10.png"),
  bk11: require("@/assets/images/bk11.png"),
  bk12: require("@/assets/images/bk12.png"),
};

const SPECIALTY_FALLBACK_IMAGE: Record<string, ImageSourcePropType> = {
  "general practice": SPECIALTY_IMAGE_MAP.bk1,
  cardiology: SPECIALTY_IMAGE_MAP.bk2,
  "obstetrics & gynaecology": SPECIALTY_IMAGE_MAP.bk3,
  pediatrics: SPECIALTY_IMAGE_MAP.bk5,
  dermatology: SPECIALTY_IMAGE_MAP.bk4,
  "mental health": SPECIALTY_IMAGE_MAP.bk6,
  "food nutritionist": SPECIALTY_IMAGE_MAP.bk7,
  neurology: SPECIALTY_IMAGE_MAP.bk8,
  "fitness coach": SPECIALTY_IMAGE_MAP.bk9,
  veterinary: SPECIALTY_IMAGE_MAP.bk10,
};

const FALLBACK_CONDITIONS: Record<string, string[]> = {
  "general practice": [
    "General Check-up | Wellness",
    "Fever & Infections",
    "Fatigue & General Malaise",
    "Prescription Refill",
    "Other Health Concern",
  ],
  cardiology: [
    "Heart Check-up | Chest Pain",
    "Palpitations | Blood Pressure",
    "Heart Rhythm | Cholesterol & Risk",
    "Breathlessness | Heart Failure",
    "Heart & Fitness | Other Concern",
  ],
  "obstetrics & gynaecology": [
    "Routine Screening | Pap Smear",
    "Pregnancy & Prenatal Care",
    "Menstrual Health & Pain",
    "Fertility & Family Planning",
    "Menopause & Hormonal Health",
  ],
  pediatrics: [
    "Well-Child Exam & Growth Check",
    "Vaccination Advice",
    "Childhood Infections & Fever",
    "Nutrition & Feeding Concerns",
    "Development & Behavioral Concerns",
  ],
  dermatology: [
    "Acne & Blemishes",
    "Rashes & Eczema",
    "Mole & Skin Check",
    "Hair Loss & Scalp Health",
    "Allergies & Skin Sensitivity",
  ],
  "mental health": [
    "Anxiety & Stress Management",
    "Depression & Low Mood",
    "Sleep Disorders & Insomnia",
    "Relationship & Family Support",
    "Therapy & Counseling",
  ],
  "food nutritionist": [
    "Weight Management",
    "Dietary Plan for Diabetes/Hypertension",
    "Gut Health & Digestive Wellness",
    "Sports & Athletic Nutrition",
    "Custom Meal Planning",
  ],
  neurology: [
    "Migraines & Chronic Headaches",
    "Dizziness & Vertigo",
    "Numbness & Nerve Pain",
    "Memory & Cognitive Health",
    "Movement & Tremor Assessment",
  ],
  "fitness coach": [
    "Personalized Workout Plan",
    "Post-Injury Rehabilitation",
    "Core & Posture Strengthening",
    "Strength & Conditioning",
    "Cardiovascular Endurance",
  ],
  veterinary: [
    "General Pet Wellness Check",
    "Vaccination & Preventive Care",
    "Pet Nutrition & Weight",
    "Behavioral Consultation",
    "Skin & Coat Concerns",
  ],
};

const BOTTOM_CARD_IMAGE = require("@/assets/images/bottomCard.png");

export default function BookingCategoriesScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const tabBarHeight = useTabBarHeight();
  const { specialty, slug, imageKey } = useLocalSearchParams<{
    specialty?: string;
    slug?: string;
    imageKey?: string;
  }>();

  const activeSpecialty = specialty || "General Practice";
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  // Reset selections when navigating to a different specialty
  useEffect(() => {
    setSelectedCategories([]);
    setSearchQuery("");
  }, [activeSpecialty]);

  const dbConditions = useQuery(api.specialties.getSpecialtyConditions, {
    specialtySlug: slug || undefined,
    specialtyName: activeSpecialty,
  });

  const categories: BookingCategoryItem[] = useMemo(() => {
    const baseList: BookingCategoryItem[] =
      dbConditions && dbConditions.length > 0
        ? dbConditions.map((c: any) => ({
            _id: c._id,
            name: c.name,
            description: c.description,
          }))
        : (
            FALLBACK_CONDITIONS[activeSpecialty.toLowerCase()] ??
            FALLBACK_CONDITIONS["general practice"]
          ).map((name) => ({ name }));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false)
    );
  }, [dbConditions, activeSpecialty, searchQuery]);

  const thumbnailSource =
    (imageKey && SPECIALTY_IMAGE_MAP[imageKey]) ||
    SPECIALTY_FALLBACK_IMAGE[activeSpecialty.toLowerCase()] ||
    SPECIALTY_IMAGE_MAP.bk1;

  const handleToggleCategory = (categoryName: string) => {
    setSelectedCategories((prev) => {
      const exists = prev.some(
        (c) => c.toLowerCase() === categoryName.toLowerCase()
      );
      if (exists) {
        return prev.filter(
          (c) => c.toLowerCase() !== categoryName.toLowerCase()
        );
      }
      return [...prev, categoryName];
    });
  };

  const handleProceedToProviders = () => {
    const params: Record<string, string> = {
      specialization: activeSpecialty,
    };
    if (selectedCategories.length > 0) {
      params.conditions = selectedCategories.join(",");
    }
    if (searchQuery.trim()) {
      params.q = searchQuery.trim();
    }
    router.push({
      pathname: "/(tabs)/booking/providers",
      params,
    } as any);
  };

  const handleSearchSubmit = () => {
    const trimmed = searchQuery.trim();
    router.push({
      pathname: "/(tabs)/booking/providers",
      params: {
        specialization: activeSpecialty,
        ...(trimmed ? { q: trimmed } : {}),
        ...(selectedCategories.length > 0
          ? { conditions: selectedCategories.join(",") }
          : {}),
      },
    } as any);
  };

  return (
    <AppBackground>
      <View style={styles.container}>
        <TopNav variant="feed" feedLabel="BOOKING" />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarHeight + 24 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Back arrow + Specialty Name & Thumbnail */}
          <View style={styles.specialtyHeaderRow}>
            <TouchableOpacity
              onPress={() => history.goBack(router, "/(tabs)/booking")}
              style={styles.backBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Back to specialties"
            >
              <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.specialtyRight}>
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

          {/* Title & Subtitle */}
          <View style={styles.headerBlock}>
            <Text style={styles.title} allowFontScaling={false}>
              Book a Doctor
            </Text>
            <Text style={styles.subtitle} allowFontScaling={false}>
              Find a trusted health care provider for your needs
            </Text>
          </View>

          {/* Search Bar */}
          <View style={styles.searchBar}>
            <TouchableOpacity
              onPress={handleSearchSubmit}
              style={styles.searchIconCircle}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Search doctors"
            >
              <Ionicons name="search" size={13} color="#FFFFFF" />
            </TouchableOpacity>

            <TextInput
              style={styles.searchInput}
              placeholder="search by doctor, hospital, condition or symptom"
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearchSubmit}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search by doctor, hospital, condition or symptom"
              allowFontScaling={false}
            />

            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={16} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>

          {/* Multi-select Booking Categories Component (modeled after Circle Discover) */}
          <BookingCategoryMultiSelect
            categories={categories}
            selectedCategories={selectedCategories}
            onToggleCategory={handleToggleCategory}
            onProceed={handleProceedToProviders}
            isLoading={dbConditions === undefined}
          />

          {/* Bottom Promo Card (bottomCard.png) */}
          <TouchableOpacity
            style={styles.bottomCardWrap}
            onPress={() =>
              router.push({
                pathname: "/(tabs)/booking/providers",
                params: { specialization: activeSpecialty },
              } as any)
            }
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel="Book a session today"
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
        </ScrollView>
      </View>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 4,
  },
  specialtyHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  specialtyRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    justifyContent: "flex-end",
  },
  specialtyTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 19,
    fontWeight: "700",
    color: "#00E600",
    flexShrink: 1,
    textAlign: "right",
  },
  thumbWrap: {
    width: 56,
    height: 62,
    borderRadius: 10,
    overflow: "hidden",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  headerBlock: {
    marginBottom: 12,
    marginTop: -6,
  },
  title: {
    fontFamily: "Roboto_700Bold",
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    fontWeight: "400",
    color: "#B4C2D9",
    lineHeight: 16,
    marginTop: 2,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    height: 42,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  searchIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#0B2253",
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#0B2253",
    marginLeft: 12,
    paddingVertical: 0,
  },
  bottomCardWrap: {
    marginTop: 24,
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
