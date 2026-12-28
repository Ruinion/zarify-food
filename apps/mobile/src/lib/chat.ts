import { useQuery } from "@tanstack/react-query";
import { pollMs } from "@zarify/shared";
import { api } from "./api";
import { useAuth } from "./state";

export type ChatSide = "customer" | "courier" | "support";

export interface ChatMessage {
  id: string;
  side: ChatSide;
  senderId: string;
  body: string;
  /** A photo's file name (see fileUrl), or null. */
  image: string | null;
  createdAt: string;
}

export interface OrderChat {
  side: ChatSide;
  /** False before a courier is assigned and after the order ends: history only. */
  open: boolean;
  /** The order's number, for a report to support. Missing from servers older than this app. */
  number?: number;
  messages: ChatMessage[];
}

/** Unread messages for badges: the support thread and each order chat. */
export function useUnread() {
  const signedIn = !!useAuth((s) => s.token);
  return useQuery({
    queryKey: ["chat", "unread"],
    queryFn: () => api<{ support: number; orders: Record<string, number> }>("/me/chats/unread"),
    enabled: signedIn,
    refetchInterval: () => pollMs(30_000),
  });
}
