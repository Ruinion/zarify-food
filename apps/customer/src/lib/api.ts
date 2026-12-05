import type { CurrencyCode, LocalizedText, OrderStatus } from "@zarify/shared";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000/v1";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public body: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;
export function setApiToken(t: string | null) {
  token = t;
}
export function setOnUnauthorized(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data?.code ?? "generic", data ?? {});
  }
  return data as T;
}

// ---- API types (what the customer app uses) ----

export interface User {
  id: string;
  phone: string;
  name: string;
  role: string;
  locale: string;
}

export interface City {
  id: string;
  name: LocalizedText;
  currency: CurrencyCode;
  phoneCode: string;
  lat: number;
  lng: number;
}

export interface StoreCard {
  id: string;
  slug: string;
  name: string;
  type: "restaurant" | "shop";
  cuisine: LocalizedText;
  address: LocalizedText;
  imageUrl: string;
  rating: number;
  ratingCount: number;
  priceLevel: number;
  minOrder: number;
  freeDelivery: boolean;
  promoText: LocalizedText | null;
  halal: boolean;
  isOpen: boolean;
  currency: CurrencyCode;
  distanceKm: number;
  etaMinutes: [number, number];
  deliveryFeeFrom: number;
}

export interface MenuItem {
  id: string;
  name: LocalizedText;
  description: LocalizedText | null;
  weightLabel: LocalizedText | null;
  unit: "pcs" | "kg";
  price: number;
  imageUrl: string;
  emoji: string;
  tag: string;
  available: boolean;
}

export interface StoreDetail {
  id: string;
  slug: string;
  name: string;
  cuisine: LocalizedText;
  address: LocalizedText;
  imageUrl: string;
  rating: number;
  ratingCount: number;
  minOrder: number;
  freeDelivery: boolean;
  discountPercent: number;
  promoText: LocalizedText | null;
  isOpen: boolean;
  lat: number;
  lng: number;
  city: City;
  partner: { type: "restaurant" | "shop" };
  categories: { id: string; name: LocalizedText; items: MenuItem[] }[];
}

export interface Address {
  id?: string;
  label?: string;
  street: string;
  lat: number;
  lng: number;
  entrance: string;
  floor: string;
  flat: string;
  intercom: string;
  comment: string;
}

export interface Quote {
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  tip: number;
  total: number;
  belowMinimumBy: number;
  toFreeDelivery: number;
  distanceKm: number;
  currency: CurrencyCode;
}

export interface Order {
  id: string;
  number: number;
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  currency: CurrencyCode;
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  tip: number;
  total: number;
  distanceKm: number;
  scheduledFor: string | null;
  address: Address | null;
  leaveAtDoor: boolean;
  comment: string;
  createdAt: string;
  storeId: string;
  store: { id: string; name: string; address: LocalizedText; slug: string; partnerId: string };
  items: { id: string; menuItemId: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; lineTotal: number }[];
  events: { to: OrderStatus; createdAt: string }[];
  rating: { food: number } | null;
  courier?: { user: { name: string } } | null;
}

export interface OrderInput {
  storeId: string;
  items: { menuItemId: string; quantity: number }[];
  fulfillment: "delivery" | "pickup";
  payment: "cash";
  address?: Omit<Address, "id" | "label">;
  leaveAtDoor: boolean;
  scheduledFor?: string;
  replacePolicy: "call" | "replace" | "remove";
  comment: string;
  tip: number;
  promoCode?: string;
  changeFrom?: number;
}
