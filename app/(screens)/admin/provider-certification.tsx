import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AppBackground } from "@/components/AppBackground";
import { ScreenHeader } from "@/components/ui/ScreenHeader";

export default function ProviderCertificationAdminScreen() {
  const router = useRouter();
  const providers = useQuery(api.bookingSubscribers.listProvidersForCertification);
  const setProviderCertified = useMutation(api.bookingSubscribers.setProviderCertified);
  const certifyAll = useMutation(api.bookingSubscribers.certifyAllExistingProviders);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [certifyingAll, setCertifyingAll] = useState(false);

  const handleToggle = async (userId: Id<"users">, current: boolean, name: string) => {
    setBusyId(userId);
    try {
      await setProviderCertified({ userId, certified: !current });
      Alert.alert(
        "Updated",
        `${name} is now ${!current ? "Ambrosia Certified" : "Uncertified"}.`
      );
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to update certification.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCertifyAll = async () => {
    setCertifyingAll(true);
    try {
      const res = await certifyAll({});
      Alert.alert("Success", `Certified ${res.updated} provider(s) in the database.`);
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to certify all providers.");
    } finally {
      setCertifyingAll(false);
    }
  };

  return (
    <AppBackground>
      <ScreenHeader title="Provider Certification" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle} allowFontScaling={false}>
            Ambrosia Certified Verification
          </Text>
          <Text style={styles.bannerSub} allowFontScaling={false}>
            Only providers marked as Certified will display the green Ambrosia Certified badge on their profile and booking screens.
          </Text>
          <TouchableOpacity
            style={[styles.certifyAllBtn, certifyingAll && { opacity: 0.6 }]}
            onPress={handleCertifyAll}
            disabled={certifyingAll}
            activeOpacity={0.85}
          >
            <Ionicons name="checkmark-done-circle" size={18} color="#001233" />
            <Text style={styles.certifyAllText} allowFontScaling={false}>
              {certifyingAll ? "Certifying..." : "Certify All Current Providers"}
            </Text>
          </TouchableOpacity>
        </View>

        {providers === undefined ? (
          <ActivityIndicator color="#00E600" style={{ marginTop: 32 }} />
        ) : providers.length === 0 ? (
          <Text style={styles.emptyText} allowFontScaling={false}>
            No providers found.
          </Text>
        ) : (
          providers.map((p: any) => {
            const isBusy = busyId === p.userId;
            return (
              <View key={p._id} style={styles.card}>
                <View style={styles.cardInfo}>
                  <Text style={styles.name} allowFontScaling={false}>
                    {p.name}
                  </Text>
                  <Text style={styles.meta} allowFontScaling={false}>
                    {p.specialization} · {p.jobTitle}
                  </Text>
                  <Text style={styles.tierText} allowFontScaling={false}>
                    Tier: {String(p.tier || "sapphire").toUpperCase()} ({p.tierStars}★)
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.toggleBtn,
                    p.isCertified ? styles.certifiedBtn : styles.uncertifiedBtn,
                    isBusy && { opacity: 0.6 },
                  ]}
                  onPress={() => handleToggle(p.userId, p.isCertified, p.name)}
                  disabled={isBusy}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={p.isCertified ? "checkmark-circle" : "shield-outline"}
                    size={16}
                    color={p.isCertified ? "#001233" : "#FFFFFF"}
                  />
                  <Text
                    style={[
                      styles.toggleText,
                      { color: p.isCertified ? "#001233" : "#FFFFFF" },
                    ]}
                    allowFontScaling={false}
                  >
                    {isBusy ? "..." : p.isCertified ? "Certified" : "Certify"}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  content: { padding: 18, paddingBottom: 60, gap: 12 },
  banner: {
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "#559EFD",
    borderRadius: 14,
    padding: 16,
    marginBottom: 6,
  },
  bannerTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  bannerSub: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#CBD5E1",
    marginTop: 4,
    lineHeight: 17,
  },
  certifyAllBtn: {
    marginTop: 12,
    backgroundColor: "#30D521",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  certifyAllText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 13,
    fontWeight: "700",
    color: "#001233",
  },
  emptyText: {
    color: "#CBD5E1",
    textAlign: "center",
    marginTop: 30,
    fontSize: 14,
  },
  card: {
    backgroundColor: "#031240",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.55)",
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cardInfo: { flex: 1, gap: 3 },
  name: {
    fontFamily: "Roboto_700Bold",
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  meta: {
    fontFamily: "Roboto_400Regular",
    fontSize: 11.5,
    color: "#CBD5E1",
  },
  tierText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 11,
    color: "#FBBF24",
  },
  toggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  certifiedBtn: { backgroundColor: "#30D521" },
  uncertifiedBtn: { backgroundColor: "#0E2963", borderWidth: 1, borderColor: "#559EFD" },
  toggleText: { fontFamily: "Roboto_700Bold", fontSize: 12, fontWeight: "700" },
});
