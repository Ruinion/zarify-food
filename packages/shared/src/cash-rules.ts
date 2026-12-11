/**
 * Cash orders by a customer's record, per city: a new customer (no order received yet) or one who recently
 * missed a delivery may pay cash only up to a limit, and after enough missed deliveries cash is closed.
 */
export interface CashRules {
  /** Largest cash order total (minor units, the city's currency) for such customers; 0 = no limit. */
  newCustomerCashMax: number;
  /** Missed deliveries after which the customer can't pay cash; 0 = never closed. */
  noShowsToBlockCash: number;
}

export const DEFAULT_CASH_RULES: CashRules = { newCustomerCashMax: 0, noShowsToBlockCash: 2 };

/** A missed delivery counts this long, unless an admin has forgiven it sooner. */
export const NO_SHOW_DAYS = 180;

export interface CashRecord {
  /** Orders the customer received (delivered or collected), anywhere. */
  received: number;
  /** Missed deliveries still counting (in the last NO_SHOW_DAYS, after an admin's reset). */
  noShows: number;
}

export type CashAllowance =
  | { blocked: true; noShows: number }
  | { blocked: false; limit: number | null; reason: "new" | "no_show" | null };

export function cashAllowance(rules: CashRules, r: CashRecord): CashAllowance {
  if (rules.noShowsToBlockCash > 0 && r.noShows >= rules.noShowsToBlockCash) return { blocked: true, noShows: r.noShows };
  const reason = r.noShows > 0 ? "no_show" : r.received === 0 ? "new" : null;
  if (!reason || rules.newCustomerCashMax <= 0) return { blocked: false, limit: null, reason: null };
  return { blocked: false, limit: rules.newCustomerCashMax, reason };
}

/** Why a cash order of this total can't be placed, or null if it can. */
export function cashRefusal(a: CashAllowance, total: number): { code: "cash_blocked" } | { code: "cash_order_limit"; limit: number; reason: "new" | "no_show" } | null {
  if (a.blocked) return { code: "cash_blocked" };
  if (a.limit != null && a.reason && total > a.limit) return { code: "cash_order_limit", limit: a.limit, reason: a.reason };
  return null;
}
