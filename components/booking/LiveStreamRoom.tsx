/**
 * LiveStreamRoom
 * Full-screen video session powered by @livekit/react-native (and web bridge).
 *
 * Key architecture:
 *   1. Clean vertical flex column:
 *      - Top Bar (Safe-area aware, Navy Health theme)
 *      - Main Video Stage (flex: 1 — never overlapped by top bar or bottom controls!)
 *      - Bottom Controls Bar (Safe-area aware, Navy Health theme)
 *   2. Stage Modes:
 *      - Event Mode (`isEvent = true`): Shows the Broadcaster (Provider) full-screen
 *        to ALL participants (and shows the broadcaster their own live feed full-screen),
 *        with co-participants in a clean strip or optional grid view.
 *      - Multi-Participant Live Stream (`isEvent = false`, 2+ participants):
 *        Default `grid` layout shows ALL participants simultaneously (50/50 split for 2,
 *        2x2 grid for 3-4, 2-column grid for 5+). Users can also toggle `spotlight` mode.
 *      - Solo / Waiting (`remoteParticipants.length === 0`):
 *        Shows the local participant's live camera full-screen in the main stage with a
 *        floating "You are live • Waiting for others to join…" pill.
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Animated,
  FlatList,
  Alert,
  ActivityIndicator,
  Platform,
  PermissionsAndroid,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  LiveKitRoom as Room,
  VideoView,
  AudioSession,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useParticipantTracks,
  useRoomContext,
} from "@livekit/react-native";
import {
  ConnectionState,
  ParticipantEvent,
  Track,
} from "livekit-client";
import { useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { LiveStreamControls } from "./LiveStreamControls";
import { LiveStreamChat } from "./LiveStreamChat";
import { ParticipantGrid, type ParticipantInfo } from "./ParticipantGrid";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface LiveStreamRoomProps {
  token: string;
  wsUrl: string;
  roomName: string;
  bookingId: string;
  isProvider: boolean;
  /** True when this session is a 1-to-many Event broadcast */
  isEvent?: boolean;
  /** Provider's user ID so attendees can identify the broadcaster */
  providerId?: string;
  /** Display name of the provider/broadcaster */
  providerName?: string;
  /** Optional title of the session or event */
  sessionTitle?: string;
  /** Called when provider ends session for everyone OR session is detected as ended */
  onEnd: () => void;
  /** Called when client leaves (or provider goes on hold) — returns to join screen */
  onLeave: () => void;
}

