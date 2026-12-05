import type { CurrencyCode, LocalizedText, OrderStatus } from "@zarify/shared";

export interface User {
  id: string;
  phone: string;
  name: string;
  role: "customer" | "courier" | "store_staff" | "admin";
}

type Person = { name: string; phone: string };

export interface AdminSummary {
  today: Partial<Record<CurrencyCode, { orders: number; delivered: number; revenue: number }>>;
  active: Partial<Record<OrderStatus, number>>;
  couriers: { online: number; pending: number };
  stores: { open: number; total: number };
  courierCash: Partial<Record<CurrencyCode, number>>;
}

export interface AdminOrderRow {
  id: string;
  number: number;
  status: OrderStatus;
  currency: CurrencyCode;
  fulfillment: "delivery" | "pickup";
  deliveryMode: "platform" | "own";
  payment: "cash" | "card";
  total: number;
  createdAt: string;
  store: { id: string; name: string };
  customer: Person;
  courier: { userId: string; user: Person } | null;
}

export interface AdminOrder extends AdminOrderRow {
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  tip: number;
  changeFrom: number | null;
  promoCode: string | null;
  comment: string;
  cancelReason: string | null;
  scheduledFor: string | null;
  distanceKm: number;
  address: { street: string; entrance?: string; floor?: string; flat?: string; intercom?: string; comment?: string } | null;
  items: { id: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; unitPrice: number; lineTotal: number }[];
  events: { id: string; from: OrderStatus | null; to: OrderStatus; actor: string; createdAt: string }[];
  ledger: { id: string; fromParty: string; toParty: string; amount: number; reason: string; currency: CurrencyCode }[];
  rating: { food: number; courier: number | null; tags: string[]; comment: string } | null;
}

export interface AdminCourier {
  userId: string;
  kind: "platform" | "store";
  status: "pending" | "active" | "blocked";
  online: boolean;
  vehicle: string;
  cashLimit: number;
  locationAt: string | null;
  user: Person & { blocked: boolean };
  store: { id: string; name: string } | null;
  openCash: { currency: CurrencyCode; amount: number }[];
  activeOrders: number;
}

export interface AdminStore {
  id: string;
  slug: string;
  name: string;
  isOpen: boolean;
  deliveryMode: "platform" | "own";
  platformFallback: boolean;
  minOrder: number;
  rating: number;
  ratingCount: number;
  address: LocalizedText;
  cuisine: LocalizedText;
  partner: { id: string; type: "restaurant" | "shop"; commissionPercent: number };
  city: { currency: CurrencyCode };
  _count: { staff: number; couriers: number };
  /** Per currency: positive means Zarify owes the venue. */
  balance: Partial<Record<CurrencyCode, number>>;
}

export interface StaffMember {
  userId: string;
  storeId: string;
  role: "owner" | "manager" | "cashier";
  user: { id: string } & Person;
}

export interface LedgerRow {
  id: string;
  fromParty: string;
  toParty: string;
  amount: number;
  currency: CurrencyCode;
  reason: string;
  createdAt: string;
  order: { number: number } | null;
}

export interface Promo {
  code: string;
  title: LocalizedText;
  kind: "percent" | "free_delivery";
  percent: number;
  maxDiscount: number;
  weekday: number | null;
  active: boolean;
}
