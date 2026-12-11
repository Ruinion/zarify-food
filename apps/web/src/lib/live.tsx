"use client";

import { useQueryClient } from "@tanstack/react-query";
import { liveUrl, startLive } from "@zarify/shared";
import { useEffect } from "react";
import { API_URL } from "./api";
import { useAuth } from "./auth";

/** Live channel while signed in: every hint refetches the queries on screen (debounced). */
export function LiveUpdates() {
  const { user } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    const token = window.localStorage.getItem("zarify-web-token");
    if (!user || !token) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = startLive(liveUrl(API_URL), token, () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void qc.invalidateQueries({ type: "active" });
      }, 250);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, [user, qc]);
  return null;
}
