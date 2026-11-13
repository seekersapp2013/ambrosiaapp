import { useAuthActions } from "@convex-dev/auth/react";
import { useToastController } from "@tamagui/toast";
import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { SignUpWizard } from "./SignUpWizard";
import { SignUpRoleSelector } from "./SignUpRoleSelector";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { makeRedirectUri } from "expo-auth-session";
import { openAuthSessionAsync } from "expo-web-browser";
import { AppInput, PasswordInput } from "@/components/ui/Input";
import { fontFamily } from "@/tokens/typography";

const redirectTo = makeRedirectUri();

export function SignInWithPassword({
  provider,
  handleSent,
  handlePasswordReset,
  flow: externalFlow,
  onFlowChange,
}: {
  provider?: string;
  handleSent?: (email: string) => void;
  handlePasswordReset?: () => void;
  flow?: "signIn" | "signUp";
  onFlowChange?: (flow: "signIn" | "signUp") => void;
}) {
  const { signIn } = useAuthActions();
  const [signupRole, setSignupRole] = useState<'user' | 'provider' | null>(null);

  const flow = externalFlow ?? "signIn";
  const setFlow = (newFlow: "signIn" | "signUp") => {
    if (newFlow === "signIn") {
      setSignupRole(null);
    }
    onFlowChange?.(newFlow);
  };

  const toast = useToastController();
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = () => {
    if (!email.trim() || !password) {
      toast.show("Please enter both email and password");
      return;
    }
    setSubmitting(true);
    signIn(provider ?? "password", { email: email.trim(), password, flow: "signIn" })
      .then(() => handleSent?.(email.trim()))
      .catch((error) => {
        console.error(error);
        toast.show("Could not sign in, did you mean to sign up?");
        setSubmitting(false);
      });
  };

  const handleGoogleSignIn = async () => {
    try {
      setGoogleSubmitting(true);
      const { redirect } = await signIn("google", {
        redirectTo,
      });
      if (Platform.OS === "web") {
        return;
      }
      const result = await openAuthSessionAsync(redirect!.toString(), redirectTo);
      if (result.type === "success") {
        const { url } = result;
        const code = new URL(url).searchParams.get("code")!;
        await signIn("google", { code });
      }
    } catch (err) {
      console.error("Google sign in error:", err);
      toast.show("Google sign in failed");
    } finally {
      setGoogleSubmitting(false);
    }
  };

  if (flow === "signUp") {
    if (!signupRole) {
      return (
        <SignUpRoleSelector
          onSelectRole={(role) => setSignupRole(role)}
          onBackToSignIn={() => setFlow("signIn")}
        />
      );
    }

    return (
      <SignUpWizard
        provider={provider}
        role={signupRole}
        handleSent={handleSent}
        onBackToSignIn={() => setSignupRole(null)}
      />
    );
  }

  return (
    <View style={styles.form}>
      {/* Email */}
      <AppInput
        label="Email"
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        autoComplete="email"
        autoCapitalize="none"
        keyboardType="email-address"
        accessibilityLabel="Email input"
      />

      {/* Password */}
      <PasswordInput
        label="Password"
        placeholder="••••••••"
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        accessibilityLabel="Password input"
      />

      {handlePasswordReset && (
        <TouchableOpacity
          onPress={handlePasswordReset}
          style={styles.forgotWrap}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Forgot password"
        >
          <Text style={styles.forgot} allowFontScaling={false}>
            Forgot password?
          </Text>
        </TouchableOpacity>
      )}

      {/* Sign in CTA */}
      <TouchableOpacity
        onPress={handleSubmit}
        disabled={submitting || googleSubmitting}
        activeOpacity={0.88}
        style={styles.ctaWrap}
        accessibilityRole="button"
        accessibilityLabel="Sign in"
      >
        <LinearGradient
          colors={["#D00C0C", "#8B0000"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.ctaBtn}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText} allowFontScaling={false}>
              Sign in
            </Text>
          )}
        </LinearGradient>
      </TouchableOpacity>

      {/* Divider (Commented out per request) */}
      {/*
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText} allowFontScaling={false}>
          OR
        </Text>
        <View style={styles.dividerLine} />
      </View>
      */}

      {/* Continue with Google (Commented out per request) */}
      {/*
      <TouchableOpacity
        onPress={handleGoogleSignIn}
        disabled={submitting || googleSubmitting}
        activeOpacity={0.88}
        style={styles.googleWrap}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
      >
        <LinearGradient
          colors={["#FFFFFF", "#D3D9E2", "#B8C2CE"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.googleBtn}
        >
          {googleSubmitting ? (
            <ActivityIndicator size="small" color="#001233" />
          ) : (
            <>
              <Ionicons name="logo-google" size={18} color="#001233" />
              <Text style={styles.googleText} allowFontScaling={false}>
                Continue with Google
              </Text>
            </>
          )}
        </LinearGradient>
      </TouchableOpacity>
      */}

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText} allowFontScaling={false}>
          Don&apos;t have an account?{" "}
        </Text>
        <TouchableOpacity
          onPress={() => setFlow("signUp")}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Sign up"
        >
          <Text style={styles.footerLink} allowFontScaling={false}>
            Sign up
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    width: "100%",
  },
  forgotWrap: {
    alignItems: "flex-end",
    marginTop: -8,
    marginBottom: 20,
  },
  forgot: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    fontWeight: "600",
    color: "#D00C0C",
  },
  ctaWrap: {
    width: "100%",
    marginBottom: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  ctaBtn: {
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  ctaText: {
    color: "#FFFFFF",
    fontFamily: fontFamily.bold,
    fontSize: 16,
    fontWeight: "700",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 14,
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  dividerText: {
    color: "rgba(255, 255, 255, 0.6)",
    fontSize: 13,
    fontFamily: fontFamily.medium,
    fontWeight: "600",
  },
  googleWrap: {
    width: "100%",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  googleBtn: {
    height: 48,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 20,
  },
  googleText: {
    color: "#001233",
    fontFamily: fontFamily.medium,
    fontSize: 15,
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 12,
  },
  footerText: {
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: "#FFFFFF",
  },
  footerLink: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: "700",
    color: "#D00C0C",
  },
});
