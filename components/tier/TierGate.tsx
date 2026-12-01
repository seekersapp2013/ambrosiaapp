import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTierAccess } from "@/hooks/useTierAccess";
import { TIER_FEATURES } from "@/convex/tierPlansConstants";

interface TierGateProps {
  feature: string;
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}

export function TierGate({ feature, children, title, subtitle }: TierGateProps) {
  const router = useRouter();
  const { isLoading, hasFeature, currentTier } = useTierAccess();

  if (isLoading || hasFeature(feature)) {
    return <>{children}</>;
  }

  const featureDef = TIER_FEATURES.find((f) => f.key === feature);
  const featureName = title ?? featureDef?.label ?? "Premium Feature";
  const featureDesc =
    subtitle ??
    `Your current plan (${currentTier?.name ?? "Free"}) does not include ${featureName}. Upgrade your tier using your wallet balance to unlock it.`;

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="lock-closed" size={28} color="#00E600" />
        </View>
        <Text style={styles.title}>{featureName} Locked</Text>
        <Text style={styles.subtitle}>{featureDesc}</Text>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push("/(screens)/plans" as any)}
          style={styles.btnWrap}
        >
          <LinearGradient colors={["#D60A1D", "#7A000A"]} style={styles.btn}>
            <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            <Text style={styles.btnText}>View Tier Plans</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#011B45",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    padding: 24,
    alignItems: "center",
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(0, 230, 0, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(0, 230, 0, 0.3)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    color: "#FFFFFF",
    textAlign: "center",
  },
  subtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 13.5,
    color: "#D1D5DB",
    textAlign: "center",
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },
  btnWrap: {
    borderRadius: 12,
    overflow: "hidden",
    width: "100%",
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 20,
  },
  btnText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
});
