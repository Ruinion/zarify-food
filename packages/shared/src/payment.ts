import { CURRENCIES, type CurrencyCode } from "./currency.js";
import type { Money } from "./money.js";
import type { OrderStatus } from "./order.js";

/** Cash on delivery is the primary method; card is secondary. */
export type PaymentMethod = "cash" | "card";

export function initialOrderStatus(method: PaymentMethod): OrderStatus {
  return method === "card" ? "awaiting_payment" : "placed";
}

export interface CashDetails {
  /** Bill the customer will pay with, so the courier brings change. */
  changeFrom?: Money;
}

/** Returns the change the courier must bring, or an error message. */
export function changeDue(total: Money, details: CashDetails): Money | { error: string } {
  if (!details.changeFrom) return { amount: 0, currency: total.currency };
  if (details.changeFrom.currency !== total.currency) return { error: "currency_mismatch" };
  if (details.changeFrom.amount < total.amount) return { error: "change_from_less_than_total" };
  return { amount: details.changeFrom.amount - total.amount, currency: total.currency };
}

/**
 * Whether a courier can take a cash order without exceeding the cash they may hold.
 * `cashOnHand` is cash already collected and not yet handed in.
 */
/** The courier's own cash limit, else their city's, else the currency's usual one. */
export function courierCashLimit(own: number | null | undefined, city: number | null | undefined, currency: CurrencyCode): number {
  return own ?? city ?? CURRENCIES[currency].courierCashLimit;
}

export function courierCanTakeCashOrder(cashOnHand: Money, orderTotal: Money, cashLimit: Money): boolean {
  return cashOnHand.amount + orderTotal.amount <= cashLimit.amount;
}

/** Card acquirer integration point; the concrete provider is chosen later. */
export interface PaymentProvider {
  readonly id: string;
  createPayment(input: { orderId: string; amount: Money; returnUrl?: string }): Promise<{
    providerPaymentId: string;
    redirectUrl?: string;
  }>;
  capture(providerPaymentId: string, amount?: Money): Promise<void>;
  void(providerPaymentId: string): Promise<void>;
  refund(providerPaymentId: string, amount: Money): Promise<void>;
  parseWebhook(headers: Record<string, string>, body: string): Promise<{
    providerPaymentId: string;
    event: "authorized" | "captured" | "failed" | "refunded";
  }>;
}
