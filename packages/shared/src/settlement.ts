import type { DeliveryMode, FulfillmentMode } from "./order.js";
import type { PaymentMethod } from "./payment.js";

/**
 * Who owes whom after a delivered order. Parties: courier, store, platform.
 *
 * Cash, platform courier: courier collects cash and owes it to the platform (minus tip, which is theirs);
 *   the platform owes the store its payout.
 * Cash, store's own courier: the cash is counted on the courier's account, the courier hands it
 *   in to the store, then the store and platform settle (store owes commission + service fee).
 * Pickup, cash: the store collects the cash and owes the platform its fees.
 * Card: the platform collected everything; it owes the store its payout and the courier their tip.
 *
 * Promo codes are funded by the platform, free-delivery ones too: a store that delivers itself still gets the
 * fee the code waived. The store keeps the delivery fee only when it delivers itself.
 */
export type Party = "courier" | "store" | "platform";

export interface LedgerEntry {
  from: Party;
  to: Party;
  amount: number; // minor units, > 0
  reason: "cash_collected" | "store_payout" | "platform_fees" | "tip";
}

export interface SettlementInput {
  payment: PaymentMethod;
  fulfillment: FulfillmentMode;
  deliveryMode: DeliveryMode;
  subtotal: number;
  deliveryFee: number;
  /** The fee a free-delivery code waived. */
  waivedDeliveryFee?: number;
  serviceFee: number;
  discount: number;
  tip: number;
  commissionPercent: number;
}

export function settle(i: SettlementInput): LedgerEntry[] {
  const total = i.subtotal + i.deliveryFee + i.serviceFee + i.tip - i.discount;
  const commission = Math.round((i.subtotal * i.commissionPercent) / 100);
  const ownDelivery = i.fulfillment === "delivery" && i.deliveryMode === "own";
  const storeShare = i.subtotal - commission + (ownDelivery ? i.deliveryFee + (i.waivedDeliveryFee ?? 0) : 0);
  const out: LedgerEntry[] = [];
  const add = (from: Party, to: Party, amount: number, reason: LedgerEntry["reason"]) => {
    if (amount > 0) out.push({ from, to, amount, reason });
    else if (amount < 0) out.push({ from: to, to: from, amount: -amount, reason });
  };

  if (i.payment === "card") {
    add("platform", "store", storeShare, "store_payout");
    add("platform", "courier", i.tip, "tip");
    return out;
  }
  if (i.fulfillment === "pickup") {
    add("store", "platform", total - storeShare, "platform_fees");
    return out;
  }
  const cashToHandIn = total - i.tip;
  if (i.deliveryMode === "platform") {
    add("courier", "platform", cashToHandIn, "cash_collected");
    add("platform", "store", storeShare, "store_payout");
  } else {
    add("courier", "store", cashToHandIn, "cash_collected");
    add("store", "platform", cashToHandIn - storeShare, "platform_fees");
  }
  return out;
}

/** Net balance per party (positive = is owed money). */
export function balances(entries: LedgerEntry[]): Record<Party, number> {
  const b: Record<Party, number> = { courier: 0, store: 0, platform: 0 };
  for (const e of entries) {
    b[e.from] -= e.amount;
    b[e.to] += e.amount;
  }
  return b;
}
