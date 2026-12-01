import { useEffect, useRef, useCallback } from "react";
import { AppState, AppStateStatus } from "react-native";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import type { VideoPlayer } from "expo-video";

interface UsePulseReadTrackerOptions {
  reelId?: Id<"reels">;
  player: VideoPlayer | null;
  isActive: boolean;
  canPlay: boolean;
  showSensitiveGate: boolean;
}

/**
 * Tracks how much of a Pulse (reel) a user actually watched (seconds, percentage,
 * and active time spent) and flushes progress to `api.engagement.recordPulseRead`.
 */
export function usePulseReadTracker({
  reelId,
  player,
  isActive,
  canPlay,
  showSensitiveGate,
}: UsePulseReadTrackerOptions) {
  const recordPulseRead = useMutation(api.engagement.recordPulseRead);

  const recordedIdRef = useRef<string | null>(null);
  const maxWatchedRef = useRef(0);
  const durationRef = useRef(0);
  const maxPctRef = useRef(0);
  const lastFlushedPctRef = useRef(0);
  const pendingTimeRef = useRef(0);
  const appActiveRef = useRef(AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      appActiveRef.current = nextState === "active";
    });
    return () => sub.remove();
  }, []);

  const flush = useCallback(
    (force = false) => {
      if (!reelId) return;
      const timeDelta = Math.floor(pendingTimeRef.current);
      const pctChanged = maxPctRef.current - lastFlushedPctRef.current >= (force ? 1 : 10);

      if (timeDelta <= 0 && !pctChanged) return;

      pendingTimeRef.current -= timeDelta;
      lastFlushedPctRef.current = maxPctRef.current;

      recordPulseRead({
        reelId,
        watchedSeconds: maxWatchedRef.current > 0 ? Math.round(maxWatchedRef.current) : undefined,
        totalDurationSeconds: durationRef.current > 0 ? Math.round(durationRef.current) : undefined,
        watchPercentage: maxPctRef.current > 0 ? maxPctRef.current : undefined,
        timeSpentDeltaSeconds: timeDelta > 0 ? timeDelta : undefined,
      }).catch(() => {});
    },
    [reelId, recordPulseRead]
  );

  // Reset per-reel refs when reelId changes
  useEffect(() => {
    recordedIdRef.current = null;
    maxWatchedRef.current = 0;
    durationRef.current = 0;
    maxPctRef.current = 0;
    lastFlushedPctRef.current = 0;
    pendingTimeRef.current = 0;
  }, [reelId]);

  useEffect(() => {
    const eligible = Boolean(reelId && isActive && canPlay && !showSensitiveGate);
    if (!eligible || !reelId) return;

    if (recordedIdRef.current !== reelId) {
      recordedIdRef.current = reelId;
      recordPulseRead({ reelId }).catch(() => {});
    }

    let ticksSinceFlush = 0;
    const interval = setInterval(() => {
      if (!appActiveRef.current) return;

      if (player) {
        const dur = Number.isFinite(player.duration) && player.duration > 0 ? player.duration : 0;
        const cur = Number.isFinite(player.currentTime) && player.currentTime >= 0 ? player.currentTime : 0;

        if (dur > 0) {
          durationRef.current = dur;
        }
        if (cur > maxWatchedRef.current) {
          maxWatchedRef.current = cur;
        }
        if (durationRef.current > 0) {
          const pct = Math.min(100, Math.round((maxWatchedRef.current / durationRef.current) * 100));
          if (pct > maxPctRef.current) {
            maxPctRef.current = pct;
          }
        }
        if (player.playing) {
          pendingTimeRef.current += 1;
        }
      }

      ticksSinceFlush += 1;
      if (ticksSinceFlush >= 10) {
        ticksSinceFlush = 0;
        flush(false);
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      flush(true);
    };
  }, [reelId, player, isActive, canPlay, showSensitiveGate, recordPulseRead, flush]);
}
