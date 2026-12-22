import type { Actor, CashAllowance, CurrencyCode, LocalizedText, MapClientConfig, OrderStatus, Tariff } from "@zarify/shared";

import { api, configureApi } from "@zarify/app-kit";

export { api, ApiError, setApiToken, setOnUnauthorized } from "@zarify/app-kit";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000/v1";
/** The partner web, where venues sign up and fill in their application. */
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3001";
configureApi(API_URL);

// ---- API types (what the customer app uses) ----

export interface User {
  id: string;
  phone: string;
  name: string;
  role: "customer" | "courier" | "store_staff" | "admin";
  locale: string;
}

export interface City {
  id: string;
  name: LocalizedText;
  currency: CurrencyCode;
  phoneCode: string;
  lat: number;
  lng: number;
  /** Delivery prices in the city's currency (defaults filled in by the API). */
  tariff: Tariff;
  /** How its maps are drawn (provider, tiles, keys). */
  map?: MapClientConfig;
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
  /** False when the chosen address is outside every delivery zone of the city (pickup still works). */
  delivers?: boolean;
}

export interface MenuItem {
  id: string;
  name: LocalizedText;
  description: LocalizedText | null;
  weightLabel: LocalizedText | null;
  unit: "pcs" | "kg";
  /** What the customer pays: with the venue's discount, if it has one. */
  price: number;
  /** The price without the discount, when there is one. */
  oldPrice?: number | null;
  imageUrl: string;
  emoji: string;
  tag: string;
  available: boolean;
  /** Sizes and extras; only dishes sold by the piece have them. */
  optionGroups?: MenuOptionGroup[];
}

export interface MenuOption {
  id: string;
  name: LocalizedText;
  price: number;
  available: boolean;
}

export interface MenuOptionGroup {
  id: string;
  name: LocalizedText;
  min: number;
  max: number;
  options: MenuOption[];
}

/** An option as the customer chose it, kept on the order. */
export interface OrderItemOption {
  groupId: string;
  group: LocalizedText;
  id: string;
  name: LocalizedText;
  price: number;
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
  /** The venue says so and its certificate has not run out. */
  halal: boolean;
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
  /** distanceKm is along roads (else a straight line: the router was not available). */
  distanceByRoad: boolean;
  currency: CurrencyCode;
  /** What this customer may pay in cash (null when paying by card). */
  cash: CashAllowance | null;
}

/** A promo code the app shows. */
export interface Promo {
  code: string;
  title: LocalizedText;
  kind: "percent" | "free_delivery";
  weekday: number | null;
  firstOrder: boolean;
}

export interface Order {
  id: string;
  number: number;
  cityId: string;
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
  store: { id: string; name: string; address: LocalizedText; slug: string; lat: number; lng: number };
  items: { id: string; menuItemId: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; lineTotal: number; options?: OrderItemOption[] }[];
  events: { to: OrderStatus; actor: Actor; createdAt: string }[];
  /** Why it was closed: a usual reason's code, and what was written or chosen in that person's language. */
  cancelCode: string | null;
  cancelReason: string | null;
  rating: { food: number } | null;
  /** For the customer: the courier's position only while the order is on its way and the fix is fresh. */
  courier?: { user: { name: string }; vehicle?: string; location?: { lat: number; lng: number; at: string } | null } | null;
  /** The road from the venue to the address, [[lat, lng], ...], when the router found one. */
  route?: [number, number][] | null;
  /** Whether the customer can call the courier now, through Shaeen Adolt's number. */
  canCall?: boolean;
}

export interface OrderInput {
  storeId: string;
  items: { menuItemId: string; quantity: number; options?: string[] }[];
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
  /** The same for every try of one checkout, so a retry never makes a second order. */
  key?: string;
}

/** Call the other side of an order (the courier, or the customer) through Shaeen Adolt's number: it rings you back and connects you. */
export function callThroughZarify(orderId: string) {
  return api<{ ok: true }>(`/orders/${orderId}/call`, { method: "POST" });
}
