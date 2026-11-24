/**
 * Circle Chat — Pixel-perfect implementation matching design specification
 * Features:
 * - Ambrosia TopNav (CIRCLES) + Sub-header (Back arrow, My Circles & Discover Circles pills)
 * - Pinned Circle Info Banner (Royal Blue gradient with member count, visibility, category, practitioner)
 * - WhatsApp-style chat stream on Deep Navy + blue overlay pattern background
 * - Incoming messages (Midnight Navy #090A45 with avatar on left, sender name + timestamp)
 * - Outgoing/Doctor messages (Royal Blue #1F63BC with avatar on right, sender name + timestamp)
 * - Animated typing indicator ("tosin is typing...")
 * - Docked bottom input bar with circular attachment button, emoji toggle, mic, and send actions
 */

import React, { useState, useRef, useCallback, memo, useEffect, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  TextInput,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Image,
  StatusBar,
  ScrollView,
  Pressable,
  Dimensions,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useMutation } from "convex/react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AppBackground } from "@/components/AppBackground";
import { TopNav } from "@/components/TopNav";
import { useColors } from "@/hooks/useColors";
import { useNavigationHistory } from "@/context/NavigationHistoryContext";
import { useTabBarHeight } from "@/utils/useDeviceClass";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "🎉"];

function formatTimeLabel(ts: number): string {
  const d = new Date(ts);
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "pm" : "am";
  hours = hours % 12 || 12;
  return `${hours}.${minutes} ${ampm}`;
}

function getDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDateDivider(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const todayKey = getDateKey(now.getTime());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday.getTime());
  const key = getDateKey(ts);

  if (key === todayKey) return "today";
  if (key === yesterdayKey) return "yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

// ── Message Bubble Component ──────────────────────────────────────────────────
interface MessageBubbleProps {
  msg: any;
  isOwn: boolean;
  onLongPress: () => void;
  onReact: (emoji: string) => void;
  onImagePress: (uri: string) => void;
}

const MessageBubble = memo(({
  msg,
  isOwn,
  onLongPress,
  onReact,
  onImagePress,
}: MessageBubbleProps) => {
  const senderName = msg.sender?.name ?? msg.sender?.username ?? (isOwn ? "You" : "Member");
  const avatarUri = msg.sender?.avatar;
  const isImage = msg.messageType === "image" && msg.imageUrl;

  return (
    <View style={[styles.bubbleWrapper, isOwn ? styles.bubbleWrapperRight : styles.bubbleWrapperLeft]}>
      {/* ── Outer Row: Left Avatar (for incoming) ── */}
      {!isOwn && (
        <View style={styles.avatarLeftWrap}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.msgAvatar} />
          ) : (
            <View style={[styles.msgAvatar, styles.avatarFallback]}>
              <Ionicons name="person" size={14} color="#CBD5E1" />
            </View>
          )}
        </View>
      )}

      {/* ── Bubble Content Area ── */}
      <View style={[styles.bubbleContentArea, isOwn && styles.bubbleContentAreaRight]}>
        {/* Header: Sender Name + Timestamp */}
        <View style={[styles.bubbleHeaderRow, isOwn && styles.bubbleHeaderRowRight]}>
          <Text style={styles.senderNameText} numberOfLines={1}>
            {senderName}
          </Text>
          <Text style={styles.timestampText}>
            {formatTimeLabel(msg.createdAt)}
          </Text>
        </View>

        {/* Message Bubble Box */}
        <TouchableOpacity
          onLongPress={onLongPress}
          activeOpacity={0.88}
          style={[
            styles.bubbleBox,
            isOwn ? styles.bubbleBoxOutgoing : styles.bubbleBoxIncoming,
            isImage && styles.bubbleBoxImage,
          ]}
        >
          {isImage ? (
            <TouchableOpacity onPress={() => onImagePress(msg.imageUrl)} activeOpacity={0.9}>
              <Image source={{ uri: msg.imageUrl }} style={styles.messageImage} resizeMode="cover" />
            </TouchableOpacity>
          ) : (
            <Text style={styles.messageText}>
              {msg.content}
            </Text>
          )}

          {/* Reactions display */}
          {msg.reactions && msg.reactions.length > 0 && (
            <View style={[styles.reactionsRow, isOwn && styles.reactionsRowRight]}>
              {msg.reactions.map((r: any) => (
                <TouchableOpacity
                  key={r.emoji}
                  onPress={() => onReact(r.emoji)}
                  style={[styles.reactionPill, r.userReacted && styles.reactionPillActive]}
                  activeOpacity={0.7}
                >
                  <Text style={styles.reactionEmoji}>{r.emoji}</Text>
                  {r.count > 1 && <Text style={styles.reactionCount}>{r.count}</Text>}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Outer Row: Right Avatar (for outgoing) ── */}
      {isOwn && (
        <View style={styles.avatarRightWrap}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.msgAvatar} />
          ) : (
            <View style={[styles.msgAvatar, styles.avatarFallbackDoctor]}>
              <Ionicons name="medkit" size={13} color="#FFFFFF" />
            </View>
          )}
        </View>
      )}
    </View>
  );
});

