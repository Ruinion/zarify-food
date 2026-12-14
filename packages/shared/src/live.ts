/**
 * Client for the API's live channel (`/v1/live`). Works with the WebSocket of browsers and React
 * Native. It authenticates with the first message, reconnects with backoff, and calls `onEvent`
 * for every "changed" hint; apps then refetch what they show.
 */
export interface LiveEvent {
  type: "changed";
  scope: "order" | "cash" | "location" | "store" | "courier" | "chat";
  id?: string;
}

interface Socket {
  readyState: number;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: { code: number }) => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(): void;
}

let connected = false;
/** True while the live channel is up; screens then poll rarely, as a fallback only. */
export const isLive = () => connected;
/** Poll interval for a screen: `ms` without the live channel, much slower with it. */
export const pollMs = (ms: number) => (connected ? Math.max(ms * 6, 30_000) : ms);

/** `http://host/v1` → `ws://host/v1/live` */
export const liveUrl = (apiUrl: string) => apiUrl.replace(/\/$/, "").replace(/^http/, "ws") + "/live";

export function startLive(url: string, token: string, onEvent: (e: LiveEvent) => void, onStatus?: (up: boolean) => void): () => void {
  let ws: Socket | null = null;
  let stopped = false;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const WS = (globalThis as unknown as { WebSocket?: new (url: string) => Socket }).WebSocket;
  if (!WS) return () => {};

  const status = (up: boolean) => {
    connected = up;
    onStatus?.(up);
  };
  const open = () => {
    if (stopped) return;
    ws = new WS(url);
    ws.onopen = () => ws?.send(JSON.stringify({ type: "auth", token }));
    ws.onmessage = (e) => {
      let msg: { type?: string } | null = null;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (msg?.type === "ready") {
        retry = 0;
        status(true);
        // Something may have changed while disconnected.
        onEvent({ type: "changed", scope: "order" });
      } else if (msg?.type === "changed") onEvent(msg as LiveEvent);
    };
    ws.onerror = () => {};
    ws.onclose = (e) => {
      status(false);
      ws = null;
      if (stopped || e.code === 4003) return; // signed out or bad token: the app starts a new client
      timer = setTimeout(open, Math.min(30_000, 1000 * 2 ** retry++));
    };
  };
  open();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    ws?.close();
    status(false);
  };
}
