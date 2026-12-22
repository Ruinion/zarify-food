import { CURRENCIES, type CurrencyCode } from "./currency.js";
import type { FulfillmentMode } from "./order.js";

/**
 * Checkout pricing. All amounts are integer minor units (cents) of the market currency.
 * Each city has its own tariff in its currency (admin web → Cities); the default mirrors the USD prototype.
 */
export interface Tariff {
  baseDeliveryFee: number; // prototype: $0.49
  includedKm: number; // prototype: 1.5 km included in base fee
  perKmFee: number; // prototype: $0.30 per km beyond includedKm
  freeDeliveryFrom: number; // prototype: free delivery from $20 subtotal; 0 = never free by order size
  serviceFee: number; // prototype: $0.29, delivery only
  courierBasePay: number; // what a Shaeen Adolt courier earns per delivery (venue couriers are paid by their venue)
  courierPerKm: number; // plus this per km from the venue to the customer
}

export const DEFAULT_TARIFF: Tariff = {
  baseDeliveryFee: 49,
  includedKm: 1.5,
  perKmFee: 30,
  freeDeliveryFrom: 2000,
  serviceFee: 29,
  courierBasePay: 150,
  courierPerKm: 0,
};

/** A Shaeen Adolt courier's pay for one delivery of `distanceKm` (venue to customer). */
export function courierPay(distanceKm: number, t: Tariff = DEFAULT_TARIFF): number {
  return t.courierBasePay + Math.round(Math.max(0, distanceKm) * t.courierPerKm);
}

/** A city's stored tariff (possibly partial or missing) with defaults filled in. */
export function cityTariff(t?: Partial<Tariff> | null): Tariff {
  return { ...DEFAULT_TARIFF, ...(t ?? {}) };
}

export type Promo =
  /** `maxDiscount` 0: no cap. */
  | { kind: "percent"; percent: number; maxDiscount: number }
  | { kind: "free_delivery" };

export interface PricingInput {
  subtotal: number;
  distanceKm: number;
  mode: FulfillmentMode;
  storeFreeDelivery?: boolean;
  minOrder?: number;
  tip?: number;
  promo?: Promo;
  tariff?: Tariff;
}

export interface PricingResult {
  subtotal: number;
  deliveryFee: number;
  /** The delivery fee a free-delivery code waived (0 when delivery was free anyway). */
  waivedDeliveryFee: number;
  serviceFee: number;
  discount: number;
  tip: number;
  total: number;
  /** Amount missing to reach the store's minimum order (0 if satisfied). */
  belowMinimumBy: number;
  /** Amount to add for free delivery (0 if already free or pickup). */
  toFreeDelivery: number;
}

export function deliveryFee(subtotal: number, distanceKm: number, storeFreeDelivery = false, t: Tariff = DEFAULT_TARIFF): number {
  if (storeFreeDelivery || (t.freeDeliveryFrom > 0 && subtotal >= t.freeDeliveryFrom)) return 0;
  return t.baseDeliveryFee + Math.round(Math.max(0, distanceKm - t.includedKm) * t.perKmFee);
}

export function priceOrder(i: PricingInput): PricingResult {
  const t = i.tariff ?? DEFAULT_TARIFF;
  const isDelivery = i.mode === "delivery";
  const fullFee = isDelivery ? deliveryFee(i.subtotal, i.distanceKm, i.storeFreeDelivery, t) : 0;
  const waivedDeliveryFee = i.promo?.kind === "free_delivery" ? fullFee : 0;
  const fee = fullFee - waivedDeliveryFee;
  const serviceFee = isDelivery ? t.serviceFee : 0;
  const discount =
    i.promo?.kind === "percent" ? Math.min(Math.round((i.subtotal * i.promo.percent) / 100), i.promo.maxDiscount || Infinity) : 0;
  const tip = isDelivery ? (i.tip ?? 0) : 0;
  const total = i.subtotal + fee + serviceFee + tip - discount;
  const toFreeDelivery = isDelivery && fee > 0 && !i.storeFreeDelivery && t.freeDeliveryFrom > 0 ? Math.max(0, t.freeDeliveryFrom - i.subtotal) : 0;
  return {
    subtotal: i.subtotal,
    deliveryFee: fee,
    waivedDeliveryFee,
    serviceFee,
    discount,
    tip,
    total,
    belowMinimumBy: Math.max(0, (i.minOrder ?? 0) - i.subtotal),
    toFreeDelivery,
  };
}

/**
 * What a dish or an extra costs with the venue's menu discount, rounded to the smallest amount the currency
 * shows. The venue pays for this discount: its subtotal, and Shaeen Adolt's commission on it, are counted after it.
 */
export function discountedPrice(price: number, percent: number, currency: CurrencyCode): number {
  if (percent <= 0 || price <= 0) return price;
  const { decimals, displayDecimals } = CURRENCIES[currency];
  const unit = 10 ** (decimals - displayDecimals);
  return Math.max(unit, Math.round((price * (100 - percent)) / 100 / unit) * unit);
}

/** Quantity step: weight items (kg) go in 0.5 kg steps, piece items in 1. */
export function quantityStep(unit: "pcs" | "kg"): number {
  return unit === "kg" ? 0.5 : 1;
}

/** Line total for a quantity that may be fractional (kg). */
export function lineTotal(unitPrice: number, quantity: number): number {
  return Math.round(unitPrice * quantity);
}

/** Platform commission from store revenue (prototype: 15%). */
export function storePayout(revenue: number, commissionPercent = 15): { commission: number; payout: number } {
  const commission = Math.round((revenue * commissionPercent) / 100);
  return { commission, payout: revenue - commission };
}
