/**
 * CategoryMultiSelect — Reusable multi-select category component for Ambrosia.
 * Used in:
 * - Write Article (Step 2)
 * - Write Pulse/Reel
 * - Create Circle
 * - Circle Settings
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Id } from '@/convex/_generated/dataModel';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { radius } from '@/tokens/radius';
import { spacing } from '@/tokens/spacing';

// Fallback baseline medical categories if offline or loading
const FALLBACK_CATEGORIES = [
  { name: 'General Health', color: '#00E600' },
  { name: "Men's Health", color: '#559EFD' },
  { name: "Women's Health", color: '#FFB800' },
  { name: 'Kids Health', color: '#D60A1D' },
  { name: 'Heart Check-up | Chest Pain', color: '#EF4444' },
  { name: 'Mental & Emotional Wellness', color: '#8B5CF6' },
  { name: 'Food & Nutrition', color: '#10B981' },
  { name: 'Sexual & Reproductive Health', color: '#EC4899' },
];

// Helper to determine text contrast
export function getContrastTextColor(hexColor?: string): string {
  if (!hexColor) return '#0B2253';
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  // Perceptive luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#0B2253' : '#FFFFFF';
}

interface CategoryMultiSelectProps {
  selectedCategories: string[];
  onCategoriesChange: (names: string[], ids?: Id<"categories">[]) => void;
  selectedCategoryIds?: Id<"categories">[];
  label?: string;
  helperText?: string;
  maxSelect?: number;
  compact?: boolean;
}

export function CategoryMultiSelect({
  selectedCategories,
  onCategoriesChange,
  selectedCategoryIds = [],
  label = 'Categories',
  helperText = 'Select 1 or more categories that apply (multi-select):',
  maxSelect,
  compact = false,
}: CategoryMultiSelectProps) {
  const C = useColors();
  const dbCategories = useQuery((api as any).categories.listCategories, { activeOnly: true });

  const categoryList = (dbCategories && dbCategories.length > 0)
    ? dbCategories
    : FALLBACK_CATEGORIES.map((c, i) => ({
        _id: `fallback-${i}` as unknown as Id<"categories">,
        name: c.name,
        color: c.color,
        slug: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      }));

  const handleToggle = (catName: string, catId?: Id<"categories">) => {
    const isSelected = selectedCategories.some(
      (c) => c.toLowerCase() === catName.toLowerCase()
    );

    let newNames: string[];
    let newIds: Id<"categories">[] = [...selectedCategoryIds];

    if (isSelected) {
      newNames = selectedCategories.filter(
        (c) => c.toLowerCase() !== catName.toLowerCase()
      );
      if (catId) {
        newIds = newIds.filter((id) => id !== catId);
      }
    } else {
      if (maxSelect && selectedCategories.length >= maxSelect) {
        return; // reached limit
      }
      newNames = [...selectedCategories, catName];
      if (catId && !newIds.includes(catId)) {
        newIds.push(catId);
      }
    }

    onCategoriesChange(newNames, newIds);
  };

  return (
    <View style={styles.container}>
      {/* Header / Label */}
      <View style={styles.labelRow}>
        <View style={styles.labelTextGroup}>
          <Text style={[styles.label, { color: C.textPrimary }]}>{label}</Text>
          {selectedCategories.length > 0 && (
            <View style={[styles.badge, { backgroundColor: '#30D521' }]}>
              <Text style={styles.badgeText}>
                {selectedCategories.length} selected
              </Text>
            </View>
          )}
        </View>
        {dbCategories === undefined && (
          <ActivityIndicator size="small" color="#30D521" />
        )}
      </View>

      {helperText ? (
        <Text style={[styles.helperText, { color: C.textMuted }]}>
          {helperText}
        </Text>
      ) : null}

      {/* Chips Container */}
      <View style={[styles.chipsWrap, compact && styles.chipsWrapCompact]}>
        {categoryList.map((cat: any) => {
          const isSelected = selectedCategories.some(
            (c) => c.toLowerCase() === cat.name.toLowerCase()
          );
          const catColor = cat.color || '#30D521';
          const textColor = isSelected
            ? getContrastTextColor(catColor)
            : C.textSecondary;

          return (
            <TouchableOpacity
              key={cat._id || cat.name}
              style={[
                styles.chip,
                isSelected
                  ? {
                      backgroundColor: catColor,
                      borderColor: catColor,
                    }
                  : {
                      backgroundColor: C.isDark
                        ? 'rgba(255, 255, 255, 0.05)'
                        : 'rgba(0, 18, 51, 0.05)',
                      borderColor: C.borderSubtle,
                    },
              ]}
              onPress={() => handleToggle(cat.name, cat._id)}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: isSelected ? textColor : catColor,
                  },
                ]}
              />
              <Text
                style={[
                  styles.chipText,
                  {
                    color: textColor,
                    fontWeight: isSelected ? '700' : '500',
                  },
                ]}
              >
                {cat.name}
              </Text>
              {isSelected && (
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={textColor}
                  style={styles.checkIcon}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: spacing.space2,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  labelTextGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.radiusFull,
  },
  badgeText: {
    color: '#0B2253',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Roboto',
  },
  helperText: {
    fontSize: 12,
    marginBottom: 10,
    fontFamily: 'Roboto',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipsWrapCompact: {
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.radiusMD,
    borderWidth: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 7,
  },
  chipText: {
    fontSize: 13,
    fontFamily: 'Roboto',
  },
  checkIcon: {
    marginLeft: 6,
  },
});
