import { pollMs } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@zarify/app-kit";
import type { CurrencyCode, LocalizedText, OrderStatus } from "@zarify/shared";
import { useAuth, useSettings } from "./state";

// ---- API types for the partner (venue staff) section ----

export interface PartnerStore {
  id: string;
  slug: string;
  name: string;
  type: "restaurant" | "shop";
  currency: CurrencyCode;
  isOpen: boolean;
  deliveryMode: "platform" | "own";
  address: LocalizedText;
  /** A venue that signed up by itself takes orders once an admin approves its application (on the partner web). */
  verification: "draft" | "pending" | "changes" | "approved" | "rejected";
}

export interface PartnerOrder {
  id: string;
  number: number;
  status: OrderStatus;
  currency: CurrencyCode;
  fulfillment: "delivery" | "pickup";
  deliveryMode: "platform" | "own";
  payment: "cash" | "card";
  subtotal: number;
  total: number;
  tip: number;
  changeFrom: number | null;
  comment: string;
  scheduledFor: string | null;
  releaseAt: string | null;
  cancelReason: string | null;
  cancelCode: string | null;
  courierArrivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: { id: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; lineTotal: number; options?: { name: LocalizedText }[] }[];
  /** No phone while calls go through Shaeen Adolt: the venue calls with `canCall` then. */
  customer: { name: string; phone?: string };
  courier: { userId: string; user: { name: string; phone: string } } | null;
  /** The venue can call the customer through Shaeen Adolt's number now. */
  canCall: boolean;
}

export interface PartnerSummary {
  isOpen: boolean;
  counts: { new: number; work: number; ready: number; scheduled: number };
  today: { orders: number; revenue: number; averageCheck: number };
  rating: number;
  ratingCount: number;
  /** Per currency: positive means Shaeen Adolt owes the venue. */
  balance: Partial<Record<CurrencyCode, number>>;
  /** Approved venues' documents expired or running out; new ones are sent on the partner web. */
  documentsDue: { kind: string; expiresAt: string; expired: boolean }[];
}

export interface PartnerMenuItem {
  id: string;
  name: LocalizedText;
  price: number;
  available: boolean;
  emoji: string;
  weightLabel: LocalizedText | null;
}

export interface PartnerCategory {
  id: string;
  name: LocalizedText;
  items: PartnerMenuItem[];
}

export interface StoreCourier {
  userId: string;
  online: boolean;
  status: "pending" | "active" | "blocked";
  user: { name: string; phone: string };
  openCash: number;
}

/** "scheduled": pre-orders not yet handed to the venue. */
export type OrderTab = "new" | "work" | "ready" | "done" | "scheduled";

/** The staff member's venues; the chosen one (or the first) is the current venue. */
export function usePartnerStores() {
  const staff = useAuth((s) => s.user?.role === "store_staff");
  const chosen = useSettings((s) => s.partnerStoreId);
  const q = useQuery({ queryKey: ["partner", "stores"], queryFn: () => api<PartnerStore[]>("/partner/stores"), enabled: staff });
  const store = q.data?.find((s) => s.id === chosen) ?? q.data?.[0] ?? null;
  return { ...q, store };
}

/** Tab counters and today's figures; polled so new orders show up (realtime comes later). */
export function usePartnerSummary(storeId: string | undefined) {
  return useQuery({
    queryKey: ["partner", "summary", storeId],
    queryFn: () => api<PartnerSummary>(`/partner/stores/${storeId}/summary`),
    enabled: !!storeId,
    refetchInterval: () => pollMs(5000),
  });
}
