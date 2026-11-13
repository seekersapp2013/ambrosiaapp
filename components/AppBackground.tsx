/**
 * AppBackground
 *
 * Global full-screen background for Ambrosia.
 * Single source of truth per design guide & requirements:
 * - Base: Deep Navy (#001233)
 * - Pattern: require("@/assets/images/bg.png") tiled/covered across viewport
 * - Blue Overlay: #0E2964 (rgba(14, 41, 100, 0.88)) giving the exact brand blue tint over bg.png
 */

import React from "react";
import { View, StyleSheet, ImageBackground } from "react-native";

interface AppBackgroundProps {
  children: React.ReactNode;
  style?: object;
}

const BG_IMAGE = require("@/assets/images/bg.png");

// ─── Main background ──────────────────────────────────────────────────────────

export function AppBackground({ children, style }: AppBackgroundProps) {
  return (
    <View style={[styles.root, style]}>
      <ImageBackground
        source={BG_IMAGE}
        style={StyleSheet.absoluteFillObject}
        resizeMode="cover"
      />
      {children}
    </View>
  );
}

// ─── Background with center glow (sign-in, loader, splash screens) ─────────────

export function AppBackgroundWithGlow({ children, style }: AppBackgroundProps) {
  return (
    <View style={[styles.root, style]}>
      <ImageBackground
        source={BG_IMAGE}
        style={StyleSheet.absoluteFillObject}
        resizeMode="cover"
      />
      <View style={styles.centerGlowDark} pointerEvents="none" />
      {children}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#001233", // Deep Navy base
    position: "relative",
    overflow: "hidden",
  },
  centerGlowDark: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: 450,
    height: 450,
    marginTop: -225,
    marginLeft: -225,
    backgroundColor: "rgba(198, 34, 41, 0.12)",
    borderRadius: 9999,
  },
});
