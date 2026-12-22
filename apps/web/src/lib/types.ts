import type { CurrencyCode, Locale, LocalizedText, MapClientConfig, MapProviderId, OrderStatus, PayoutAccount, PayoutRequestStatus, Tariff, WeeklyHours } from "@zarify/shared";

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
  /** Orders whose venue has been silent for so long that the admins were told. */
  unanswered: number;
  couriers: { online: number; pending: number };
  stores: { open: number; total: number; applications: number };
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
  cancelCode: string | null;
  /** The customer did not answer, refused it at the door, or never came for it. */
  noShowAt: string | null;
  scheduledFor: string | null;
  distanceKm: number;
  /** distanceKm is along roads (priced by road); false: a straight line. */
  distanceByRoad: boolean;
  address: { street: string; entrance?: string; floor?: string; flat?: string; intercom?: string; comment?: string } | null;
  items: { id: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; unitPrice: number; lineTotal: number; options?: OrderItemOption[] }[];
  events: { id: string; from: OrderStatus | null; to: OrderStatus; actor: string; createdAt: string }[];
  ledger: { id: string; fromParty: string; toParty: string; amount: number; reason: string; currency: CurrencyCode }[];
  rating: { food: number; courier: number | null; tags: string[]; comment: string } | null;
  /** Calls between the customer and the courier through Shaeen Adolt's number. */
  calls?: { id: string; fromUserId: string; createdAt: string }[];
}

export interface AdminCourier {
  userId: string;
  kind: "platform" | "store";
  status: "pending" | "active" | "blocked";
  online: boolean;
  vehicle: string;
  /** What applies to them (null when their city is unknown); `ownCashLimit` is what an admin set for them alone. */
  cashLimit: number | null;
  ownCashLimit: number | null;
  locationAt: string | null;
  /** Customers' average rating of their deliveries, and how many; dispatch weighs it. */
  rating: number;
  ratingCount: number;
  /** The delivery zone admins assigned them to (dispatch offers its orders first); null: anywhere. */
  zone: { id: string; name: LocalizedText } | null;
  /** Offers of the last 14 days and how many they let pass; dispatch weighs it. */
  offers: { total: number; skipped: number };
  user: Person & { blocked: boolean };
  store: { id: string; name: string } | null;
  /** Where they work; null for older accounts (offered orders from any city). */
  city: { id: string; name: LocalizedText; currency: CurrencyCode } | null;
  openCash: { currency: CurrencyCode; amount: number }[];
  activeOrders: number;
  /** Shaeen Adolt couriers: documents still to approve (missing, waiting for review, expired). Null for venue couriers. */
  documents: { missing: number; pending: number; expired: number } | null;
  /** What Shaeen Adolt owes them now, by currency. */
  owed: { currency: CurrencyCode; amount: number }[];
}

export type DocKind = "id_card" | "selfie" | "driver_license" | "vehicle_registration";
export const DOC_KINDS: DocKind[] = ["id_card", "selfie", "driver_license", "vehicle_registration"];

export interface CourierDocument {
  kind: DocKind;
  status: "pending" | "approved" | "rejected";
  rejectReason: string | null;
  expiresAt: string | null;
  reviewedAt: string | null;
  updatedAt: string;
  /** The photo; the link works for 15 minutes. */
  url: string;
}

export interface Payout {
  id: string;
  currency: CurrencyCode;
  amount: number;
  method: "cash" | "transfer" | "from_cash";
  note: string;
  createdAt: string;
}

/** One courier, as the admin's courier page shows them. */
/** A transfer a Shaeen Adolt courier asked for, with the account it goes to. */
export interface PayoutRequest {
  id: string;
  currency: CurrencyCode;
  amount: number;
  status: PayoutRequestStatus;
  account: PayoutAccount;
  failReason: string;
  batchId?: string | null;
  createdAt: string;
  updatedAt: string;
  courier?: { userId: string; user: { name: string; phone: string }; city: { name: LocalizedText } | null };
}

/** A bank file: transfers of one currency for the bank's bulk payments. */
export interface PayoutBatch {
  batchId: string;
  currency: CurrencyCode;
  count: number;
  total: number;
  csv: string;
}

export interface CourierDetail {
  userId: string;
  kind: "platform" | "store";
  status: "pending" | "active" | "blocked";
  online: boolean;
  vehicle: string;
  cashLimit: number | null;
  user: Person & { blocked: boolean; createdAt: string };
  store: { id: string; name: string } | null;
  city: { id: string; name: LocalizedText; currency: CurrencyCode } | null;
  documents: { required: DocKind[]; missing: DocKind[]; documents: CourierDocument[] };
  balance: Partial<Record<CurrencyCode, number>>;
  /** The balance less what open payout requests hold: the most that can be paid out another way. */
  available: Partial<Record<CurrencyCode, number>>;
  payouts: Payout[];
  payoutAccount: PayoutAccount | null;
  requests: PayoutRequest[];
  openCash: { amount: number; currency: CurrencyCode | null };
  deliveries: { id: string; number: number; currency: CurrencyCode; courierPay: number; courierBonus: number; tip: number; payment: "cash" | "card"; updatedAt: string; store: { name: string } }[];
}

