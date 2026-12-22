import { pollMs } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@zarify/app-kit";
import type { CurrencyCode, LocalizedText, OrderStatus, PayoutAccount, PayoutRequestStatus } from "@zarify/shared";
import { create } from "zustand";
import { useAuth } from "./state";

// ---- API types for the courier section ----

export interface StoreRef {
  id: string;
  name: string;
  address: LocalizedText;
  lat: number;
  lng: number;
}

export interface DeliveryAddress {
  street: string;
  entrance?: string;
  floor?: string;
  flat?: string;
  intercom?: string;
  comment?: string;
  lat: number;
  lng: number;
}

export interface CourierOrder {
  id: string;
  number: number;
  cityId: string;
  status: OrderStatus;
  currency: CurrencyCode;
  payment: "cash" | "card";
  total: number;
  tip: number;
  changeFrom: number | null;
  distanceKm: number;
  address: DeliveryAddress | null;
  leaveAtDoor: boolean;
  comment: string;
  courierArrivedAt: string | null;
  createdAt: string;
  store: StoreRef;
  items: { id: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; options?: { name: LocalizedText }[] }[];
  /** The customer's phone is missing when calls go through Shaeen Adolt's number (then `canCall`). */
  customer?: { name: string; phone?: string };
  canCall?: boolean;
  /** Offers only: straight-line distance from the courier to the venue. */
  distanceToStoreKm?: number | null;
  /** Offers made to this courier alone (Shaeen Adolt couriers): when the offer passes to the next courier. */
  offerExpiresAt?: string | null;
  /** Offers to Shaeen Adolt couriers: the peak-hour or bad-weather bonus they get if they take it now. */
  bonus?: number;
  /** The road from the venue to the customer, [[lat, lng], ...], when the router found one. */
  route?: [number, number][] | null;
}

export type DocKind = "id_card" | "selfie" | "driver_license" | "vehicle_registration";

/** A bonus running now in the courier's city: extra pay per delivery. */
export interface LiveBonus {
  id: string;
  kind: "peak" | "weather";
  amount: number;
  /** When it stops (null: until switched off). */
  until: string | null;
}

export interface CourierMe {
  userId: string;
  kind: "platform" | "store";
  status: "pending" | "active" | "blocked";
  vehicle: string;
  /** The delivery zone admins assigned them to: its orders are offered to them first. */
  zone: { name: LocalizedText } | null;
  online: boolean;
  cashLimit: number;
  /** Last reported position. */
  lat: number | null;
  lng: number | null;
  user: { name: string; phone: string };
  storeName: string | null;
  currency: CurrencyCode;
  /** Orders to deliver now, oldest first: one for Shaeen Adolt's couriers, maybe several for a venue's. */
  activeOrders: CourierOrder[];
  cashOnHand: number;
  cashToHandIn: number;
  /** Shaeen Adolt couriers: documents still needed before approval (never sent, sent back, waiting for review or expired), and which of them are which. */
  documents: { missing: DocKind[]; expired: DocKind[]; rejected: DocKind[]; pending: DocKind[] } | null;
  bonuses: LiveBonus[];
}

export interface CourierDocument {
  kind: DocKind;
  status: "pending" | "approved" | "rejected";
  rejectReason: string | null;
  expiresAt: string | null;
  updatedAt: string;
  /** The photo; the link works for 15 minutes. */
  url: string;
}

export interface CourierDocuments {
  required: DocKind[];
  missing: DocKind[];
  documents: CourierDocument[];
}

export interface Payouts {
  /** What Shaeen Adolt owes now, by currency. */
  balance: Partial<Record<CurrencyCode, number>>;
  /** The balance less open payout requests: what can still be asked for. */
  available: Partial<Record<CurrencyCode, number>>;
  /** Where transfers go; null until the courier adds it. */
  account: PayoutAccount | null;
  payouts: { id: string; currency: CurrencyCode; amount: number; method: "cash" | "transfer" | "from_cash"; note: string; createdAt: string }[];
  requests: PayoutRequest[];
}

/** A transfer the courier asked for. */
export interface PayoutRequest {
  id: string;
  currency: CurrencyCode;
  amount: number;
  status: PayoutRequestStatus;
  account: PayoutAccount;
  failReason: string;
  createdAt: string;
}

export interface CashSummary {
  to: "store" | "platform";
  storeName: string | null;
  currency: CurrencyCode;
  cashLimit: number;
  cashOnHand: number;
  openTotal: number;
  open: { id: string; amount: number; currency: CurrencyCode; createdAt: string; orderNumber: number | null; storeName: string | null }[];
  handIns: { id: string; amount: number; currency: CurrencyCode; createdAt: string }[];
}

export interface Earning {
  id: string;
  number: number;
  tip: number;
  pay: number;
  bonus: number;
  total: number;
  currency: CurrencyCode;
  updatedAt: string;
  store: { name: string };
}

/** Courier profile, active order and cash; polled while working (realtime updates come later). */
export function useCourierMe() {
  return useQuery({
    queryKey: ["courier", "me"],
    queryFn: () => api<CourierMe>("/courier/me"),
    enabled: useAuth((s) => s.user?.role === "courier"),
    refetchInterval: (q) => (q.state.data?.online || q.state.data?.activeOrders.length ? pollMs(5000) : false),
  });
}

/** Whether location sharing works; offers are shown without distance when it doesn't. */
/** `denied`: no location at all; `foregroundOnly`: shared only while the app is open (no "always" access, or the web). */
export const useLocationState = create<{ denied: boolean; foregroundOnly: boolean }>(() => ({ denied: false, foregroundOnly: false }));
