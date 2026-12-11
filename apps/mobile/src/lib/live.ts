import { useQueryClient } from "@tanstack/react-query";
import { liveUrl, startLive } from "@zarify/shared";
import { useEffect } from "react";
import { AppState } from "react-native";
import { API_URL } from "./api";
import { useAuth } from "./state";

/**
 * Keeps the live channel open while signed in and the app is in the foreground. Each hint
 * refetches the queries on screen (debounced), so orders, offers and tracking update at once.
 */
export function useLiveUpdates() {
  const token = useAuth((s) => s.token);
  const qc = useQueryClient();
  useEffect(() => {
    if (!token) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void qc.invalidateQueries({ type: "active" });
      }, 250);
    };
    let stop: (() => void) | null = null;
    const start = () => {
      stop ??= startLive(liveUrl(API_URL), token, refresh);
    };
    const pause = () => {
      stop?.();
      stop = null;
    };
    start();
    const sub = AppState.addEventListener("change", (s) => (s === "active" ? start() : pause()));
    return () => {
      sub.remove();
      pause();
      if (timer) clearTimeout(timer);
    };
  }, [token, qc]);
}