// ── Screen Component ──────────────────────────────────────────────────────────
export default function CircleChatScreen() {
  const router = useRouter();
  const history = useNavigationHistory();
  const { circleId, initialQuestion } = useLocalSearchParams<{ circleId: string; initialQuestion?: string }>();
  const flatListRef = useRef<FlatList>(null);
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();

  const [messageText, setMessageText] = useState(initialQuestion ? String(initialQuestion) : "");
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const emojiAnim = useRef(new Animated.Value(0)).current;

  // Typing animation & per-circle typing presence refs
  const dot1Opacity = useRef(new Animated.Value(0.3)).current;
  const dot2Opacity = useRef(new Animated.Value(0.3)).current;
  const dot3Opacity = useRef(new Animated.Value(0.3)).current;
  const lastTypingSentAt = useRef<number>(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Convex Queries & Mutations
  const circle = useQuery(
    api.circles.getCircleById,
    circleId ? { circleId: circleId as Id<"circles"> } : "skip"
  ) as any;
  const rawMessages = useQuery(
    api.circleMessages.getMessages,
    circleId ? { circleId: circleId as Id<"circles">, limit: 100 } : "skip"
  );
  const typingUsers = useQuery(
    api.circleMessages.getTypingUsers,
    circleId ? { circleId: circleId as Id<"circles"> } : "skip"
  );
  const viewer = useQuery(api.users.viewer) as any;

  const sendMessage = useMutation(api.circleMessages.sendMessage);
  const deleteMsg = useMutation(api.circleMessages.deleteMessage);
  const addReaction = useMutation(api.circleMessages.addReaction);
  const setTyping = useMutation(api.circleMessages.setTyping);
  const generateUpload = useMutation(api.files.generateUploadUrl);

  const hasTypingUsers = Boolean(typingUsers && typingUsers.length > 0);

  useEffect(() => {
    if (!hasTypingUsers) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(dot1Opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(dot2Opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(dot3Opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(dot1Opacity, { toValue: 0.3, duration: 250, useNativeDriver: true }),
        Animated.timing(dot2Opacity, { toValue: 0.3, duration: 250, useNativeDriver: true }),
        Animated.timing(dot3Opacity, { toValue: 0.3, duration: 250, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [hasTypingUsers, dot1Opacity, dot2Opacity, dot3Opacity]);

  // Clear typing indicator when leaving or switching circles
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (circleId) {
        setTyping({ circleId: circleId as Id<"circles">, isTyping: false }).catch(() => {});
      }
    };
  }, [circleId, setTyping]);

  const handleTextChange = (text: string) => {
    setMessageText(text);
    if (!circleId) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (text.trim().length > 0) {
      const now = Date.now();
      if (now - lastTypingSentAt.current > 2500) {
        lastTypingSentAt.current = now;
        setTyping({ circleId: circleId as Id<"circles">, isTyping: true }).catch(() => {});
      }
      typingTimeoutRef.current = setTimeout(() => {
        lastTypingSentAt.current = 0;
        setTyping({ circleId: circleId as Id<"circles">, isTyping: false }).catch(() => {});
      }, 4000);
    } else {
      lastTypingSentAt.current = 0;
      setTyping({ circleId: circleId as Id<"circles">, isTyping: false }).catch(() => {});
    }
  };

  const currentUserId = viewer?._id ?? (circle?.membership as any)?.userId;
  const isAdmin = ["CREATOR", "ADMIN", "MODERATOR"].includes(circle?.membership?.role ?? "");

  // Author attribution for Circle Banner (purely dynamic)
  const creatorJob = circle?.creator?.jobTitle || circle?.creator?.specialization;
  const creatorName = circle?.creator?.name || circle?.creator?.username;
  const authorDisplay = creatorJob && creatorName
    ? `${creatorJob} ${creatorName}`
    : creatorName || circle?.subtitle || "";

  // Emoji bar toggle
  const toggleEmojiBar = () => {
    const toVal = showEmojiBar ? 0 : 50;
    setShowEmojiBar(!showEmojiBar);
    Animated.spring(emojiAnim, { toValue: toVal, useNativeDriver: false, friction: 9 }).start();
  };

  // Image upload
  const handleImagePick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]) return;

      setIsUploading(true);
      const asset = result.assets[0];
      const uploadUrl = await generateUpload();
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const uploadResult = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": asset.mimeType ?? "image/jpeg" },
        body: blob,
      });
      const { storageId } = await uploadResult.json();

      await sendMessage({
        circleId: circleId as Id<"circles">,
        messageType: "image",
        content: storageId,
      });

      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      Alert.alert("Upload Failed", err?.message ?? "Could not upload image.");
    } finally {
      setIsUploading(false);
    }
  };

  // Send message
  const handleSend = async () => {
    const text = messageText.trim();
    if (!text || !circleId) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    lastTypingSentAt.current = 0;

    setIsSending(true);
    setMessageText("");
    try {
      await sendMessage({
        circleId: circleId as Id<"circles">,
        messageType: "text",
        content: text,
      });
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to send message.");
      setMessageText(text);
    } finally {
      setIsSending(false);
    }
  };

  // Long press options
  const handleLongPress = useCallback((msg: any, isOwn: boolean) => {
    const opts: any[] = [];
    if (isOwn || isAdmin) {
      opts.push({
        text: "Delete Message",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteMsg({ messageId: msg._id as Id<"circleMessages"> });
          } catch {}
        },
      });
    }
    opts.push({ text: "Cancel", style: "cancel" });
    Alert.alert("Message Options", undefined as any, opts);
  }, [isAdmin, deleteMsg]);

  // Reaction handler
  const handleReact = useCallback(async (msgId: string, emoji: string) => {
    try {
      await addReaction({ messageId: msgId as Id<"circleMessages">, emoji });
    } catch {}
  }, [addReaction]);

  // Build dynamic message stream with date dividers
  const displayList = useMemo(() => {
    if (!rawMessages || rawMessages.length === 0) return [];
    const items: any[] = [];
    let lastDateKey = "";
    for (const msg of rawMessages) {
      const key = getDateKey(msg.createdAt);
      if (key !== lastDateKey) {
        lastDateKey = key;
        items.push({
          _id: `date-${key}`,
          _isDateDivider: true,
          label: formatDateDivider(msg.createdAt),
        });
      }
      items.push(msg);
    }
    return items;
  }, [rawMessages]);

  const typingLabel = useMemo(() => {
    if (!typingUsers || typingUsers.length === 0) return "";
    if (typingUsers.length === 1) return `${typingUsers[0]} is typing...`;
    if (typingUsers.length === 2) return `${typingUsers[0]} and ${typingUsers[1]} are typing...`;
    return `${typingUsers[0]} and ${typingUsers.length - 1} others are typing...`;
  }, [typingUsers]);

  const renderItem = useCallback(({ item }: { item: any }) => {
    if (item._isDateDivider) {
      return (
        <View style={styles.dateDividerWrap}>
          <View style={styles.dateDividerPill}>
            <Text style={styles.dateDividerText}>{item.label}</Text>
          </View>
        </View>
      );
    }

    const isOwn = item.isOwn !== undefined
      ? item.isOwn
      : (item.senderId === currentUserId || item.sender?.id === currentUserId);

    return (
      <MessageBubble
        msg={item}
        isOwn={Boolean(isOwn)}
        onLongPress={() => handleLongPress(item, Boolean(isOwn))}
        onReact={(emoji) => handleReact(item._id, emoji)}
        onImagePress={(uri) => setFullscreenImage(uri)}
      />
    );
  }, [currentUserId, handleLongPress, handleReact]);

  const handleOpenConsultationContent = () => {
    const content = circle?.consultationContent;
    if (!content) return;
    if (content.type === "article") {
      router.push({ pathname: "/(tabs)/article-viewer", params: { articleId: content.id } } as any);
    } else if (content.type === "reel") {
      router.push({ pathname: "/(tabs)/reel-viewer", params: { reelId: content.id } } as any);
    } else if (content.type === "course") {
      router.push({ pathname: "/(tabs)/course-viewer", params: { courseId: content.id } } as any);
    } else if (content.type === "provider") {
      router.push({ pathname: "/(tabs)/profile", params: { userId: content.id } } as any);
    }
  };

  const handleOpenReferralDetail = () => {
    const refId = circle?.referralInfo?.id || circle?.referralId;
    if (!refId) return;
    router.push({ pathname: "/(tabs)/booking/referral-detail", params: { referralId: refId } } as any);
  };

  return (
    <AppBackground>
      <StatusBar barStyle="light-content" />

      {/* ── Exact #0E224D Blue Overlay over medical pattern background ── */}
      <View style={styles.chatBlueOverlay} pointerEvents="none" />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
      >
        {/* ── 1. TopNav Architecture (CIRCLES / CONSULTATION) ── */}
        <TopNav
          variant="feed"
          feedLabel={circle?.isConsultationCircle ? "CONSULTATION" : "CIRCLES"}
          showBackButton={false}
        />

        {/* ── 2. Sub-Header (Back Arrow + Navigation Pills) ── */}
        <View style={styles.subHeader}>
          <TouchableOpacity
            style={styles.subHeaderBackBtn}
            onPress={() =>
              history.goBack(
                router,
                circle?.isConsultationCircle ? "/(tabs)/consultations" : "/(tabs)/circle"
              )
            }
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.subHeaderPills}>
            {circle?.isConsultationCircle ? (
              <TouchableOpacity
                style={styles.myCirclesPill}
                onPress={() => router.push("/(tabs)/consultations" as any)}
                activeOpacity={0.85}
              >
                <Text style={styles.myCirclesPillText}>All Consultations</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.myCirclesPill}
                  onPress={() => router.push({ pathname: "/(tabs)/circle", params: { initialView: "my-circles" } } as any)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.myCirclesPillText}>My Circles</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.discoverCirclesPill}
                  onPress={() => router.push({ pathname: "/(tabs)/circle", params: { initialView: "discover-categories" } } as any)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.discoverCirclesPillText}>Discover Circles</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        {/* ── 3. Pinned Circle Info Banner ── */}
        <TouchableOpacity
          style={styles.circleBanner}
          activeOpacity={circle?.isConsultationCircle ? 1 : 0.88}
          disabled={Boolean(circle?.isConsultationCircle)}
          onPress={() => router.push({ pathname: "/(tabs)/circle-detail", params: { circleId } } as any)}
        >
          <LinearGradient
            colors={["#1B58D0", "#0D2E84"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.bannerGradient}
          >
            {/* Left avatar badge */}
            <View style={styles.bannerAvatarWrap}>
              {circle?.coverImage ? (
                <Image source={{ uri: circle.coverImage }} style={styles.bannerAvatarImg} resizeMode="cover" />
              ) : (
                <Ionicons name="happy" size={22} color="#0B2253" />
              )}
            </View>

            {/* Right info details */}
            <View style={styles.bannerInfo}>
              <Text style={styles.bannerTitle} numberOfLines={1}>
                {circle?.name ?? "Circle"}
              </Text>

              <View style={styles.bannerMetaRow}>
                <View style={styles.bannerMetaItem}>
                  <Ionicons name="people" size={10} color="#CBD5E1" />
                  <Text style={styles.bannerMetaText}>{circle?.currentMembers ?? 0} members</Text>
                </View>

                <View style={styles.bannerMetaItem}>
                  <Ionicons name="globe-outline" size={10} color="#CBD5E1" />
                  <Text style={styles.bannerMetaText}>{circle?.type === "PRIVATE" ? "Private" : "Public"}</Text>
                </View>

                {circle?.category ? (
                  <View style={styles.bannerMetaItem}>
                    <Ionicons name="medkit-outline" size={10} color="#CBD5E1" />
                    <Text style={styles.bannerMetaText}>{circle.category}</Text>
                  </View>
                ) : null}

                {authorDisplay ? (
                  <Text style={styles.bannerCreatorText} numberOfLines={1}>
                    {authorDisplay}
                  </Text>
                ) : null}
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* ── 3b. Ask Feature Triggering Content / Provider Profile Card ── */}
        {circle?.consultationContent && (
          <TouchableOpacity
            style={styles.contextBanner}
            onPress={handleOpenConsultationContent}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`View ${circle.consultationContent.type === "provider" ? "provider profile" : circle.consultationContent.type}: ${circle.consultationContent.title}`}
          >
            <View
              style={[
                styles.contextThumbWrap,
                circle.consultationContent.type === "provider" && { borderRadius: 20 },
              ]}
            >
              {circle.consultationContent.coverImage ? (
                <Image
                  source={{ uri: circle.consultationContent.coverImage }}
                  style={[
                    styles.contextThumbImg,
                    circle.consultationContent.type === "provider" && { borderRadius: 20 },
                  ]}
                  resizeMode="cover"
                />
              ) : (
                <Ionicons
                  name={
                    circle.consultationContent.type === "provider"
                      ? "person-circle-outline"
                      : circle.consultationContent.type === "reel"
                      ? "play-circle-outline"
                      : circle.consultationContent.type === "course"
                      ? "school-outline"
                      : "document-text-outline"
                  }
                  size={18}
                  color="#559EFD"
                />
              )}
            </View>
            <View style={styles.contextInfo}>
              <Text style={styles.contextLabel}>
                {circle.consultationContent.type === "provider"
                  ? "ASKED FROM · PROVIDER PROFILE"
                  : `ASKED ABOUT · ${circle.consultationContent.type === "reel" ? "PULSE" : circle.consultationContent.type.toUpperCase()}`}
              </Text>
              <Text style={styles.contextTitle} numberOfLines={1}>
                {circle.consultationContent.title}
                {circle.consultationContent.subtitle ? ` · ${circle.consultationContent.subtitle}` : ""}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#93C5FD" />
          </TouchableOpacity>
        )}

        {/* ── 3c. Referral Care Circle Context Card ── */}
        {circle?.isReferralCircle && circle?.referralInfo && (
          <TouchableOpacity
            style={[styles.contextBanner, styles.referralContextBanner]}
            onPress={handleOpenReferralDetail}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`View referral: ${circle.referralInfo.title}`}
          >
            <View style={[styles.contextThumbWrap, styles.referralIconWrap]}>
              <Ionicons name="medical" size={18} color="#F59E0B" />
            </View>
            <View style={styles.contextInfo}>
              <Text style={[styles.contextLabel, styles.referralContextLabel]}>
                CARE REFERRAL · {circle.referralInfo.status}
              </Text>
              <Text style={styles.contextTitle} numberOfLines={1}>
                {circle.referralInfo.title}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#FCD34D" />
          </TouchableOpacity>
        )}

        {/* ── 5. Message Stream ── */}
        {rawMessages === undefined ? (
          <View style={styles.streamEmptyState}>
            <ActivityIndicator size="small" color="#559EFD" />
          </View>
        ) : displayList.length === 0 ? (
          <View style={styles.streamEmptyState}>
            <Ionicons name="chatbubbles-outline" size={34} color="rgba(147, 197, 253, 0.45)" />
            <Text style={styles.streamEmptyText}>No messages yet. Start the conversation!</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={displayList}
            renderItem={renderItem}
            keyExtractor={(item: any) => item._id}
            contentContainerStyle={styles.messagesListContent}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
            onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          />
        )}

        {/* ── 6. Animated Typing Indicator (ONLY when real user is typing in THIS circle) ── */}
        {hasTypingUsers && (
          <View style={styles.typingIndicatorRow}>
            <View style={styles.typingCapsule}>
              <Animated.View style={[styles.typingDotCircle, { opacity: dot1Opacity }]} />
              <Animated.View style={[styles.typingDotCircle, { opacity: dot2Opacity }]} />
              <Animated.View style={[styles.typingDotCircle, { opacity: dot3Opacity }]} />
            </View>
            <Text style={styles.typingText}>{typingLabel}</Text>
          </View>
        )}

        {/* ── 7. Quick Emoji Bar (Collapsible) ── */}
        <Animated.View style={[styles.emojiBar, { height: emojiAnim, overflow: "hidden" }]}>
          <View style={styles.emojiBarInner}>
            {QUICK_EMOJIS.map((e) => (
              <TouchableOpacity
                key={e}
                onPress={() => handleTextChange(messageText + e)}
                style={styles.emojiBtn}
              >
                <Text style={styles.emojiBtnText}>{e}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        {/* ── 8. Bottom Action Input Bar (Docked above Bottom Tab Bar) ── */}
        <View style={[styles.bottomBarContainer, { paddingBottom: tabBarHeight + insets.bottom + 8 }]}>
          {/* Attachment button */}
          <TouchableOpacity
            style={styles.attachBtn}
            onPress={handleImagePick}
            activeOpacity={0.8}
            disabled={isUploading}
            accessibilityRole="button"
            accessibilityLabel="Attach image"
          >
            {isUploading ? (
              <ActivityIndicator size="small" color="#071434" />
            ) : (
              <Ionicons name="attach" size={22} color="#071434" style={{ transform: [{ rotate: "45deg" }] }} />
            )}
          </TouchableOpacity>

          {/* Input pill (Text + Emoji icon only) */}
          <View style={styles.inputPill}>
            <TextInput
              style={styles.textInput}
              placeholder="type a message"
              placeholderTextColor="#6B7280"
              value={messageText}
              onChangeText={handleTextChange}
              multiline
              maxLength={2000}
            />

            <TouchableOpacity
              onPress={toggleEmojiBar}
              style={styles.inlineIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Toggle emoji picker"
            >
              <Ionicons name="happy-outline" size={22} color="#559EFD" />
            </TouchableOpacity>
          </View>

          {/* Outside right actions: Mic + Send */}
          <TouchableOpacity
            onPress={() => Alert.alert("Voice Notes", "Voice note recording is coming soon!")}
            style={styles.outsideActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Record voice note"
          >
            <Ionicons name="mic-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSend}
            disabled={!messageText.trim() || isSending}
            style={styles.outsideActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="paper-plane-outline" size={20} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* ── Fullscreen Image Preview Modal ── */}
      <Modal visible={!!fullscreenImage} transparent animationType="fade">
        <View style={styles.fullscreenModal}>
          <TouchableOpacity
            style={styles.fullscreenCloseBtn}
            onPress={() => setFullscreenImage(null)}
          >
            <Ionicons name="close" size={28} color="#FFFFFF" />
          </TouchableOpacity>
          {fullscreenImage && (
            <Image
              source={{ uri: fullscreenImage }}
              style={styles.fullscreenImg}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </AppBackground>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  chatBlueOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(14, 41, 100, 0.52)", // Brand blue overlay allowing medical bg.png pattern to show clearly
  },

  // ── Sub-header ─────────────────────────────────────────────────────────────
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  subHeaderBackBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  subHeaderPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  myCirclesPill: {
    backgroundColor: "#559EFD", // Sky Blue active pill
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  myCirclesPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  discoverCirclesPill: {
    backgroundColor: "#D00C0C", // Red discover pill
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  discoverCirclesPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },

  // ── Pinned Circle Info Banner ──────────────────────────────────────────────
  circleBanner: {
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 3,
  },
  bannerGradient: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  bannerAvatarWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  bannerAvatarImg: {
    width: "100%",
    height: "100%",
  },
  bannerInfo: {
    flex: 1,
    justifyContent: "center",
    gap: 2,
  },
  bannerTitle: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  bannerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "nowrap",
    gap: 5,
  },
  bannerMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2.5,
  },
  bannerMetaText: {
    color: "#CBD5E1",
    fontSize: 9,
  },
  bannerCreatorText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "600",
    marginLeft: 2,
    flexShrink: 1,
  },

  // ── Ask / Referral Context Cards ───────────────────────────────────────────
  contextBanner: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "rgba(13, 46, 132, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    gap: 10,
  },
  referralContextBanner: {
    backgroundColor: "rgba(120, 53, 15, 0.38)",
    borderColor: "rgba(245, 158, 11, 0.48)",
  },
  contextThumbWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "rgba(85, 158, 253, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  referralIconWrap: {
    backgroundColor: "rgba(245, 158, 11, 0.18)",
  },
  contextThumbImg: {
    width: "100%",
    height: "100%",
  },
  contextInfo: {
    flex: 1,
    gap: 1.5,
  },
  contextLabel: {
    color: "#93C5FD",
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  referralContextLabel: {
    color: "#FCD34D",
  },
  contextTitle: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "600",
  },

  // ── Empty / Loading Stream ─────────────────────────────────────────────────
  streamEmptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 8,
  },
  streamEmptyText: {
    color: "#93C5FD",
    fontSize: 12.5,
    textAlign: "center",
  },

  // ── Date Divider ───────────────────────────────────────────────────────────
  dateDividerWrap: {
    alignItems: "center",
    marginVertical: 6,
  },
  dateDividerPill: {
    backgroundColor: "#2155AC",
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 12,
  },
  dateDividerText: {
    color: "#E0E7FF",
    fontSize: 10.5,
    fontWeight: "600",
  },

  // ── Message Stream ─────────────────────────────────────────────────────────
  messagesListContent: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 10,
  },
  bubbleWrapper: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginVertical: 4,
    maxWidth: "100%",
  },
  bubbleWrapperLeft: {
    justifyContent: "flex-start",
  },
  bubbleWrapperRight: {
    justifyContent: "flex-end",
  },

  avatarLeftWrap: {
    width: 30,
    height: 30,
    marginTop: 2,
  },
  avatarRightWrap: {
    width: 30,
    height: 30,
    marginTop: 2,
  },
  msgAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  avatarFallback: {
    backgroundColor: "#1E293B",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackDoctor: {
    backgroundColor: "#0B3B8F",
    alignItems: "center",
    justifyContent: "center",
  },

  bubbleContentArea: {
    maxWidth: SCREEN_WIDTH * 0.76,
  },
  bubbleContentAreaRight: {
    alignItems: "flex-end",
  },
  bubbleHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 3,
  },
  bubbleHeaderRowRight: {
    justifyContent: "flex-end",
  },
  senderNameText: {
    color: "#8A9BB8",
    fontSize: 10.5,
    fontWeight: "600",
  },
  timestampText: {
    color: "#8A9BB8",
    fontSize: 10.5,
  },

  // Bubbles
  bubbleBox: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleBoxIncoming: {
    backgroundColor: "#090A45", // Midnight navy incoming bubble
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.15)",
  },
  bubbleBoxOutgoing: {
    backgroundColor: "#1F63BC", // Vibrant royal blue outgoing bubble
  },
  bubbleBoxImage: {
    padding: 3,
    borderRadius: 12,
  },
  messageText: {
    color: "#FFFFFF",
    fontSize: 12,
    lineHeight: 16.5,
  },
  messageImage: {
    width: 200,
    height: 150,
    borderRadius: 10,
  },

  // Reactions
  reactionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 5,
  },
  reactionsRowRight: {
    justifyContent: "flex-end",
  },
  reactionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  reactionPillActive: {
    backgroundColor: "rgba(85, 158, 253, 0.35)",
  },
  reactionEmoji: {
    fontSize: 10,
  },
  reactionCount: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "600",
  },

  // ── Typing Indicator ───────────────────────────────────────────────────────
  typingIndicatorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  typingCapsule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#0C1B44",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  typingDotCircle: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#FFFFFF",
  },
  typingText: {
    color: "#94A3B8",
    fontSize: 11,
  },

  // ── Emoji Bar ──────────────────────────────────────────────────────────────
  emojiBar: {
    backgroundColor: "rgba(7, 20, 52, 0.95)",
    borderTopWidth: 1,
    borderTopColor: "rgba(85, 158, 253, 0.2)",
  },
  emojiBarInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  emojiBtn: {
    padding: 6,
  },
  emojiBtnText: {
    fontSize: 20,
  },

  // ── Bottom Docked Bar ──────────────────────────────────────────────────────
  bottomBarContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  attachBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#559EFD", // Sky blue circular attachment button
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  inputPill: {
    flex: 1,
    height: 42,
    backgroundColor: "#09173A", // Dark navy input pill
    borderRadius: 21,
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.28)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  textInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 12.5,
    paddingVertical: 0,
    marginRight: 6,
  },
  inlineIconBtn: {
    paddingHorizontal: 2,
    paddingVertical: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  outsideActionBtn: {
    paddingHorizontal: 4,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },

  // Fullscreen modal
  fullscreenModal: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.95)",
    justifyContent: "center",
    alignItems: "center",
  },
  fullscreenCloseBtn: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  fullscreenImg: {
    width: "100%",
    height: "85%",
  },
});
