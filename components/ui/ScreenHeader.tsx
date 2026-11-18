/**
 * Ambrosia Design System — Screen Header
 *
 * Implements the unified sub-screen header architecture across all internal screens:
 * - Renders `<TopNav showBackButton={false} />` at the top so the Ambrosia logo,
 *   Welcome greeting, centered electric-green section label (`FOR YOU`, `LEARN`,
 *   `CIRCLES`, `WALLET`, `BOOKING`, `NOTIFICATIONS`), and right utility icons
 *   remain consistent across the entire app.
 * - Directly below `TopNav`, renders the clean `← {Title}` back row (and optional
 *   `trailing` actions) aligned with the 460px max-width content column.
 * - Uses `history.goBack(router, backFallback)` when `onBack` is not provided so
 *   tapping back always returns to the actual previous screen.
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/tokens/spacing';
import { zIndex } from '@/tokens/zIndex';
import { TopNav } from '@/components/TopNav';
import { useNavigationHistory } from '@/context/NavigationHistoryContext';

interface ScreenHeaderProps {
  title?: string;
  onBack?: () => void;
  /** Fallback route used when history stack is empty and no onBack provided */
  backFallback?: string;
  trailing?: React.ReactNode;
  transparent?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Optional override for the centered electric green label in TopNav */
  feedLabel?: string;
}

export function ScreenHeader({
  title,
  onBack,
  backFallback,
  trailing,
  transparent = false,
  style,
  feedLabel,
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const history = useNavigationHistory();

  const handleBack = onBack ?? (() => history.goBack(router, backFallback));

  if (transparent) {
    return (
      <View
        style={[
          styles.transparentHeader,
          { paddingTop: Math.max(insets.top, 10) + 4, zIndex: zIndex.header },
          style,
        ]}
      >
        <View style={styles.subHeaderInner}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backRow}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            {title ? (
              <Text style={styles.subHeaderTitle} numberOfLines={1} allowFontScaling={false}>
                {title}
              </Text>
            ) : null}
          </TouchableOpacity>
          {trailing ? <View style={styles.trailingWrap}>{trailing}</View> : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, { zIndex: zIndex.header }, style]}>
      <TopNav showBackButton={false} feedLabel={feedLabel} />
      <View style={styles.subHeaderBar}>
        <View style={styles.subHeaderInner}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backRow}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            {title ? (
              <Text style={styles.subHeaderTitle} numberOfLines={1} allowFontScaling={false}>
                {title}
              </Text>
            ) : null}
          </TouchableOpacity>
          {trailing ? <View style={styles.trailingWrap}>{trailing}</View> : null}
        </View>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// WizardProgressBar — Phase 7
// ─────────────────────────────────────────────────────────────────────────────
interface ProgressBarProps {
  step: number;
  total: number;
  style?: StyleProp<ViewStyle>;
  /** Override the fill color (default: #2CE51A). */
  fillColor?: string;
  /** Override the track color (default: theme-aware subtle). */
  trackColor?: string;
}

export function WizardProgressBar({ step, total, style, fillColor, trackColor }: ProgressBarProps) {
  const C = useColors();
  const pct = Math.min(step / total, 1);

  const track = trackColor ?? (C.isDark ? 'rgba(85, 158, 253, 0.22)' : 'rgba(0,0,0,0.08)');
  const fill = fillColor ?? '#2CE51A';

  return (
    <View style={[styles.progressTrack, { backgroundColor: track }, style]}>
      <View style={[styles.progressFill, { width: `${pct * 100}%`, height: '100%', backgroundColor: fill }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: 'transparent',
    width: '100%',
  },
  subHeaderBar: {
    width: '100%',
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 10,
  },
  subHeaderInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    flexShrink: 1,
  },
  subHeaderTitle: {
    fontFamily: 'Roboto_500Medium',
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  trailingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  transparentHeader: {
    backgroundColor: 'transparent',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  // Progress bar
  progressTrack: {
    height: 4,
    borderRadius: 999,
    marginHorizontal: spacing.screenPaddingH,
    marginBottom: spacing.space6,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    borderRadius: 999,
  },
});
