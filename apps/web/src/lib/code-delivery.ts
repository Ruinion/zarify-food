"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

export type CodeDelivery = { delivery: "pending" | "delivered" | "undeliverable"; channel?: string };

/**
 * While a sign-in code sent through Prelude is on its way, ask every 4 seconds (2 minutes at most) whether it
 * arrived and on which channel. `requestId` comes with the code request; without one (codes made by the API
 * itself) there is nothing to follow.
 */
export function useCodeDelivery(requestId: string | null | undefined): CodeDelivery | null {
  const [state, setState] = useState<CodeDelivery | null>(null);
  useEffect(() => {
    setState(null);
    if (!requestId) return;
    let stopped = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await api<CodeDelivery>(`/auth/otp/${encodeURIComponent(requestId)}`);
        if (stopped) return;
        setState(r);
        if (r.delivery !== "pending") return;
      } catch {
        // Try again on the next tick.
      }
      if (!stopped && ++tries < 30) timer = setTimeout(tick, 4000);
    };
    timer = setTimeout(tick, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [requestId]);
  return state;
}