/** Extra pay per delivery for Shaeen Adolt couriers of a city. */
export interface BonusRule {
  id: string;
  cityId: string;
  kind: "peak" | "weather";
  amount: number;
  /** Peak: days (0 = Sunday) and hours, city time. */
  weekdays: number[];
  fromMin: number;
  toMin: number;
  from: string;
  to: string;
  /** Weather: from when until when (null: until switched off). */
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  /** Running now. */
  live: boolean;
  createdAt: string;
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
  cityId: string;
  imageUrl: string;
  lat: number;
  lng: number;
  priceLevel: number;
  freeDelivery: boolean;
  discountPercent: number;
  promoText: LocalizedText | null;
  halal: boolean;
  halalCertUntil: string | null;
  partner: { id: string; name: string; type: "restaurant" | "shop"; commissionPercent: number };
  city: { currency: CurrencyCode };
  _count: { staff: number; couriers: number };
  /** Per currency: positive means Shaeen Adolt owes the venue. */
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
  firstOrder: boolean;
  /** Orders one customer may use it for; 0 = any number. */
  perCustomer: number;
  /** Advertised in the app: on its home screen and at checkout. */
  listed: boolean;
  active: boolean;
}

// ---- partner (venue staff) ----

export type StaffRole = "owner" | "manager" | "cashier";

export interface PartnerStore {
  id: string;
  slug: string;
  name: string;
  type: "restaurant" | "shop";
  currency: CurrencyCode;
  isOpen: boolean;
  deliveryMode: "platform" | "own";
  verification: VenueVerification;
}

export interface StoreProfile extends PartnerStore {
  commissionPercent: number;
  timezone: string;
  address: LocalizedText;
  cuisine: LocalizedText;
  minOrder: number;
  hours: WeeklyHours | null;
  role: StaffRole;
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
  changeFrom: number | null;
  comment: string;
  scheduledFor: string | null;
  /** Pre-orders not yet handed to the venue: when they move to New. */
  releaseAt: string | null;
  cancelReason: string | null;
  cancelCode: string | null;
  courierArrivedAt: string | null;
  createdAt: string;
  items: { id: string; name: LocalizedText; quantity: number; unit: "pcs" | "kg"; lineTotal: number; options?: OrderItemOption[] }[];
  /** No phone while calls go through Shaeen Adolt: the venue calls with `canCall` then. */
  customer: { name: string; phone?: string };
  courier: { userId: string; user: Person } | null;
  /** The venue can call the customer through Shaeen Adolt's number now. */
  canCall: boolean;
}

