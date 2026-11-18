import { ScrollView, KeyboardAvoidingView, Platform, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import LinkBank from "@/components/wallet/LinkBank";
import { spacing } from "@/tokens/spacing";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";

export default function ManageBankAccountsScreen() {
  const router = useRouter();
  const history = useNavigationHistory();

  return (
    <AppBackground style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TopNav showBackButton={false} feedLabel="WALLET" />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.pad}>
            <TouchableOpacity
              style={styles.backRow}
              onPress={() => history.goBack(router, "/(tabs)/withdraw")}
              activeOpacity={0.8}
              accessibilityLabel="Go back"
              accessibilityRole="button"
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
              <Text style={styles.backText}>Manage Bank Accounts</Text>
            </TouchableOpacity>

            <View style={styles.panel}>
              <LinkBank />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.scrollBottomPadding,
  },
  pad: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    paddingHorizontal: 18,
    gap: 14,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  backText: {
    color: "#FFFFFF",
    fontFamily: "Roboto_500Medium",
    fontSize: 15,
    fontWeight: "600",
  },
  panel: {
    backgroundColor: "rgba(10,30,80,0.55)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#559EFD",
    padding: 16,
  },
});
