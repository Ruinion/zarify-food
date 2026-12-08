import { pollMs } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@zarify/app-kit";
import type { CurrencyCode, LocalizedText, OrderStatus } from "@zarify/shared";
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
  items: { id: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg" }[];
  customer?: { name: string; phone: string };
  /** Offers only: straight-line distance from the courier to the venue. */
  distanceToStoreKm?: number | null;
  /** Offers made to this courier alone (Zarify couriers): when the offer passes to the next courier. */
  offerExpiresAt?: string | null;
}

export interface CourierMe {
  userId: string;
  kind: "platform" | "store";
  status: "pending" | "active" | "blocked";
  vehicle: string;
  online: boolean;
  cashLimit: number;
  /** Last reported position. */
  lat: number | null;
  lng: number | null;
  user: { name: string; phone: string };
  storeName: string | null;
  currency: CurrencyCode;
  activeOrder: CourierOrder | null;
  cashOnHand: number;
  cashToHandIn: number;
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
    refetchInterval: (q) => (q.state.data?.online || q.state.data?.activeOrder ? pollMs(5000) : false),
  });
}

/** Whether location sharing works; offers are shown without distance when it doesn't. */
/** `denied`: no location at all; `foregroundOnly`: shared only while the app is open (no "always" access, or the web). */
export const useLocationState = create<{ denied: boolean; foregroundOnly: boolean }>(() => ({ denied: false, foregroundOnly: false }));
