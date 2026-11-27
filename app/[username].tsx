import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AppBackground } from "@/components/AppBackground";
import { AppLoader } from "@/components/AppLoader";
import { TopNav } from "@/components/TopNav";
import { ProviderProfileView } from "@/components/provider/ProviderProfileView";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";

export default function ProviderProfileByUsernameScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const { username } = useLocalSearchParams<{ username: string }>();

  const handleBack = () => history.goBack(router, "/(tabs)/for-you");

  const profile = useQuery(api.profiles.getProfileByUsername, {
    username: username || "",
  });

  if (profile === undefined) {
    return <AppLoader />;
  }

  if (!profile) {
    return (
      <AppBackground style={styles.container}>
        <TopNav showBackButton onBack={handleBack} feedLabel="PROVIDER" />
        <View style={styles.emptyWrap}>
          <Ionicons name="person-remove-outline" size={48} color="#F59E0B" />
          <Text style={styles.errorTitle} allowFontScaling={false}>
            Profile Not Found
          </Text>
          <Text style={styles.errorSub} allowFontScaling={false}>
            The username @{username} does not exist or is not registered on Ambrosia.
          </Text>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleBack}
            activeOpacity={0.85}
          >
            <Text style={styles.backBtnText} allowFontScaling={false}>
              Go Back
            </Text>
          </TouchableOpacity>
        </View>
      </AppBackground>
    );
  }

  return (
    <ProviderProfileView
      userId={profile.userId}
      feedLabel="PROVIDER"
      onBack={handleBack}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 10,
  },
  errorTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 6,
  },
  errorSub: {
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#B4C2D9",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 320,
  },
  backBtn: {
    marginTop: 12,
    backgroundColor: "#0B3B8F",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.55)",
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backBtnText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
