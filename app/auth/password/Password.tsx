/**
 * Password — Sign-in entry point (v2 "Navy Health").
 *
 * Sign-in mode uses loginbg1.png as a full-bleed background image
 * (logo + doctor photo baked in) with Email + Password + "Sign in" CTA
 * floating on top. The form sits in the lower portion over navy.
 *
 * Sign-up mode (role selector → wizard) provides its own full-screen
 * chrome, so render it directly.
 */

import React, { useState } from "react";
import {
  View,
  Image,
  ImageBackground,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SignInWithPassword } from "./SignInWithPassword";
import { spacing } from "@/tokens/spacing";

const LOGIN_BG = require("@/assets/images/loginbg1.png");
const RED_LOGO = require("@/assets/images/logo.png");
const LOGO_ASPECT = 0.62;

export function Password() {
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // Responsive logo sizing matching Figma and KYC wizard
  const logoWidth = Math.min(Math.max(width * 0.42, 140), 180);

  // Sign-up (role selector + wizard) provides its own full-screen chrome.
  if (flow === "signUp") {
    return <SignInWithPassword flow={flow} onFlowChange={setFlow} />;
  }

  return (
    <ImageBackground
      source={LOGIN_BG}
      style={styles.bg}
      resizeMode="cover"
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + spacing.space12 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Spacer pushing logo to the lower-left edge of the doctor photo */}
          <View style={[styles.heroArea, { paddingTop: Math.max(height * 0.26, 170) }]}>
            <Image
              source={RED_LOGO}
              style={{ width: logoWidth, height: logoWidth * LOGO_ASPECT }}
              resizeMode="contain"
              accessibilityLabel="Ambrosia — Your Trusted Health Ecosystem"
            />
          </View>

          {/* Form area */}
          <View style={styles.formArea}>
            <SignInWithPassword flow={flow} onFlowChange={setFlow} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#001233",
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  heroArea: {
    paddingHorizontal: spacing.space4,
    marginBottom: 8,
  },
  formArea: {
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space2,
  },
});
