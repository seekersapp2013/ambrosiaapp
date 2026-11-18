/**
 * LiveStreamControls
 * Bottom control bar for a live video session, styled in the Ambrosia Navy Health theme.
 * Rendered inside LiveStreamRoom — all state is owned there and passed as props.
 */

import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface LiveStreamControlsProps {
  isProvider: boolean;
  isCameraOn: boolean;
  isMicOn: boolean;
  isRecording: boolean;
  isLoadingRecord: boolean;
  participantCount: number;
  layoutMode?: "grid" | "spotlight";
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onSwitchCamera?: () => void;
  onToggleLayout?: () => void;
  onToggleGrid: () => void;
  onToggleRecord: () => void;
  onEndCall: () => void;
  /** Provider-only: leave temporarily without ending the session */
  onHold?: () => void;
}

// ─── Icon button helper ───────────────────────────────────────────────────────
function ControlBtn({
  icon,
  label,
  onPress,
  active = true,
  mutedOff = false,
  danger = false,
  highlight = false,
  disabled = false,
  badge,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  active?: boolean;
  mutedOff?: boolean;
  danger?: boolean;
  highlight?: boolean;
  disabled?: boolean;
  badge?: string;
  accessibilityLabel: string;
}) {
  const bg = danger
    ? "#D60A1D"
    : mutedOff
    ? "rgba(239, 68, 68, 0.22)"
    : highlight
    ? "#2CE51A"
    : active
    ? "#10357E"
    : "rgba(16, 53, 126, 0.45)";

  const borderColor = danger
    ? "#FF4D5E"
    : mutedOff
    ? "#EF4444"
    : highlight
    ? "#2CE51A"
    : active
    ? "rgba(85, 158, 253, 0.65)"
    : "rgba(85, 158, 253, 0.25)";

  const iconColor = highlight
    ? "#001233"
    : danger
    ? "#FFFFFF"
    : mutedOff
    ? "#FF6B6B"
    : active
    ? "#FFFFFF"
    : "#93C5FD";

  return (
    <TouchableOpacity
      style={styles.ctrlWrap}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.78}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
    >
      <View
        style={[
          styles.ctrlBtn,
          { backgroundColor: bg, borderColor },
          disabled && styles.ctrlBtnDisabled,
        ]}
      >
        <Ionicons name={icon} size={22} color={iconColor} />
        {mutedOff && (
          <View style={styles.offDotBadge}>
            <Ionicons name="close" size={10} color="#FFFFFF" />
          </View>
        )}
        {badge && (
          <View style={styles.ctrlBadge}>
            <Text style={styles.ctrlBadgeText} allowFontScaling={false}>
              {badge}
            </Text>
          </View>
        )}
      </View>
      <Text
        style={[
          styles.ctrlLabel,
          mutedOff && styles.ctrlLabelOff,
          highlight && styles.ctrlLabelHighlight,
        ]}
        allowFontScaling={false}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ─── Recording indicator ──────────────────────────────────────────────────────
function RecordingBtn({
  isRecording,
  isLoading,
  onPress,
}: {
  isRecording: boolean;
  isLoading: boolean;
  onPress: () => void;
}) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isRecording) {
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.3, duration: 600, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      );
      anim.start();
      return () => anim.stop();
    } else {
      pulse.setValue(1);
    }
  }, [isRecording, pulse]);

  return (
    <TouchableOpacity
      style={styles.ctrlWrap}
      onPress={onPress}
      disabled={isLoading}
      activeOpacity={0.78}
      accessibilityRole="button"
      accessibilityLabel={isRecording ? "Stop recording" : "Start recording"}
    >
      <View style={[styles.ctrlBtn, isRecording && styles.ctrlBtnRecording]}>
        <Animated.View style={isRecording ? { opacity: pulse } : undefined}>
          <Ionicons
            name={isRecording ? "radio-button-on" : "radio-button-off"}
            size={22}
            color={isRecording ? "#EF4444" : "#FFFFFF"}
          />
        </Animated.View>
      </View>
      <Text style={styles.ctrlLabel} allowFontScaling={false}>
        {isLoading ? "Wait…" : isRecording ? "Stop Rec" : "Record"}
      </Text>
    </TouchableOpacity>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function LiveStreamControls({
  isProvider,
  isCameraOn,
  isMicOn,
  isRecording,
  isLoadingRecord,
  participantCount,
  layoutMode = "grid",
  onToggleCamera,
  onToggleMic,
  onSwitchCamera,
  onToggleLayout,
  onToggleGrid,
  onToggleRecord,
  onEndCall,
  onHold,
}: LiveStreamControlsProps) {
  return (
    <View style={styles.bar}>
      {/* Mic (Audio Toggle) */}
      <ControlBtn
        icon={isMicOn ? "mic" : "mic-off"}
        label={isMicOn ? "Audio On" : "Muted"}
        onPress={onToggleMic}
        active={isMicOn}
        mutedOff={!isMicOn}
        accessibilityLabel={isMicOn ? "Mute microphone" : "Unmute microphone"}
      />

      {/* Camera (Video Toggle) */}
      <ControlBtn
        icon={isCameraOn ? "videocam" : "videocam-off"}
        label={isCameraOn ? "Video On" : "Video Off"}
        onPress={onToggleCamera}
        active={isCameraOn}
        mutedOff={!isCameraOn}
        accessibilityLabel={isCameraOn ? "Turn off camera" : "Turn on camera"}
      />

      {/* Flip Camera */}
      {onSwitchCamera && (
        <ControlBtn
          icon="camera-reverse-outline"
          label="Flip Cam"
          onPress={onSwitchCamera}
          active={isCameraOn}
          disabled={!isCameraOn}
          accessibilityLabel="Switch front or back camera"
        />
      )}

      {/* Participants / Grid */}
      <ControlBtn
        icon="people-outline"
        label="People"
        onPress={onToggleGrid}
        active
        badge={participantCount > 0 ? String(participantCount) : undefined}
        accessibilityLabel={`View participants. ${participantCount} in call`}
      />

      {/* Layout Toggle (when 2+ participants) */}
      {onToggleLayout && participantCount > 1 && (
        <ControlBtn
          icon={layoutMode === "grid" ? "grid" : "expand-outline"}
          label={layoutMode === "grid" ? "Grid View" : "Spotlight"}
          onPress={onToggleLayout}
          active
          highlight={layoutMode === "grid"}
          accessibilityLabel="Switch between all-participants grid and spotlight view"
        />
      )}

      {/* Record — provider only */}
      {isProvider && (
        <RecordingBtn
          isRecording={isRecording}
          isLoading={isLoadingRecord}
          onPress={onToggleRecord}
        />
      )}

      {/* Hold — provider only: leave temporarily without ending session */}
      {isProvider && onHold && (
        <ControlBtn
          icon="pause-circle-outline"
          label="Hold"
          onPress={onHold}
          active
          accessibilityLabel="Put session on hold and rejoin later"
        />
      )}

      {/* End call (provider) / Leave (client) */}
      <ControlBtn
        icon="call"
        label={isProvider ? "End" : "Leave"}
        onPress={onEndCall}
        danger
        accessibilityLabel={isProvider ? "End session for everyone" : "Leave session"}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 6,
  },
  ctrlWrap: {
    alignItems: "center",
    gap: 5,
    minWidth: 50,
  },
  ctrlBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#10357E",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.55)",
    position: "relative",
  },
  ctrlBtnDisabled: {
    opacity: 0.45,
  },
  ctrlBtnRecording: {
    backgroundColor: "rgba(239, 68, 68, 0.22)",
    borderColor: "#EF4444",
  },
  offDotBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#001233",
  },
  ctrlBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#2CE51A",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#001233",
  },
  ctrlBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#001233",
  },
  ctrlLabel: {
    fontFamily: "Roboto_500Medium",
    fontSize: 10.5,
    fontWeight: "600",
    color: "#E2E8F0",
    textAlign: "center",
  },
  ctrlLabelOff: {
    color: "#FCA5A5",
  },
  ctrlLabelHighlight: {
    color: "#2CE51A",
  },
});
