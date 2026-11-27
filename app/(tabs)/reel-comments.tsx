/**
 * Reel Comments Screen
 * Route: /(tabs)/reel-comments?reelId=<id>
 *
 * Layout: AppBackground → full-width header → MobileCard (threaded list + input)
 */

import React, { useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, Redirect } from "expo-router";
import { useQuery, useMutation } from "convex/react";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { AppLoader } from "@/components/AppLoader";
import { MobileCard } from "@/components/MobileCard";
import { Colors } from "@/tokens/colors";
import { typeScale } from "@/tokens/typography";
import { spacing } from "@/tokens/spacing";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { ThreadedComments, type CommentRecord } from "@/components/comments/ThreadedComments";

// ─── Main screen ──────────────────────────────────────────────────────────────
function CommentsContent() {
  const { reelId } = useLocalSearchParams<{ reelId: string }>();
  const router = useRouter();
  const history = useNavigationHistory();

  const comments = useQuery(
    api.engagement.getReelComments,
    reelId ? { reelId: reelId as Id<"reels"> } : "skip"
  );
  const commentReel = useMutation(api.engagement.commentReel);

  const handleSubmitComment = useCallback(
    async (content: string, parentId?: Id<"comments">) => {
      if (!reelId) return;
      await commentReel({
        reelId: reelId as Id<"reels">,
        content,
        parentId,
      });
    },
    [reelId, commentReel]
  );

  return (
    <AppBackground style={styles.root}>
      <TopNav showBackButton={false} feedLabel="PULSE" />
      {/* ── Header — full width, outside card ──────────────────────────── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => history.goBack(router)}
          style={styles.backBtn}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>
          Comments
          {comments !== undefined && (
            <Text style={styles.headerCount}> ({comments.length})</Text>
          )}
        </Text>
        <View style={styles.headerRight} />
      </View>

      {/* ── Card: threaded list + input ────────────────────────────────── */}
      <MobileCard style={styles.card} containerStyle={styles.cardContainer}>
        <KeyboardAvoidingView
          style={styles.cardInner}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={0}
        >
          <ThreadedComments
            comments={comments as CommentRecord[] | undefined}
            onSubmitComment={handleSubmitComment}
          />
        </KeyboardAvoidingView>
      </MobileCard>
    </AppBackground>
  );
}

export default function ReelCommentsScreen() {
  return (
    <>
      <AuthLoading><AppLoader /></AuthLoading>
      <Unauthenticated><Redirect href="/" /></Unauthenticated>
      <Authenticated><CommentsContent /></Authenticated>
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1 },

  // Header — outside card, full width
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.screenPaddingH,
    paddingBottom: spacing.space3,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    backgroundColor: Colors.bgBase,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    ...typeScale.headingMD,
    color: Colors.textPrimary,
    textAlign: "center",
  },
  headerCount: {
    ...typeScale.bodyMD,
    color: Colors.textMuted,
  },
  headerRight: { width: 36 },

  // Card
  cardContainer: {
    flex: 1,
    paddingTop: 0,
    paddingBottom: 16,
  },
  card: {
    flex: 1,
    padding: 0,
  },
  cardInner: {
    flex: 1,
  },
});
