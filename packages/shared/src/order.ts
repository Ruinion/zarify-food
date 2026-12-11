/**
 * Order lifecycle, aligned with the prototype (docs/prototype/ZarifyFood.html):
 * placed → cooking → ready → picked_up → delivered   (delivery)
 * placed → cooking → ready → delivered               (pickup: store hands over)
 */
export const ORDER_STATUSES = [
  "awaiting_payment", // card only: waiting for hold confirmation
  "placed", // waiting for store to accept
  "cooking", // accepted; restaurant cooks / shop assembles
  "ready", // ready for courier or customer pickup
  "picked_up", // courier is on the way
  "delivered", // delivered or handed over at pickup
  "failed_delivery",
  "rejected", // store declined
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type Actor = "customer" | "store" | "courier" | "admin" | "system";

/** How the customer receives the order. */
export type FulfillmentMode = "delivery" | "pickup";

/** Who delivers a delivery order: platform couriers or the store's own. */
export type DeliveryMode = "platform" | "own";

type Rules = Partial<Record<OrderStatus, Actor[]>>;

const COMMON: Record<OrderStatus, Rules> = {
  awaiting_payment: { placed: ["system"], cancelled: ["customer", "system", "admin"] },
  // Customer can cancel free of charge only until the store starts cooking.
  placed: { cooking: ["store", "admin", "system"], rejected: ["store", "admin"], cancelled: ["customer", "system", "admin"] },
  cooking: { ready: ["store", "admin", "system"], cancelled: ["store", "admin"] },
  ready: { cancelled: ["admin"] },
  picked_up: { delivered: ["courier", "admin"], failed_delivery: ["courier", "admin"] },
  delivered: {},
  failed_delivery: {},
  rejected: {},
  cancelled: {},
};

function rules(from: OrderStatus, mode: FulfillmentMode): Rules {
  if (from !== "ready") return COMMON[from];
  return mode === "delivery"
    ? { ...COMMON.ready, picked_up: ["courier", "admin"] }
    : // A pickup order the customer never collects is closed as not handed over.
      { ...COMMON.ready, delivered: ["store", "admin"], failed_delivery: ["store", "admin"] };
}

export const TERMINAL_STATUSES: readonly OrderStatus[] = ["delivered", "failed_delivery", "rejected", "cancelled"];
export const ACTIVE_STATUSES: readonly OrderStatus[] = ORDER_STATUSES.filter((s) => !TERMINAL_STATUSES.includes(s));

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor, mode: FulfillmentMode = "delivery"): boolean {
  return rules(from, mode)[to]?.includes(actor) ?? false;
}

export function nextStatuses(from: OrderStatus, actor: Actor, mode: FulfillmentMode = "delivery"): OrderStatus[] {
  return (Object.keys(rules(from, mode)) as OrderStatus[]).filter((to) => canTransition(from, to, actor, mode));
}

/** Progress steps shown in the customer tracking screen. */
export function trackingSteps(mode: FulfillmentMode): OrderStatus[] {
  return mode === "delivery" ? ["placed", "cooking", "ready", "picked_up", "delivered"] : ["placed", "cooking", "ready", "delivered"];
}

export class InvalidTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus, actor: Actor) {
    super(`Transition ${from} -> ${to} is not allowed for ${actor}`);
    this.name = "InvalidTransitionError";
  }
}

export function transition(from: OrderStatus, to: OrderStatus, actor: Actor, mode: FulfillmentMode = "delivery"): OrderStatus {
  if (!canTransition(from, to, actor, mode)) throw new InvalidTransitionError(from, to, actor);
  return to;
}
