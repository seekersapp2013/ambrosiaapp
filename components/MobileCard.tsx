/**
 * MobileCard (Retired)
 *
 * MobileCard has been retired per project requirements.
 * This component now functions as a transparent pass-through container
 * without card borders, max-width clamping, shadows, or background wrappers.
 */

import React from "react";
import { View, StyleProp, ViewStyle } from "react-native";

export const MOBILE_CARD_ENABLED = false;
export const CARD_MAX_WIDTH = 500;
export const CARD_PADDING_H = 16;

export function useCardInsets(): { left: number; right: number } {
  return { left: 0, right: 0 };
}

interface MobileCardProps {
  children: React.ReactNode;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}

export function MobileCard({
  children,
  style,
  containerStyle,
}: MobileCardProps) {
  return (
    <View style={[{ width: "100%", flex: 1 }, containerStyle, style]}>
      {children}
    </View>
  );
}
