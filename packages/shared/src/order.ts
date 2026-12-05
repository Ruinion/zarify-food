export const ORDER_STATUSES = [
  "awaiting_payment", // card only: waiting for hold confirmation
  "created",
  "accepted_by_store",
  "rejected_by_store",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "delivered",
  "failed_delivery",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type Actor = "customer" | "store" | "courier" | "admin" | "system";

export type DeliveryMode = "platform" | "own";

/** Allowed transitions and who may perform them. */
const TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>> = {
  awaiting_payment: { created: ["system"], cancelled: ["customer", "system", "admin"] },
  created: {
    accepted_by_store: ["store", "admin"],
    rejected_by_store: ["store", "admin"],
    cancelled: ["customer", "system", "admin"],
  },
  accepted_by_store: { preparing: ["store", "admin"], cancelled: ["store", "admin"] },
  preparing: { ready_for_pickup: ["store", "admin"], cancelled: ["store", "admin"] },
  ready_for_pickup: { picked_up: ["courier", "admin"], cancelled: ["admin"] },
  picked_up: { delivered: ["courier", "admin"], failed_delivery: ["courier", "admin"] },
  delivered: {},
  failed_delivery: {},
  rejected_by_store: {},
  cancelled: {},
};

export const TERMINAL_STATUSES: readonly OrderStatus[] = ORDER_STATUSES.filter(
  (s) => Object.keys(TRANSITIONS[s]).length === 0,
);

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  return TRANSITIONS[from][to]?.includes(actor) ?? false;
}

export function nextStatuses(from: OrderStatus, actor: Actor): OrderStatus[] {
  return (Object.keys(TRANSITIONS[from]) as OrderStatus[]).filter((to) => canTransition(from, to, actor));
}

export class InvalidTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus, actor: Actor) {
    super(`Transition ${from} -> ${to} is not allowed for ${actor}`);
    this.name = "InvalidTransitionError";
  }
}

export function transition(from: OrderStatus, to: OrderStatus, actor: Actor): OrderStatus {
  if (!canTransition(from, to, actor)) throw new InvalidTransitionError(from, to, actor);
  return to;
}
