import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Image,
  ImageSourcePropType,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useTabBarHeight } from "@/utils/useDeviceClass";
import { useIsApprovedProvider } from "@/hooks/useIsApprovedProvider";
import { PatientFlowTabs } from "@/components/booking/BookingFlowNav";
import { ProviderDashboardContent } from "@/app/(tabs)/booking/provider-dashboard";

interface SpecialtyItem {
  id: string;
  label: string;
  specialty: string;
  slug: string;
  imageKey: string;
  image: ImageSourcePropType;
}

const SPECIALTIES: SpecialtyItem[] = [
  {
    id: "general-practice",
    label: "General Practice",
    specialty: "General Practice",
    slug: "general-practice",
    imageKey: "bk1",
    image: require("@/assets/images/bk1.png"),
  },
  {
    id: "cardiology",
    label: "Cardiology",
    specialty: "Cardiology",
    slug: "cardiology",
    imageKey: "bk2",
    image: require("@/assets/images/bk2.png"),
  },
  {
    id: "obstetrics-gynaecology",
    label: "Obstetrics & Gynaecology",
    specialty: "Obstetrics & Gynaecology",
    slug: "obstetrics-gynaecology",
    imageKey: "bk3",
    image: require("@/assets/images/bk3.png"),
  },
  {
    id: "pediatrics",
    label: "Pediatrics",
    specialty: "Pediatrics",
    slug: "pediatrics",
    imageKey: "bk5",
    image: require("@/assets/images/bk5.png"),
  },
  {
    id: "dermatology",
    label: "Dermatology",
    specialty: "Dermatology",
    slug: "dermatology",
    imageKey: "bk4",
    image: require("@/assets/images/bk4.png"),
  },
  {
    id: "mental-health",
    label: "Mental Health",
    specialty: "Mental Health",
    slug: "mental-health",
    imageKey: "bk6",
    image: require("@/assets/images/bk6.png"),
  },
  {
    id: "food-nutritionist",
    label: "Food Nutritionist",
    specialty: "Food Nutritionist",
    slug: "food-nutritionist",
    imageKey: "bk7",
    image: require("@/assets/images/bk7.png"),
  },
  {
    id: "neurology-1",
    label: "Neurology",
    specialty: "Neurology",
    slug: "neurology",
    imageKey: "bk8",
    image: require("@/assets/images/bk8.png"),
  },
  {
    id: "fitness-coach-1",
    label: "Fitness Coach",
    specialty: "Fitness Coach",
    slug: "fitness-coach",
    imageKey: "bk9",
    image: require("@/assets/images/bk9.png"),
  },
  {
    id: "veterinary",
    label: "Veterinary",
    specialty: "Veterinary",
    slug: "veterinary",
    imageKey: "bk10",
    image: require("@/assets/images/bk10.png"),
  },
  {
    id: "neurology-2",
    label: "Neurology",
    specialty: "Neurology",
    slug: "neurology",
    imageKey: "bk11",
    image: require("@/assets/images/bk11.png"),
  },
  {
    id: "fitness-coach-2",
    label: "Fitness Coach",
    specialty: "Fitness Coach",
    slug: "fitness-coach",
    imageKey: "bk12",
    image: require("@/assets/images/bk12.png"),
  },
];

export default function BookingScreen() {
  const router = useRouter();
  const tabBarHeight = useTabBarHeight();
  const { isApprovedProvider, isLoading: isRoleLoading } = useIsApprovedProvider();
  const [searchQuery, setSearchQuery] = useState("");

  if (isRoleLoading) {
    return (
      <AppBackground>
        <View style={styles.container}>
          <TopNav variant="feed" feedLabel="BOOKING" />
          <View style={styles.roleLoadingWrap}>
            <ActivityIndicator size="large" color="#00E600" />
          </View>
        </View>
      </AppBackground>
    );
  }

  if (isApprovedProvider) {
    return <ProviderDashboardContent />;
  }

  const handleSearchSubmit = () => {
    const trimmed = searchQuery.trim();
    if (trimmed) {
      router.push({
        pathname: "/(tabs)/booking/providers",
        params: { q: trimmed },
      } as any);
    } else {
      router.push("/(tabs)/booking/providers" as any);
    }
  };

  const handleSelectSpecialty = (item: SpecialtyItem) => {
    router.push({
      pathname: "/(tabs)/booking/categories",
      params: {
        specialty: item.specialty,
        slug: item.slug,
        imageKey: item.imageKey,
      },
    } as any);
  };

  return (
    <AppBackground>
      <View style={styles.container}>
        <TopNav variant="feed" feedLabel="BOOKING" />
        <PatientFlowTabs active="find" />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarHeight + 24 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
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

          {/* 3x4 Specialty Grid */}
          <View style={styles.grid}>
            {SPECIALTIES.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.card}
                onPress={() => handleSelectSpecialty(item)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                <Image
                  source={item.image}
                  style={styles.cardImage}
                  resizeMode="contain"
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Full-width Blue My Bookings Button */}
          <TouchableOpacity
            style={styles.myBookingsBtn}
            onPress={() => router.push("/(tabs)/booking/history" as any)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="My Bookings"
          >
            <Ionicons name="calendar-outline" size={18} color="#0B2253" />
            <Text style={styles.myBookingsText} allowFontScaling={false}>
              My Bookings
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#0B2253" />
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
  roleLoadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 8,
  },
  headerBlock: {
    marginBottom: 12,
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
    marginBottom: 18,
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
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 14,
  },
  card: {
    width: "30.8%",
    aspectRatio: 104 / 115,
    borderRadius: 12,
    overflow: "hidden",
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  myBookingsBtn: {
    marginTop: 20,
    width: "100%",
    backgroundColor: "#559EFD",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  myBookingsText: {
    flex: 1,
    marginLeft: 10,
    fontFamily: "Roboto_700Bold",
    fontSize: 15,
    fontWeight: "700",
    color: "#0B2253",
  },
});
