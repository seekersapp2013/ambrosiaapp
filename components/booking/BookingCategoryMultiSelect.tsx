/**
 * BookingCategoryMultiSelect
 *
 * Reusable multi-select booking category list modeled after the Circle Discover
 * category component (`app/(tabs)/circle.tsx`), adapted for Booking specialties
 * and condition categories.
 *
 * - Supports multi-select toggling of booking categories
 * - Includes the signature green gradient CTA button to proceed to filtered providers
 */

import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

export interface BookingCategoryItem {
  _id?: string;
  name: string;
  description?: string;
}

interface BookingCategoryMultiSelectProps {
  categories: BookingCategoryItem[];
  selectedCategories: string[];
  onToggleCategory: (categoryName: string) => void;
  onProceed: () => void;
  isLoading?: boolean;
  ctaLabel?: string;
}

export function BookingCategoryMultiSelect({
  categories,
  selectedCategories,
  onToggleCategory,
  onProceed,
  isLoading = false,
  ctaLabel,
}: BookingCategoryMultiSelectProps) {
  if (isLoading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator color="#00E600" size="small" />
      </View>
    );
  }

  const buttonText =
    ctaLabel ??
    (selectedCategories.length > 0
      ? `Find Providers (${selectedCategories.length} selected)`
      : "Find All Providers");

  return (
    <View style={styles.container}>
      <View style={styles.list}>
        {categories.map((cat) => {
          const isSelected = selectedCategories.some(
            (c) => c.toLowerCase() === cat.name.toLowerCase()
          );

          return (
            <TouchableOpacity
              key={cat._id || cat.name}
              style={[
                styles.categoryCard,
                isSelected ? styles.categoryCardSelected : styles.categoryCardDefault,
              ]}
              onPress={() => onToggleCategory(cat.name)}
              activeOpacity={0.82}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={cat.name}
            >
              <View style={styles.cardLeft}>
                <View
                  style={[
                    styles.cardDot,
                    { backgroundColor: isSelected ? "#0B2253" : "#0B2253" },
                  ]}
                />
                <View style={styles.cardTextWrap}>
                  <Text
                    style={[
                      styles.cardName,
                      { color: "#0B2253" },
                    ]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {cat.name}
                  </Text>
                  {cat.description ? (
                    <Text
                      style={[
                        styles.cardDesc,
                        { color: "rgba(11, 34, 83, 0.78)" },
                      ]}
                      numberOfLines={1}
                      allowFontScaling={false}
                    >
                      {cat.description}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.cardRight}>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color="#0B2253"
                    style={styles.checkIcon}
                  />
                )}
                <Ionicons
                  name="arrow-forward"
                  size={20}
                  color="#0B2253"
                />
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Green CTA Button matching Circle Discover */}
      <TouchableOpacity
        style={styles.proceedBtn}
        onPress={onProceed}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={buttonText}
      >
        <LinearGradient
          colors={["#00E600", "#07501C"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.proceedGradient}
        >
          <Text style={styles.proceedBtnText} allowFontScaling={false}>
            {buttonText}
          </Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  loadingWrap: {
    paddingVertical: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    gap: 10,
  },
  categoryCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  categoryCardDefault: {
    backgroundColor: "#559EFD",
    borderColor: "rgba(123, 232, 245, 0.55)",
  },
  categoryCardSelected: {
    backgroundColor: "#00E600",
    borderColor: "#FFFFFF",
    transform: [{ scale: 1.01 }],
  },
  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 10,
  },
  cardDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardTextWrap: {
    flex: 1,
  },
  cardName: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14.5,
    fontWeight: "700",
  },
  cardDesc: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    marginTop: 2,
  },
  cardRight: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 10,
  },
  checkIcon: {
    marginRight: 6,
  },
  proceedBtn: {
    marginTop: 14,
    borderRadius: 12,
    overflow: "hidden",
  },
  proceedGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
    gap: 8,
  },
  proceedBtnText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
