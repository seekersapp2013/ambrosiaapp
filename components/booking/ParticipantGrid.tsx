/**
 * ParticipantGrid
 * Modal overlay showing all participants in a 2-column live video grid.
 * Tapping a tile focuses that participant or switches between Grid and Spotlight view.
 */

import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  SafeAreaView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface ParticipantInfo {
  identity: string;
  name: string;
  isCameraEnabled: boolean;
  isMicrophoneEnabled: boolean;
  isSpeaking: boolean;
  isLocal: boolean;
  isBroadcaster?: boolean;
}

interface ParticipantGridProps {
  visible: boolean;
  participants: ParticipantInfo[];
  layoutMode?: "grid" | "spotlight";
  onSelectLayoutMode?: (mode: "grid" | "spotlight") => void;
  onFocus: (identity: string) => void;
  onClose: () => void;
}

// ─── Participant tile (avoids mounting a duplicate SurfaceViewRenderer inside a Modal) ─
function ParticipantTile({
  participant,
  onPress,
}: {
  participant: ParticipantInfo;
  onPress: () => void;
}) {
  const initial = (participant.name ?? participant.identity ?? "?")
    .charAt(0)
    .toUpperCase();

  return (
    <TouchableOpacity
      style={[
        styles.tile,
        participant.isSpeaking && styles.tileSpeaking,
        participant.isBroadcaster && styles.tileBroadcaster,
      ]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Focus on ${participant.name ?? participant.identity}`}
    >
      <View style={styles.tileVideoPlaceholder}>
        <View
          style={[
            styles.avatarCircle,
            participant.isCameraEnabled && {
              borderColor: "#2CE51A",
              backgroundColor: "rgba(44, 229, 26, 0.14)",
            },
          ]}
        >
          <Text style={styles.tileInitial} allowFontScaling={false}>
            {initial}
          </Text>
        </View>
        <Text
          style={[
            styles.camOffLabel,
            participant.isCameraEnabled && { color: "#2CE51A" },
          ]}
          allowFontScaling={false}
        >
          {participant.isCameraEnabled ? "Camera Live • Tap to Spotlight" : "Camera Off"}
        </Text>
      </View>

      {/* Broadcaster badge */}
      {participant.isBroadcaster && (
        <View style={styles.broadcasterBadge}>
          <Ionicons name="radio" size={10} color="#001233" />
          <Text style={styles.broadcasterBadgeText} allowFontScaling={false}>
            HOST
          </Text>
        </View>
      )}

      {/* Status icons overlay */}
      <View style={styles.tileStatusRow}>
        <View
          style={[
            styles.tileStatusIcon,
            !participant.isMicrophoneEnabled && styles.tileStatusIconMuted,
          ]}
        >
          <Ionicons
            name={participant.isMicrophoneEnabled ? "mic" : "mic-off"}
            size={11}
            color="#FFFFFF"
          />
        </View>
        {!participant.isCameraEnabled && (
          <View style={[styles.tileStatusIcon, styles.tileStatusIconMuted]}>
            <Ionicons name="videocam-off" size={11} color="#FFFFFF" />
          </View>
        )}
      </View>

      {/* Name bar */}
      <View style={styles.tileNameBar}>
        <Text style={styles.tileName} numberOfLines={1} allowFontScaling={false}>
          {participant.name ?? participant.identity}
          {participant.isLocal ? " (You)" : ""}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function ParticipantGrid({
  visible,
  participants,
  layoutMode = "grid",
  onSelectLayoutMode,
  onFocus,
  onClose,
}: ParticipantGridProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <SafeAreaView style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle} allowFontScaling={false}>
                Live Participants ({participants.length})
              </Text>
              <Text style={styles.headerSubtitle} allowFontScaling={false}>
                Tap any participant to spotlight their video
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close participant grid"
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Layout mode switcher */}
          {onSelectLayoutMode && participants.length > 1 && (
            <View style={styles.modeSwitchRow}>
              <TouchableOpacity
                style={[
                  styles.modePill,
                  layoutMode === "grid" && styles.modePillActive,
                ]}
                onPress={() => {
                  onSelectLayoutMode("grid");
                  onClose();
                }}
              >
                <Ionicons
                  name="grid"
                  size={15}
                  color={layoutMode === "grid" ? "#001233" : "#FFFFFF"}
                />
                <Text
                  style={[
                    styles.modePillText,
                    layoutMode === "grid" && styles.modePillTextActive,
                  ]}
                  allowFontScaling={false}
                >
                  Show All Side-by-Side
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modePill,
                  layoutMode === "spotlight" && styles.modePillActive,
                ]}
                onPress={() => {
                  onSelectLayoutMode("spotlight");
                  onClose();
                }}
              >
                <Ionicons
                  name="expand"
                  size={15}
                  color={layoutMode === "spotlight" ? "#001233" : "#FFFFFF"}
                />
                <Text
                  style={[
                    styles.modePillText,
                    layoutMode === "spotlight" && styles.modePillTextActive,
                  ]}
                  allowFontScaling={false}
                >
                  Spotlight Speaker
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Grid */}
          {participants.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Ionicons name="people-outline" size={40} color="#559EFD" />
              <Text style={styles.emptyText} allowFontScaling={false}>
                No participants connected yet
              </Text>
            </View>
          ) : (
            <FlatList
              data={participants}
              keyExtractor={(item) => item.identity}
              numColumns={2}
              contentContainerStyle={styles.gridContent}
              columnWrapperStyle={styles.gridRow}
              renderItem={({ item }) => (
                <ParticipantTile
                  participant={item}
                  onPress={() => {
                    onFocus(item.identity);
                    onClose();
                  }}
                />
              )}
            />
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 18, 51, 0.96)",
  },
  container: {
    flex: 1,
    maxWidth: 520,
    width: "100%",
    alignSelf: "center",
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(85, 158, 253, 0.35)",
  },
  headerTitle: {
    fontFamily: "Roboto_700Bold",
    fontSize: 18,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  headerSubtitle: {
    fontFamily: "Roboto_400Regular",
    fontSize: 12,
    color: "#93C5FD",
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Mode switcher
  modeSwitchRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  modePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#10357E",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
  },
  modePillActive: {
    backgroundColor: "#2CE51A",
    borderColor: "#2CE51A",
  },
  modePillText: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  modePillTextActive: {
    color: "#001233",
  },

  // Empty state
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyText: {
    fontFamily: "Roboto_400Regular",
    fontSize: 14,
    color: "#93C5FD",
  },

  // Grid
  gridContent: {
    padding: 14,
    gap: 12,
  },
  gridRow: {
    gap: 12,
  },

  // Tile
  tile: {
    flex: 1,
    aspectRatio: 0.85,
    backgroundColor: "#0B2253",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(85, 158, 253, 0.45)",
    overflow: "hidden",
    position: "relative",
  },
  tileSpeaking: {
    borderColor: "#2CE51A",
    borderWidth: 2.5,
  },
  tileBroadcaster: {
    borderColor: "#559EFD",
  },
  tileVideoPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0B2253",
    gap: 8,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#10357E",
    borderWidth: 2,
    borderColor: "#559EFD",
    alignItems: "center",
    justifyContent: "center",
  },
  tileInitial: {
    fontSize: 28,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  camOffLabel: {
    fontSize: 11,
    color: "#93C5FD",
    fontWeight: "500",
  },
  broadcasterBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#2CE51A",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  broadcasterBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#001233",
    letterSpacing: 0.5,
  },
  tileStatusRow: {
    position: "absolute",
    top: 8,
    right: 8,
    flexDirection: "row",
    gap: 4,
  },
  tileStatusIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(11, 34, 83, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(85, 158, 253, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  tileStatusIconMuted: {
    backgroundColor: "rgba(239, 68, 68, 0.85)",
    borderColor: "#EF4444",
  },
  tileNameBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0, 18, 51, 0.82)",
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  tileName: {
    fontFamily: "Roboto_700Bold",
    fontSize: 12,
    color: "#FFFFFF",
    fontWeight: "700",
  },
});