// ─── Runtime permission helper for toggling camera / mic mid-call ─────────────
async function ensureDevicePermission(kind: "camera" | "microphone"): Promise<boolean> {
  if (Platform.OS === "android") {
    try {
      const perm =
        kind === "camera"
          ? PermissionsAndroid.PERMISSIONS.CAMERA
          : PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;

      const alreadyGranted = await PermissionsAndroid.check(perm);
      if (alreadyGranted) return true;

      const status = await PermissionsAndroid.request(perm);
      if (status === PermissionsAndroid.RESULTS.GRANTED) return true;

      Alert.alert(
        `${kind === "camera" ? "Camera" : "Microphone"} Permission Required`,
        `Please allow ${kind} access in your device settings to use live ${kind === "camera" ? "video" : "audio"}.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]
      );
      return false;
    } catch {
      return false;
    }
  }
  return true;
}

// ─── Parse participant metadata helper ────────────────────────────────────────
function parseParticipantMeta(participant: any): {
  isProvider?: boolean;
  role?: string;
  userId?: string;
} {
  try {
    if (!participant?.metadata) return {};
    return JSON.parse(participant.metadata);
  } catch {
    return {};
  }
}

// ─── LIVE pulsing dot ─────────────────────────────────────────────────────────
function LiveDot({ color = "#2CE51A" }: { color?: string }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.25, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);
  return (
    <Animated.View style={[styles.liveDot, { backgroundColor: color, opacity: pulse }]} />
  );
}

// ─── Engagement strip (docked inside stage on right) ──────────────────────────
function EngagementStrip({
  bookingId,
  onChatToggle,
  chatOpen,
}: {
  bookingId: string;
  onChatToggle: () => void;
  chatOpen: boolean;
}) {
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const likeStream = useMutation(api.engagement.likeStream);
  const bookmarkStream = useMutation(api.engagement.bookmarkStream);

  async function handleLike() {
    try {
      const result = await likeStream({ streamId: bookingId as any });
      setLiked(result.liked);
    } catch {
      setLiked((v) => !v);
    }
  }

  async function handleBookmark() {
    try {
      const result = await bookmarkStream({ streamId: bookingId as any });
      setBookmarked(result.bookmarked);
    } catch {
      setBookmarked((v) => !v);
    }
  }

  return (
    <View style={styles.engagementStrip}>
      <TouchableOpacity
        style={[styles.engBtn, liked && styles.engBtnLiked]}
        onPress={handleLike}
        accessibilityRole="button"
        accessibilityLabel={liked ? "Unlike stream" : "Like stream"}
      >
        <Ionicons
          name={liked ? "heart" : "heart-outline"}
          size={21}
          color={liked ? "#FF4D5E" : "#FFFFFF"}
        />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.engBtn, bookmarked && styles.engBtnBookmarked]}
        onPress={handleBookmark}
        accessibilityRole="button"
        accessibilityLabel={bookmarked ? "Remove bookmark" : "Bookmark stream"}
      >
        <Ionicons
          name={bookmarked ? "bookmark" : "bookmark-outline"}
          size={20}
          color={bookmarked ? "#2CE51A" : "#FFFFFF"}
        />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.engBtn, chatOpen && styles.engBtnActive]}
        onPress={onChatToggle}
        accessibilityRole="button"
        accessibilityLabel={chatOpen ? "Close chat" : "Open chat"}
      >
        <Ionicons
          name={chatOpen ? "chatbubble" : "chatbubble-outline"}
          size={20}
          color={chatOpen ? "#001233" : "#FFFFFF"}
        />
      </TouchableOpacity>
    </View>
  );
}

// ─── Shared Participant Tile Visual View ──────────────────────────────────────
function ParticipantTileView({
  videoTrack,
  isCameraActive,
  isMicActive,
  isSpeaking,
  displayName,
  isLocal,
  isBroadcaster = false,
  mirror = false,
  compact = false,
  zOrder = 0,
  onPress,
}: {
  videoTrack: any;
  isCameraActive: boolean;
  isMicActive: boolean;
  isSpeaking: boolean;
  displayName: string;
  isLocal: boolean;
  isBroadcaster?: boolean;
  mirror?: boolean;
  compact?: boolean;
  zOrder?: number;
  onPress?: () => void;
}) {
  const initial = (displayName || "P").charAt(0).toUpperCase();

  const tileBody = (
    <View
      style={[
        styles.participantTile,
        compact && styles.participantTileCompact,
        isSpeaking && styles.participantTileSpeaking,
        isBroadcaster && !isSpeaking && styles.participantTileBroadcaster,
      ]}
    >
      {isCameraActive && videoTrack ? (
        <VideoView
          style={StyleSheet.absoluteFillObject}
          videoTrack={videoTrack}
          objectFit="cover"
          mirror={mirror}
          zOrder={zOrder}
        />
      ) : (
        <View style={styles.tileFallback}>
          <View
            style={[
              styles.tileAvatarCircle,
              compact && styles.tileAvatarCircleCompact,
              isSpeaking && styles.tileAvatarSpeaking,
            ]}
          >
            <Text
              style={[
                styles.tileAvatarInitial,
                compact && styles.tileAvatarInitialCompact,
              ]}
              allowFontScaling={false}
            >
              {initial}
            </Text>
          </View>
          {!compact && (
            <>
              <Text style={styles.tileFallbackName} numberOfLines={1} allowFontScaling={false}>
                {displayName}
                {isLocal ? " (You)" : ""}
              </Text>
              <View style={styles.camOffPill}>
                <Ionicons name="videocam-off-outline" size={12} color="#93C5FD" />
                <Text style={styles.camOffPillText} allowFontScaling={false}>
                  Camera Off
                </Text>
              </View>
            </>
          )}
        </View>
      )}

      {/* Top-left role badge (Broadcaster / You) */}
      {isBroadcaster && (
        <View style={[styles.roleBadge, compact && styles.roleBadgeCompact]}>
          <Ionicons name="radio" size={compact ? 9 : 11} color="#001233" />
          <Text
            style={[styles.roleBadgeText, compact && styles.roleBadgeTextCompact]}
            allowFontScaling={false}
          >
            BROADCASTER
          </Text>
        </View>
      )}

      {/* Bottom name & mic bar */}
      <View style={[styles.tileFooterBar, compact && styles.tileFooterBarCompact]}>
        <View style={styles.tileNameWrap}>
          {isSpeaking && <View style={styles.speakingDot} />}
          <Text
            style={[styles.tileNameText, compact && styles.tileNameTextCompact]}
            numberOfLines={1}
            allowFontScaling={false}
          >
            {displayName}
            {isLocal ? " (You)" : ""}
          </Text>
        </View>

        <View
          style={[
            styles.micStatusPill,
            !isMicActive && styles.micStatusPillOff,
          ]}
        >
          <Ionicons
            name={isMicActive ? "mic" : "mic-off"}
            size={compact ? 10 : 12}
            color={isMicActive ? "#2CE51A" : "#FFFFFF"}
          />
        </View>
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        style={styles.tileTouchFill}
        onPress={onPress}
        activeOpacity={0.92}
        accessibilityRole="button"
        accessibilityLabel={`${displayName} video tile`}
      >
        {tileBody}
      </TouchableOpacity>
    );
  }

  return tileBody;
}

// ─── Local Participant Tile (uses useLocalParticipant directly) ───────────────
function LocalParticipantTile({
  participant,
  isBroadcaster = false,
  mirror = false,
  compact = false,
  zOrder = 0,
  overrideCameraOn,
  overrideMicOn,
  onPress,
}: {
  participant: any;
  isBroadcaster?: boolean;
  mirror?: boolean;
  compact?: boolean;
  zOrder?: number;
  overrideCameraOn?: boolean;
  overrideMicOn?: boolean;
  onPress?: () => void;
}) {
  const [, forceUpdate] = useState(0);
  const {
    cameraTrack: lkCameraPub,
    isCameraEnabled: lkCameraEnabled,
    isMicrophoneEnabled: lkMicEnabled,
  } = useLocalParticipant();

  useEffect(() => {
    if (!participant?.on) return;
    const trigger = () => forceUpdate((n) => n + 1);
    const events = [
      ParticipantEvent.LocalTrackPublished,
      ParticipantEvent.LocalTrackUnpublished,
      ParticipantEvent.TrackMuted,
      ParticipantEvent.TrackUnmuted,
      ParticipantEvent.IsSpeakingChanged,
    ];
    events.forEach((ev) => {
      try {
        participant.on(ev, trigger);
      } catch {}
    });
    return () => {
      events.forEach((ev) => {
        try {
          participant.off(ev, trigger);
        } catch {}
      });
    };
  }, [participant]);

  if (!participant) return null;

  const directCamPub = participant.getTrackPublication?.(Track.Source.Camera);
  const videoTrack =
    (lkCameraPub as any)?.videoTrack ??
    (lkCameraPub as any)?.track ??
    directCamPub?.videoTrack ??
    directCamPub?.track ??
    undefined;

  const camMuted = Boolean(
    (lkCameraPub as any)?.isMuted ?? directCamPub?.isMuted ?? false
  );

  const isCameraActive =
    overrideCameraOn !== undefined
      ? overrideCameraOn && !!videoTrack
      : Boolean(lkCameraEnabled ?? participant.isCameraEnabled ?? true) &&
        !camMuted &&
        !!videoTrack;

  const isMicActive =
    overrideMicOn !== undefined
      ? overrideMicOn
      : Boolean(lkMicEnabled ?? participant.isMicrophoneEnabled ?? false);

  const isSpeaking = Boolean(participant.isSpeaking && isMicActive);
  const displayName = participant.name || "You";

  return (
    <ParticipantTileView
      videoTrack={videoTrack}
      isCameraActive={isCameraActive}
      isMicActive={isMicActive}
      isSpeaking={isSpeaking}
      displayName={displayName}
      isLocal
      isBroadcaster={isBroadcaster}
      mirror={mirror}
      compact={compact}
      zOrder={zOrder}
      onPress={onPress}
    />
  );
}

// ─── Remote Participant Tile (uses useParticipantTracks for remote identity) ──
function RemoteParticipantTile({
  participant,
  isBroadcaster = false,
  mirror = false,
  compact = false,
  zOrder = 0,
  overrideCameraOn,
  overrideMicOn,
  onPress,
}: {
  participant: any;
  isBroadcaster?: boolean;
  mirror?: boolean;
  compact?: boolean;
  zOrder?: number;
  overrideCameraOn?: boolean;
  overrideMicOn?: boolean;
  onPress?: () => void;
}) {
  const [, forceUpdate] = useState(0);
  const remoteIdentity = participant?.identity ? String(participant.identity) : "";

  const tracks = useParticipantTracks(
    [Track.Source.Camera, Track.Source.Microphone],
    remoteIdentity
  );

  useEffect(() => {
    if (!participant?.on) return;
    const trigger = () => forceUpdate((n) => n + 1);
    const events = [
      ParticipantEvent.TrackPublished,
      ParticipantEvent.TrackUnpublished,
      ParticipantEvent.TrackSubscribed,
      ParticipantEvent.TrackUnsubscribed,
      ParticipantEvent.TrackMuted,
      ParticipantEvent.TrackUnmuted,
      ParticipantEvent.IsSpeakingChanged,
    ];
    events.forEach((ev) => {
      try {
        participant.on(ev, trigger);
      } catch {}
    });
    return () => {
      events.forEach((ev) => {
        try {
          participant.off(ev, trigger);
        } catch {}
      });
    };
  }, [participant]);

  if (!participant) return null;

  const camRef = tracks.find(
    (t) => t.publication?.source === Track.Source.Camera
  );
  const directCamPub = participant.getTrackPublication?.(Track.Source.Camera);
  const videoTrack =
    camRef?.publication?.videoTrack ??
    directCamPub?.videoTrack ??
    directCamPub?.track ??
    undefined;

  const camMuted = Boolean(
    camRef?.publication?.isMuted ?? directCamPub?.isMuted ?? false
  );

  const isCameraActive =
    overrideCameraOn !== undefined
      ? overrideCameraOn && !!videoTrack
      : Boolean(participant.isCameraEnabled ?? true) && !camMuted && !!videoTrack;

  const isMicActive =
    overrideMicOn !== undefined
      ? overrideMicOn
      : Boolean(participant.isMicrophoneEnabled ?? false);

  const isSpeaking = Boolean(participant.isSpeaking && isMicActive);
  const displayName =
    participant.name || (isBroadcaster ? "Broadcaster" : "Participant");

  return (
    <ParticipantTileView
      videoTrack={videoTrack}
      isCameraActive={isCameraActive}
      isMicActive={isMicActive}
      isSpeaking={isSpeaking}
      displayName={displayName}
      isLocal={false}
      isBroadcaster={isBroadcaster}
      mirror={mirror}
      compact={compact}
      zOrder={zOrder}
      onPress={onPress}
    />
  );
}

// ─── Unified Live Participant Tile Dispatcher ─────────────────────────────────
function LiveParticipantTile(props: {
  participant: any;
  isLocal: boolean;
  isBroadcaster?: boolean;
  mirror?: boolean;
  compact?: boolean;
  zOrder?: number;
  overrideCameraOn?: boolean;
  overrideMicOn?: boolean;
  onPress?: () => void;
}) {
  if (props.isLocal) {
    return <LocalParticipantTile {...props} />;
  }
  return <RemoteParticipantTile {...props} />;
}

// ─── Inner content — must live INSIDE <Room> so LiveKit hooks have context ────
interface RoomContentProps {
  bookingId: string;
  isProvider: boolean;
  isEvent: boolean;
  providerId?: string;
  providerName?: string;
  sessionTitle?: string;
  onEnd: () => void;
  onLeave: () => void;
}

function RoomContent({
  bookingId,
  isProvider,
  isEvent,
  providerId,
  providerName,
  sessionTitle,
  onEnd,
  onLeave,
}: RoomContentProps) {
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"grid" | "spotlight">(
    isEvent ? "spotlight" : "grid"
  );
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  const insets = useSafeAreaInsets();
  const room = useRoomContext();

  // Convex mutations / actions
  const stopSessionMutation = useMutation(api.bookings.stopSession);
  const updateStreamStatus = useMutation(api.livekit.updateStreamStatus);
  const startRecordingAction = useAction(api.livekitActions.startRecording);
  const stopRecordingAction = useAction(api.livekitActions.stopRecording);

  // LiveKit hooks
  const { localParticipant } = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();
  const connectionState = useConnectionState();

  // ── Start / Stop native AudioSession for WebRTC voice/video routing ─────────
  // NOTE: Do NOT pass `audioTypeOptions` to `AudioSession.configureAudio` on Android!
  // In `@livekit/react-native` Android (`LivekitReactNativeModule.kt`), `audioTypeOptions`
  // accesses `LiveKitReactNative.audioDeviceModule` which throws an uncaught fatal
  // Kotlin `IllegalStateException` if `LiveKitReactNative.setup` wasn't called in
  // `MainApplication.onCreate`. `AudioSwitchManager` already defaults to communication
  // audio mode (`MODE_IN_COMMUNICATION`, speakerphone/headset/bluetooth routing).
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (Platform.OS === "android" && AudioSession?.configureAudio) {
          let hasBtConnect = true;
          if (Number(Platform.Version) >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
            hasBtConnect = await PermissionsAndroid.check(
              PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
            ).catch(() => false);
          }
          await AudioSession.configureAudio({
            android: {
              preferredOutputList: hasBtConnect
                ? ["bluetooth", "headset", "speaker", "earpiece"]
                : ["headset", "speaker", "earpiece"],
            },
          } as any);
        } else if (Platform.OS === "ios" && AudioSession?.configureAudio) {
          await AudioSession.configureAudio({
            ios: {
              defaultOutput: "speaker",
            },
          });
        }
        if (active && AudioSession?.startAudioSession) {
          await AudioSession.startAudioSession();
        }
      } catch {}
    })();

    return () => {
      active = false;
      try {
        AudioSession?.stopAudioSession?.();
      } catch {}
    };
  }, []);

  // ── Sync connection & local track state ────────────────────────────────────
  useEffect(() => {
    if (connectionState === ConnectionState.Connected) {
      setConnecting(false);
      setReconnecting(false);
      if (localParticipant) {
        setIsCameraOn(localParticipant.isCameraEnabled ?? true);
        setIsMicOn(localParticipant.isMicrophoneEnabled ?? true);
      }
    } else if (connectionState === ConnectionState.Reconnecting) {
      setReconnecting(true);
    } else if (connectionState === ConnectionState.Disconnected && !connecting) {
      setReconnecting(false);
    }
  }, [connectionState, localParticipant, connecting]);

  // Listen to localParticipant track mute/unmute/publish events to keep buttons synced
  useEffect(() => {
    if (!localParticipant?.on) return;
    const syncLocalState = () => {
      setIsCameraOn(Boolean(localParticipant.isCameraEnabled));
      setIsMicOn(Boolean(localParticipant.isMicrophoneEnabled));
    };
    const events = [
      ParticipantEvent.LocalTrackPublished,
      ParticipantEvent.LocalTrackUnpublished,
      ParticipantEvent.TrackMuted,
      ParticipantEvent.TrackUnmuted,
    ];
    events.forEach((ev) => {
      try {
        (localParticipant as any).on(ev, syncLocalState);
      } catch {}
    });
    return () => {
      events.forEach((ev) => {
        try {
          (localParticipant as any).off(ev, syncLocalState);
        } catch {}
      });
    };
  }, [localParticipant]);

  // ── Verify camera & microphone tracks are published after connecting ───────
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected || !localParticipant) return;

    const timer = setTimeout(async () => {
      const camPub = localParticipant.getTrackPublication(Track.Source.Camera);
      const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);

      let errorMsg: string | null = null;

      if (!camPub?.track) {
        try {
          await localParticipant.setCameraEnabled(true);
          setIsCameraOn(true);
        } catch {
          errorMsg = "Camera could not be started. Check permissions or close other camera apps.";
          setTrackError(errorMsg);
        }
      }
      if (!micPub?.track) {
        try {
          await localParticipant.setMicrophoneEnabled(true);
          setIsMicOn(true);
        } catch {
          errorMsg = "Microphone could not be started. Check your audio permissions.";
          setTrackError(errorMsg);
        }
      }

      if (errorMsg) {
        setTimeout(() => setTrackError(null), 8000);
      }
    }, 1200);

    return () => clearTimeout(timer);
  }, [connectionState, localParticipant]);

  // ── Toggle camera (with permission check & rollback on error) ─────────────
  const handleToggleCamera = useCallback(async () => {
    if (!localParticipant) return;
    const next = !isCameraOn;

    if (next) {
      const permitted = await ensureDevicePermission("camera");
      if (!permitted) return;
    }

    setIsCameraOn(next);
    try {
      await localParticipant.setCameraEnabled(next);
      setIsCameraOn(Boolean(localParticipant.isCameraEnabled ?? next));
    } catch (err: any) {
      setIsCameraOn(!next);
      setTrackError(err?.message || "Could not toggle camera.");
      setTimeout(() => setTrackError(null), 5000);
    }
  }, [localParticipant, isCameraOn]);

  // ── Toggle mic (with permission check & rollback on error) ────────────────
  const handleToggleMic = useCallback(async () => {
    if (!localParticipant) return;
    const next = !isMicOn;

    if (next) {
      const permitted = await ensureDevicePermission("microphone");
      if (!permitted) return;
    }

    setIsMicOn(next);
    try {
      await localParticipant.setMicrophoneEnabled(next);
      setIsMicOn(Boolean(localParticipant.isMicrophoneEnabled ?? next));
    } catch (err: any) {
      setIsMicOn(!next);
      setTrackError(err?.message || "Could not toggle microphone.");
      setTimeout(() => setTrackError(null), 5000);
    }
  }, [localParticipant, isMicOn]);

  // ── Switch front / back camera ────────────────────────────────────────────
  const handleSwitchCamera = useCallback(async () => {
    if (!localParticipant || !isCameraOn) return;
    const nextFront = !isFrontCamera;
    setIsFrontCamera(nextFront);
    try {
      const camPub = localParticipant.getTrackPublication(Track.Source.Camera);
      const track: any = camPub?.videoTrack ?? camPub?.track;
      if (track?.restartTrack) {
        await track.restartTrack({
          facingMode: nextFront ? "user" : "environment",
        });
      } else if (track?.mediaStreamTrack?._switchCamera) {
        track.mediaStreamTrack._switchCamera();
      }
    } catch {
      setIsFrontCamera(!nextFront);
    }
  }, [localParticipant, isCameraOn, isFrontCamera]);

  // ── Toggle record (provider only) ─────────────────────────────────────────
  const handleToggleRecord = useCallback(async () => {
    if (loadingRecord) return;
    setLoadingRecord(true);
    try {
      if (isRecording) {
        await stopRecordingAction({ bookingId: bookingId as any });
        setIsRecording(false);
      } else {
        await startRecordingAction({ bookingId: bookingId as any });
        setIsRecording(true);
      }
    } catch (err: any) {
      Alert.alert("Recording Error", err?.message ?? "Could not toggle recording.");
    } finally {
      setLoadingRecord(false);
    }
  }, [loadingRecord, isRecording, bookingId, startRecordingAction, stopRecordingAction]);

  // ── End session (provider only — ends for everyone) ───────────────────────
  const handleEndSession = useCallback(() => {
    const doEnd = async () => {
      try {
        if (isRecording) {
          await stopRecordingAction({ bookingId: bookingId as any });
        }
        await stopSessionMutation({ bookingId: bookingId as any });
        await updateStreamStatus({ bookingId: bookingId as any, status: "ENDED" });
      } catch {
        // best-effort
      } finally {
        room?.disconnect();
        onEnd();
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm("End this session for everyone?")) {
        doEnd();
      }
      return;
    }

    Alert.alert(
      "End Session",
      "This will end the live session for everyone. Are you sure?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "End Session", style: "destructive", onPress: doEnd },
      ]
    );
  }, [isRecording, bookingId, stopRecordingAction, stopSessionMutation, updateStreamStatus, onEnd, room]);

  // ── Leave session (client — disconnects but can rejoin) ───────────────────
  const handleLeave = useCallback(() => {
    const doLeave = () => {
      room?.disconnect();
      onLeave();
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      doLeave();
      return;
    }

    Alert.alert(
      "Leave Session",
      "You can rejoin while the session is still live.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Leave", style: "destructive", onPress: doLeave },
      ]
    );
  }, [room, onLeave]);

  // ── Hold (provider — leaves temporarily, session stays active) ───────────
  const handleHold = useCallback(() => {
    const doHold = () => {
      room?.disconnect();
      onLeave();
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      doHold();
      return;
    }

    Alert.alert(
      "Put Session on Hold",
      "The session stays active. You can rejoin from the booking screen.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Go on Hold", onPress: doHold },
      ]
    );
  }, [room, onLeave]);

  // ── Identify Broadcaster & Participant Lists ──────────────────────────────
  const isParticipantBroadcaster = useCallback(
    (p: any, isLocalP: boolean) => {
      if (isLocalP) return isProvider;
      const meta = parseParticipantMeta(p);
      if (meta.isProvider || meta.role === "BROADCASTER") return true;
      if (providerId && p?.identity === providerId) return true;
      return false;
    },
    [isProvider, providerId]
  );

  // Build unified list of all participants in the room (local + remotes)
  const stageParticipants = useMemo(() => {
    const list: {
      participant: any;
      isLocal: boolean;
      isBroadcaster: boolean;
      identity: string;
    }[] = [];

    // Put remote participants first in 1-on-1/group, or broadcaster first in event
    remoteParticipants.forEach((p) => {
      list.push({
        participant: p,
        isLocal: false,
        isBroadcaster: isParticipantBroadcaster(p, false),
        identity: p.identity,
      });
    });

    if (localParticipant) {
      list.push({
        participant: localParticipant,
        isLocal: true,
        isBroadcaster: isProvider,
        identity: localParticipant.identity || "local",
      });
    }

    // Sort so broadcaster is first if in event mode
    if (isEvent) {
      list.sort((a, b) => (b.isBroadcaster ? 1 : 0) - (a.isBroadcaster ? 1 : 0));
    }

    return list;
  }, [remoteParticipants, localParticipant, isParticipantBroadcaster, isProvider, isEvent]);

  // Participant info for the modal grid
  const allParticipantsInfo: ParticipantInfo[] = useMemo(
    () =>
      stageParticipants.map((item) => ({
        identity: item.identity,
        name:
          item.participant.name ||
          (item.isLocal ? "You" : item.isBroadcaster ? providerName || "Broadcaster" : "Participant"),
        isCameraEnabled: item.isLocal
          ? isCameraOn
          : Boolean(item.participant.isCameraEnabled),
        isMicrophoneEnabled: item.isLocal
          ? isMicOn
          : Boolean(item.participant.isMicrophoneEnabled),
        isSpeaking: Boolean(item.participant.isSpeaking),
        isLocal: item.isLocal,
        isBroadcaster: item.isBroadcaster,
      })),
    [stageParticipants, isCameraOn, isMicOn, providerName]
  );

  // Broadcaster entry for Event Mode
  const broadcasterEntry = useMemo(() => {
    const explicit = stageParticipants.find((item) => item.isBroadcaster);
    if (explicit) return explicit;
    // Fallback if attendee joined and provider metadata wasn't set
    const firstRemote = stageParticipants.find((item) => !item.isLocal);
    return firstRemote ?? null;
  }, [stageParticipants]);

  // Focused entry for Spotlight Mode
  const spotlightEntry = useMemo(() => {
    if (focusedId) {
      const match = stageParticipants.find((item) => item.identity === focusedId);
      if (match) return match;
    }
    if (isEvent && broadcasterEntry) return broadcasterEntry;
    const firstRemote = stageParticipants.find((item) => !item.isLocal);
    return firstRemote ?? stageParticipants[0] ?? null;
  }, [focusedId, stageParticipants, isEvent, broadcasterEntry]);

  const secondaryEntries = useMemo(() => {
    if (!spotlightEntry) return [];
    return stageParticipants.filter(
      (item) => item.identity !== spotlightEntry.identity
    );
  }, [stageParticipants, spotlightEntry]);

  const totalCount = stageParticipants.length;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#001233" />

      {/* ── 1. TOP HEADER BAR (Non-overlapping, Safe-Area Padded) ─────────── */}
      <View style={[styles.topBarWrap, { paddingTop: Math.max(insets.top, 10) + 4 }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={isProvider ? handleHold : handleLeave}
            style={styles.topIconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={isProvider ? "Put on hold" : "Leave session"}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.topCenter}>
            <View style={styles.livePill}>
              <LiveDot color="#2CE51A" />
              <Text style={styles.topLiveLabel} allowFontScaling={false}>
                {isEvent ? "LIVE EVENT" : "LIVE"}
              </Text>
            </View>

            <View style={styles.countPill}>
              <Ionicons name="people" size={13} color="#559EFD" />
              <Text style={styles.topParticipantCount} allowFontScaling={false}>
                {totalCount}
              </Text>
            </View>

            {sessionTitle ? (
              <Text style={styles.topSessionTitle} numberOfLines={1} allowFontScaling={false}>
                {sessionTitle}
              </Text>
            ) : null}
          </View>

          <View style={styles.topRightActions}>
            {totalCount > 1 && (
              <TouchableOpacity
                onPress={() =>
                  setLayoutMode((prev) => (prev === "grid" ? "spotlight" : "grid"))
                }
                style={[
                  styles.topIconBtn,
                  layoutMode === "grid" && styles.topIconBtnActive,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Toggle between grid view and spotlight view"
              >
                <Ionicons
                  name={layoutMode === "grid" ? "grid" : "expand-outline"}
                  size={18}
                  color={layoutMode === "grid" ? "#001233" : "#FFFFFF"}
                />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => setGridOpen(true)}
              style={styles.topIconBtn}
              accessibilityRole="button"
              accessibilityLabel="View all participants"
            >
              <Ionicons name="people-outline" size={19} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ── 2. MAIN VIDEO STAGE (flex: 1 — never covered by bottom controls!) ── */}
      <View style={styles.stageContainer}>
        {/* Connecting overlay */}
        {connecting && (
          <View style={styles.connectingOverlay}>
            <ActivityIndicator size="large" color="#2CE51A" />
            <Text style={styles.connectingTitle} allowFontScaling={false}>
              Connecting to live stream…
            </Text>
            <Text style={styles.connectingSubtitle} allowFontScaling={false}>
              Initializing secure video & audio channels
            </Text>
          </View>
        )}

        {/* Reconnecting banner */}
        {reconnecting && (
          <View style={styles.reconnectBanner}>
            <ActivityIndicator size="small" color="#001233" />
            <Text style={styles.reconnectText} allowFontScaling={false}>
              Reconnecting to live stream…
            </Text>
          </View>
        )}

        {/* Track error banner */}
        {trackError && (
          <View style={styles.trackErrorBanner}>
            <Ionicons name="warning" size={16} color="#F59E0B" />
            <Text style={styles.trackErrorText} allowFontScaling={false}>
              {trackError}
            </Text>
          </View>
        )}

        {/* ── CASE A: EVENT MODE (Broadcaster shown to ALL participants) ── */}
        {isEvent && layoutMode === "spotlight" ? (
          <View style={styles.fullStageWrap}>
            {broadcasterEntry ? (
              <LiveParticipantTile
                participant={broadcasterEntry.participant}
                isLocal={broadcasterEntry.isLocal}
                isBroadcaster
                mirror={broadcasterEntry.isLocal && isFrontCamera}
                zOrder={0}
                overrideCameraOn={broadcasterEntry.isLocal ? isCameraOn : undefined}
                overrideMicOn={broadcasterEntry.isLocal ? isMicOn : undefined}
              />
            ) : (
              /* Attendee joined before broadcaster connected */
              <View style={styles.waitingBroadcasterCard}>
                <View style={styles.waitingBroadcasterIcon}>
                  <Ionicons name="radio-outline" size={42} color="#559EFD" />
                </View>
                <Text style={styles.waitingBroadcasterTitle} allowFontScaling={false}>
                  Waiting for Broadcaster
                </Text>
                <Text style={styles.waitingBroadcasterSub} allowFontScaling={false}>
                  {providerName
                    ? `${providerName} will appear here for all participants as soon as they start broadcasting.`
                    : "The event host will appear here for all participants once they go live."}
                </Text>
              </View>
            )}

            {/* Floating Event Status Banner at top of stage */}
            <View style={styles.stageTopBanner} pointerEvents="none">
              <Ionicons name="megaphone-outline" size={14} color="#2CE51A" />
              <Text style={styles.stageTopBannerText} allowFontScaling={false}>
                {isProvider
                  ? `Broadcasting live to ${Math.max(0, totalCount - 1)} participant${totalCount - 1 === 1 ? "" : "s"}`
                  : `Live Event Broadcast • ${totalCount} watching`}
              </Text>
            </View>

            {/* Secondary participant tiles (docked safely inside stage above controls) */}
            {stageParticipants.filter((p) => p.identity !== broadcasterEntry?.identity)
              .length > 0 && (
              <View style={styles.dockedSecondaryStrip}>
                <FlatList
                  data={stageParticipants.filter(
                    (p) => p.identity !== broadcasterEntry?.identity
                  )}
                  keyExtractor={(item) => item.identity}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dockedStripContent}
                  renderItem={({ item }) => (
                    <View style={styles.dockedMiniTile}>
                      <LiveParticipantTile
                        participant={item.participant}
                        isLocal={item.isLocal}
                        isBroadcaster={item.isBroadcaster}
                        mirror={item.isLocal && isFrontCamera}
                        compact
                        zOrder={1}
                        overrideCameraOn={item.isLocal ? isCameraOn : undefined}
                        overrideMicOn={item.isLocal ? isMicOn : undefined}
                        onPress={() => {
                          setFocusedId(item.identity);
                          setLayoutMode("grid");
                        }}
                      />
                    </View>
                  )}
                />
              </View>
            )}
          </View>
        ) : totalCount <= 1 ? (
          /* ── CASE B: SOLO / WAITING FOR OTHERS (Local video fills full stage!) ── */
          <View style={styles.fullStageWrap}>
            {localParticipant ? (
              <LiveParticipantTile
                participant={localParticipant}
                isLocal
                isBroadcaster={isProvider}
                mirror={isFrontCamera}
                zOrder={0}
                overrideCameraOn={isCameraOn}
                overrideMicOn={isMicOn}
              />
            ) : (
              <View style={styles.waitingBroadcasterCard}>
                <ActivityIndicator size="large" color="#559EFD" />
              </View>
            )}

            <View style={styles.stageTopBanner} pointerEvents="none">
              <LiveDot color="#2CE51A" />
              <Text style={styles.stageTopBannerText} allowFontScaling={false}>
                You are live • Waiting for others to join…
              </Text>
            </View>
          </View>
        ) : layoutMode === "grid" ? (
          /* ── CASE C: ALL PARTICIPANTS VISIBLE (2 or more participants in live stream) ── */
          <View style={styles.multiGridStage}>
            {totalCount === 2 ? (
              /* 2 Participants: 50/50 vertical split — both large and 100% visible */
              <View style={styles.splitTwoContainer}>
                {stageParticipants.map((item) => (
                  <View key={item.identity} style={styles.splitTwoCell}>
                    <LiveParticipantTile
                      participant={item.participant}
                      isLocal={item.isLocal}
                      isBroadcaster={item.isBroadcaster}
                      mirror={item.isLocal && isFrontCamera}
                      zOrder={0}
                      overrideCameraOn={item.isLocal ? isCameraOn : undefined}
                      overrideMicOn={item.isLocal ? isMicOn : undefined}
                      onPress={() => {
                        setFocusedId(item.identity);
                        setLayoutMode("spotlight");
                      }}
                    />
                  </View>
                ))}
              </View>
            ) : totalCount <= 4 ? (
              /* 3 or 4 Participants: 2x2 grid — all visible simultaneously */
              <View style={styles.quadGridContainer}>
                <View style={styles.quadGridRow}>
                  {stageParticipants.slice(0, 2).map((item) => (
                    <View key={item.identity} style={styles.quadGridCell}>
                      <LiveParticipantTile
                        participant={item.participant}
                        isLocal={item.isLocal}
                        isBroadcaster={item.isBroadcaster}
                        mirror={item.isLocal && isFrontCamera}
                        zOrder={0}
                        overrideCameraOn={item.isLocal ? isCameraOn : undefined}
                        overrideMicOn={item.isLocal ? isMicOn : undefined}
                        onPress={() => {
                          setFocusedId(item.identity);
                          setLayoutMode("spotlight");
                        }}
                      />
                    </View>
                  ))}
                </View>
                <View style={styles.quadGridRow}>
                  {stageParticipants.slice(2, 4).map((item) => (
                    <View key={item.identity} style={styles.quadGridCell}>
                      <LiveParticipantTile
                        participant={item.participant}
                        isLocal={item.isLocal}
                        isBroadcaster={item.isBroadcaster}
                        mirror={item.isLocal && isFrontCamera}
                        zOrder={0}
                        overrideCameraOn={item.isLocal ? isCameraOn : undefined}
                        overrideMicOn={item.isLocal ? isMicOn : undefined}
                        onPress={() => {
                          setFocusedId(item.identity);
                          setLayoutMode("spotlight");
                        }}
                      />
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              /* 5+ Participants: Scrollable 2-column live video grid */
              <FlatList
                data={stageParticipants}
                keyExtractor={(item) => item.identity}
                numColumns={2}
                contentContainerStyle={styles.manyGridContent}
                columnWrapperStyle={styles.manyGridRow}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => (
                  <View style={styles.manyGridCell}>
                    <LiveParticipantTile
                      participant={item.participant}
                      isLocal={item.isLocal}
                      isBroadcaster={item.isBroadcaster}
                      mirror={item.isLocal && isFrontCamera}
                      zOrder={0}
                      overrideCameraOn={item.isLocal ? isCameraOn : undefined}
                      overrideMicOn={item.isLocal ? isMicOn : undefined}
                      onPress={() => {
                        setFocusedId(item.identity);
                        setLayoutMode("spotlight");
                      }}
                    />
                  </View>
                )}
              />
            )}
          </View>
        ) : (
          /* ── CASE D: SPOTLIGHT MODE (1 focused full-stage + others docked inside stage) ── */
          <View style={styles.fullStageWrap}>
            {spotlightEntry && (
              <LiveParticipantTile
                participant={spotlightEntry.participant}
                isLocal={spotlightEntry.isLocal}
                isBroadcaster={spotlightEntry.isBroadcaster}
                mirror={spotlightEntry.isLocal && isFrontCamera}
                zOrder={0}
                overrideCameraOn={spotlightEntry.isLocal ? isCameraOn : undefined}
                overrideMicOn={spotlightEntry.isLocal ? isMicOn : undefined}
                onPress={() => setLayoutMode("grid")}
              />
            )}

            {/* Quick button to return to All-Participants Grid */}
            <TouchableOpacity
              style={styles.showAllFloatingBtn}
              onPress={() => setLayoutMode("grid")}
              accessibilityRole="button"
              accessibilityLabel="Show all participants side by side"
            >
              <Ionicons name="grid" size={14} color="#001233" />
              <Text style={styles.showAllFloatingText} allowFontScaling={false}>
                Show All ({totalCount})
              </Text>
            </TouchableOpacity>

            {/* Secondary tiles docked safely at bottom-left of stage (above controls!) */}
            {secondaryEntries.length > 0 && (
              <View style={styles.dockedSecondaryStrip}>
                <FlatList
                  data={secondaryEntries}
                  keyExtractor={(item) => item.identity}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dockedStripContent}
                  renderItem={({ item }) => (
                    <View style={styles.dockedMiniTile}>
                      <LiveParticipantTile
                        participant={item.participant}
                        isLocal={item.isLocal}
                        isBroadcaster={item.isBroadcaster}
                        mirror={item.isLocal && isFrontCamera}
                        compact
                        zOrder={1}
                        overrideCameraOn={item.isLocal ? isCameraOn : undefined}
                        overrideMicOn={item.isLocal ? isMicOn : undefined}
                        onPress={() => setFocusedId(item.identity)}
                      />
                    </View>
                  )}
                />
              </View>
            )}
          </View>
        )}

        {/* Right-side Engagement Strip (docked inside stage, never overlaps controls) */}
        <EngagementStrip
          bookingId={bookingId}
          onChatToggle={() => setChatOpen((v) => !v)}
          chatOpen={chatOpen}
        />
      </View>

      {/* ── 3. SLIDE-UP LIVE CHAT PANEL ───────────────────────────────────── */}
      <LiveStreamChat
        bookingId={bookingId}
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
      />

      {/* ── 4. BOTTOM CONTROLS BAR (Safe-area padded, non-overlapping) ────── */}
      <View
        style={[
          styles.controlsWrap,
          { paddingBottom: Math.max(insets.bottom, 10) + 4 },
        ]}
      >
        <LiveStreamControls
          isProvider={isProvider}
          isCameraOn={isCameraOn}
          isMicOn={isMicOn}
          isRecording={isRecording}
          isLoadingRecord={loadingRecord}
          participantCount={totalCount}
          layoutMode={layoutMode}
          onToggleCamera={handleToggleCamera}
          onToggleMic={handleToggleMic}
          onSwitchCamera={handleSwitchCamera}
          onToggleLayout={
            totalCount > 1
              ? () =>
                  setLayoutMode((prev) =>
                    prev === "grid" ? "spotlight" : "grid"
                  )
              : undefined
          }
          onToggleGrid={() => setGridOpen(true)}
          onToggleRecord={handleToggleRecord}
          onEndCall={isProvider ? handleEndSession : handleLeave}
          onHold={isProvider ? handleHold : undefined}
        />
      </View>

      {/* ── 5. PARTICIPANTS MODAL GRID ────────────────────────────────────── */}
      <ParticipantGrid
        visible={gridOpen}
        participants={allParticipantsInfo}
        layoutMode={layoutMode}
        onSelectLayoutMode={(mode) => setLayoutMode(mode)}
        onFocus={(id) => {
          setFocusedId(id);
          setLayoutMode("spotlight");
        }}
        onClose={() => setGridOpen(false)}
      />
    </View>
  );
}

// ─── Outer wrapper — sets up <LiveKitRoom> context, then renders RoomContent ─
export function LiveStreamRoom({
  token,
  wsUrl,
  roomName,
  bookingId,
  isProvider,
  isEvent = false,
  providerId,
  providerName,
  sessionTitle,
  onEnd,
  onLeave,
}: LiveStreamRoomProps) {
  return (
    <Room
      serverUrl={wsUrl}
      token={token}
      connect
      audio
      video
      options={{
        adaptiveStream: false,
        dynacast: false,
      }}
      onDisconnected={() => {
        // Explicit leave/end is handled by RoomContent buttons
      }}
    >
      <RoomContent
        bookingId={bookingId}
        isProvider={isProvider}
        isEvent={isEvent}
        providerId={providerId}
        providerName={providerName}
        sessionTitle={sessionTitle}
        onEnd={onEnd}
        onLeave={onLeave}
      />
    </Room>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#001233",
  },

  // ── Top Bar ──
  topBarWrap: {
    backgroundColor: "#081B44",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(85, 158, 253, 0.35)",
    zIndex: 25,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  topIconBtnActive: {
    backgroundColor: "#2CE51A",
    borderColor: "#2CE51A",
  },
  topCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(16, 53, 126, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(44, 229, 26, 0.55)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2CE51A",
  },
  topLiveLabel: {
    fontFamily: "Roboto_700Bold",
    fontSize: 11,
    fontWeight: "800",
    color: "#00E600",
    letterSpacing: 1,
  },
  countPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  topParticipantCount: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  topSessionTitle: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12,
    color: "#93C5FD",
    maxWidth: 130,
  },
  topRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  // ── Stage Container ──
  stageContainer: {
    flex: 1,
    position: "relative",
    backgroundColor: "#001233",
    padding: 8,
  },
  fullStageWrap: {
    flex: 1,
    position: "relative",
    borderRadius: 16,
    overflow: "hidden",
  },

  // ── Multi-Participant Grid Layouts ──
  multiGridStage: {
    flex: 1,
  },
  splitTwoContainer: {
    flex: 1,
    gap: 8,
  },
  splitTwoCell: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  quadGridContainer: {
    flex: 1,
    gap: 8,
  },
  quadGridRow: {
    flex: 1,
    flexDirection: "row",
    gap: 8,
  },
  quadGridCell: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  manyGridContent: {
    gap: 8,
    paddingBottom: 8,
  },
  manyGridRow: {
    gap: 8,
  },
  manyGridCell: {
    flex: 1,
    aspectRatio: 0.82,
    borderRadius: 14,
    overflow: "hidden",
  },

  // ── Participant Tile ──
  tileTouchFill: {
    flex: 1,
  },
  participantTile: {
    flex: 1,
    backgroundColor: "#0B2253",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.45)",
    overflow: "hidden",
    position: "relative",
  },
  participantTileCompact: {
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#559EFD",
  },
  participantTileSpeaking: {
    borderColor: "#2CE51A",
    borderWidth: 2.5,
  },
  participantTileBroadcaster: {
    borderColor: "#559EFD",
  },
  tileFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0B2253",
    gap: 10,
    padding: 12,
  },
  tileAvatarCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#10357E",
    borderWidth: 2.5,
    borderColor: "#559EFD",
    alignItems: "center",
    justifyContent: "center",
  },
  tileAvatarCircleCompact: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
  },
  tileAvatarSpeaking: {
    borderColor: "#2CE51A",
  },
  tileAvatarInitial: {
    fontFamily: "Roboto_700Bold",
    fontSize: 34,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  tileAvatarInitialCompact: {
    fontSize: 18,
  },
  tileFallbackName: {
    fontFamily: "Roboto_700Bold",
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  camOffPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(16, 53, 126, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.35)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  camOffPillText: {
    fontSize: 11,
    color: "#93C5FD",
    fontWeight: "600",
  },

  // Role badge on tile
  roleBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#2CE51A",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  roleBadgeCompact: {
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#001233",
    letterSpacing: 0.6,
  },
  roleBadgeTextCompact: {
    fontSize: 8,
  },

  // Tile footer bar
  tileFooterBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(0, 18, 51, 0.78)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tileFooterBarCompact: {
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  tileNameWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginRight: 6,
  },
  speakingDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#2CE51A",
  },
  tileNameText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  tileNameTextCompact: {
    fontSize: 10.5,
  },
  micStatusPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(16, 53, 126, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(44, 229, 26, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  micStatusPillOff: {
    backgroundColor: "rgba(239, 68, 68, 0.9)",
    borderColor: "#EF4444",
  },

  // ── Stage Banners & Floating Controls ──
  stageTopBanner: {
    position: "absolute",
    top: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(11, 34, 83, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
  },
  stageTopBannerText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  showAllFloatingBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#2CE51A",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  showAllFloatingText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 11.5,
    fontWeight: "800",
    color: "#001233",
  },

  // ── Docked Secondary Strip (inside stage, above controls!) ──
  dockedSecondaryStrip: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 68,
    height: 136,
  },
  dockedStripContent: {
    gap: 10,
    alignItems: "center",
  },
  dockedMiniTile: {
    width: 102,
    height: 136,
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 6,
    elevation: 6,
  },

  // ── Waiting for Broadcaster Card ──
  waitingBroadcasterCard: {
    flex: 1,
    backgroundColor: "#0B2253",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
  },
  waitingBroadcasterIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#10357E",
    borderWidth: 1.5,
    borderColor: "#559EFD",
    alignItems: "center",
    justifyContent: "center",
  },
  waitingBroadcasterTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
  },
  waitingBroadcasterSub: {
    fontFamily: "Roboto_400Regular",
    fontSize: 13,
    color: "#93C5FD",
    textAlign: "center",
    lineHeight: 19,
  },

  // ── Overlays & Banners ──
  connectingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 18, 51, 0.88)",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    zIndex: 100,
    borderRadius: 16,
  },
  connectingTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 6,
  },
  connectingSubtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12.5,
    color: "#93C5FD",
  },
  reconnectBanner: {
    position: "absolute",
    top: 14,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#F59E0B",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    zIndex: 90,
  },
  reconnectText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12.5,
    color: "#001233",
    fontWeight: "700",
  },
  trackErrorBanner: {
    position: "absolute",
    top: 14,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(11, 34, 83, 0.96)",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#F59E0B",
    zIndex: 90,
  },
  trackErrorText: {
    fontFamily: "Roboto_500Medium",
    fontSize: 12,
    color: "#FDE68A",
    flex: 1,
  },

  // ── Right Engagement Strip (inside stage) ──
  engagementStrip: {
    position: "absolute",
    right: 16,
    bottom: 20,
    gap: 12,
    alignItems: "center",
    zIndex: 30,
  },
  engBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(11, 34, 83, 0.88)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.55)",
  },
  engBtnLiked: {
    borderColor: "#FF4D5E",
    backgroundColor: "rgba(214, 10, 29, 0.25)",
  },
  engBtnBookmarked: {
    borderColor: "#2CE51A",
  },
  engBtnActive: {
    backgroundColor: "#2CE51A",
    borderColor: "#2CE51A",
  },

  // ── Bottom Controls Wrap (Non-overlapping!) ──
  controlsWrap: {
    backgroundColor: "#081B44",
    borderTopWidth: 1,
    borderTopColor: "rgba(85, 158, 253, 0.35)",
    zIndex: 25,
  },
});