export interface PartnerSummary {
  isOpen: boolean;
  counts: { new: number; work: number; ready: number; scheduled: number };
  today: { orders: number; revenue: number; averageCheck: number };
  balance: Partial<Record<CurrencyCode, number>>;
  documentsDue: VenueDocDue[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText | null;
  weightLabel: LocalizedText | null;
  unit: "pcs" | "kg";
  price: number;
  imageUrl: string;
  emoji: string;
  available: boolean;
  sort: number;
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

/** An option as it was chosen, kept on the order. */
export interface OrderItemOption {
  groupId: string;
  group: LocalizedText;
  id: string;
  name: LocalizedText;
  price: number;
}

export interface MenuCategory {
  id: string;
  name: LocalizedText;
  sort: number;
  items: MenuItem[];
}

export interface StoreCourier {
  userId: string;
  online: boolean;
  status: "pending" | "active" | "blocked";
  user: Person;
  openCash: number;
}

export interface SalesReport {
  currency: CurrencyCode;
  commissionPercent: number;
  days: { date: string; orders: number; delivered: number; cancelled: number; revenue: number }[];
  totals: { orders: number; delivered: number; cancelled: number; revenue: number; commission: number; payout: number; averageCheck: number };
  topItems: { name: LocalizedText; quantity: number; unit: "pcs" | "kg"; revenue: number }[];
}

export interface ChatMessage {
  id: string;
  side: "customer" | "courier" | "support";
  senderId: string;
  body: string;
  /** A photo's file name, served at API_URL/files/:name. */
  image: string | null;
  createdAt: string;
}

export interface SupportThread {
  id: string;
  user: { id: string; name: string; phone: string; role: string };
  /** The admin handling the conversation. */
  assignee: { id: string; name: string; phone: string } | null;
  lastMessageAt: string;
  last: ChatMessage | null;
  unread: number;
}

export interface City {
  id: string;
  name: LocalizedText;
  currency: CurrencyCode;
  timezone: string;
  phoneCode: string;
  lat: number;
  lng: number;
  active: boolean;
  tariff: Tariff | null;
  /** Who draws the city's maps and looks up its addresses. */
  mapProvider: MapProviderId;
  /** What the map needs (falls back to OpenStreetMap when the provider has no keys). */
  map: MapClientConfig;
  /** Largest cash order for customers with no order received yet or a recent no-show; 0 = no limit. */
  newCustomerCashMax: number;
  /** No-shows that close cash for a customer; 0 = never. */
  noShowsToBlockCash: number;
  /** Cash its couriers may hold unless they have a limit of their own; null = usual for the currency. */
  courierCashLimit: number | null;
  /** How far venues deliver while the city has no delivery zones. */
  maxDeliveryKm: number;
  _count: { stores: number };
}

export interface Partner {
  id: string;
  name: string;
  type: "restaurant" | "shop";
  commissionPercent: number;
  stores: { id: string; name: string; slug: string }[];
}

export interface AdminUser {
  id: string;
  phone: string;
  name: string;
  role: User["role"];
  blocked: boolean;
  locale: string;
  createdAt: string;
  _count: { orders: number };
  /** Missed deliveries still limiting their cash orders. */
  noShows: number;
}

export interface AuditRow {
  id: string;
  action: string;
  entityId: string | null;
  data: { params?: Record<string, string>; body?: unknown } | null;
  createdAt: string;
  actor: Person;
}

export interface Page<T> {
  total: number;
  page: number;
  pageSize: number;
  rows: T[];
}

export interface CannedReply {
  id: string;
  title: string;
  body: string;
}

/** A road route, [[lat, lng], ...], as the API stores it on an order. */
export type RoutePoints = [number, number][];

// ---------- venue applications ----------

export type VenueVerification = "draft" | "pending" | "changes" | "approved" | "rejected";
export type VenueFileKind = "registration" | "tax_certificate" | "owner_id" | "sanitary" | "halal" | "lease" | "photo_facade" | "photo_hall" | "photo_kitchen";
export type VenueSectionName = "info" | "photos" | "docs" | "legal" | "menu";
export type VenueReviewSectionName = "info" | "legal" | "menu";
export interface VenueSectionReview {
  status: "ok" | "bad";
  reason?: string;
}

export interface VenueDocument {
  kind: VenueFileKind;
  status: "pending" | "approved" | "rejected";
  rejectReason: string | null;
  expiresAt: string | null;
  reviewedAt: string | null;
  updatedAt: string;
  url: string;
  /** An approved venue's newer copy, waiting for a check (or sent back) while this one stays in effect. */
  renewal: { status: "pending" | "rejected"; expiresAt: string | null; rejectReason: string | null; at: string | null; url: string } | null;
}

/** An approved venue's document that expired or runs out soon. */
export interface VenueDocDue {
  kind: VenueFileKind;
  expiresAt: string;
  expired: boolean;
}

export interface VenueApplication {
  id: string;
  /** Approved venues: documents expired or running out. */
  due: VenueDocDue[];
  type: "restaurant" | "shop";
  city: { id: string; name: LocalizedText; lat: number; lng: number; currency: CurrencyCode };
  verification: VenueVerification;
  submittedAt: string | null;
  verifiedAt: string | null;
  verificationNote: string;
  info: { name: string; cuisine: Partial<Record<Locale, string>>; address: Partial<Record<Locale, string>>; lat: number; lng: number; phone: string; imageUrl: string; halal: boolean };
  legal: { legalForm: "" | "llc" | "sole"; legalName: string; taxId: string; bankName: string; bankCode: string; bankAccount: string };
  review: Partial<Record<VenueReviewSectionName, VenueSectionReview>>;
  owners: { id: string; name: string | null; phone: string }[];
  documents: VenueDocument[];
  required: VenueFileKind[];
  menuItems: number;
  menu: { id: string; name: LocalizedText; items: { id: string; name: LocalizedText; description: LocalizedText | null; price: number; unit: "pcs" | "kg"; imageUrl: string }[] }[];
  sections: Record<VenueSectionName, { done: number; of: number }>;
  complete: boolean;
  rejected: string[];
  unchecked: string[];
  approvable: boolean;
  log: { id: string; actor: "partner" | "admin"; action: string; detail: string; createdAt: string }[];
}

export interface VenueApplicationRow {
  id: string;
  name: string;
  type: "restaurant" | "shop";
  city: LocalizedText;
  verification: VenueVerification;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  owner: { name: string | null; phone: string } | null;
  unchecked: number;
  rejected: number;
  /** Approved venues: newer documents waiting for a check, and documents expired or running out. */
  renewals: number;
  due: number;
}
