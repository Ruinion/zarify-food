import { describe, expect, it } from "vitest";
import {
  canTransition, changeDue, courierCanTakeCashOrder, deliveryFee, initialOrderStatus, isRtl, lineTotal, money,
  nextStatuses, priceOrder, storePayout, sum, trackingSteps, transition, TERMINAL_STATUSES,
} from "./index.js";

describe("order state machine", () => {
  it("delivery happy path", () => {
    let s = initialOrderStatus("cash");
    s = transition(s, "cooking", "store");
    s = transition(s, "ready", "store");
    s = transition(s, "picked_up", "courier");
    s = transition(s, "delivered", "courier");
    expect(s).toBe("delivered");
  });
  it("pickup: store hands over, no courier", () => {
    expect(canTransition("ready", "delivered", "store", "pickup")).toBe(true);
    expect(canTransition("ready", "picked_up", "courier", "pickup")).toBe(false);
    expect(canTransition("ready", "delivered", "store", "delivery")).toBe(false);
  });
  it("card orders wait for payment", () => {
    expect(initialOrderStatus("card")).toBe("awaiting_payment");
    expect(canTransition("awaiting_payment", "cooking", "store")).toBe(false);
  });
  it("customer cancels only before cooking", () => {
    expect(canTransition("placed", "cancelled", "customer")).toBe(true);
    expect(canTransition("cooking", "cancelled", "customer")).toBe(false);
  });
  it("enforces actors and terminal states", () => {
    expect(canTransition("placed", "cooking", "courier")).toBe(false);
    expect(() => transition("delivered", "cancelled", "admin")).toThrow();
    expect(nextStatuses("placed", "customer")).toEqual(["cancelled"]);
    for (const s of TERMINAL_STATUSES) expect(nextStatuses(s, "admin")).toEqual([]);
  });
  it("tracking steps", () => {
    expect(trackingSteps("pickup")).not.toContain("picked_up");
    expect(trackingSteps("delivery")).toHaveLength(5);
  });
});

describe("pricing (prototype rules, cents)", () => {
  it("delivery fee by distance and free threshold", () => {
    expect(deliveryFee(1000, 1.0)).toBe(49);
    expect(deliveryFee(1000, 2.5)).toBe(79);
    expect(deliveryFee(2000, 5)).toBe(0);
    expect(deliveryFee(500, 3, true)).toBe(0);
  });
  it("full checkout with promo and tip", () => {
    const r = priceOrder({ subtotal: 1500, distanceKm: 2.5, mode: "delivery", tip: 100, minOrder: 800,
      promo: { kind: "percent", percent: 10, maxDiscount: 500 } });
    expect(r).toMatchObject({ deliveryFee: 79, serviceFee: 29, discount: 150, tip: 100, total: 1500 + 79 + 29 + 100 - 150,
      belowMinimumBy: 0, toFreeDelivery: 500 });
  });
  it("percent promo is capped", () => {
    expect(priceOrder({ subtotal: 10000, distanceKm: 1, mode: "delivery", promo: { kind: "percent", percent: 15, maxDiscount: 600 } }).discount).toBe(600);
  });
  it("pickup has no delivery, service fee or tip", () => {
    const r = priceOrder({ subtotal: 700, distanceKm: 3, mode: "pickup", tip: 100, minOrder: 800 });
    expect(r).toMatchObject({ deliveryFee: 0, serviceFee: 0, tip: 0, total: 700, belowMinimumBy: 100 });
  });
  it("weight items and payouts", () => {
    expect(lineTotal(160, 1.5)).toBe(240);
    expect(storePayout(10000)).toEqual({ commission: 1500, payout: 8500 });
  });
});

describe("cash", () => {
  const total = money(8500, "USD");
  it("computes change", () => {
    expect(changeDue(total, { changeFrom: money(10000, "USD") })).toEqual(money(1500, "USD"));
    expect(changeDue(total, {})).toEqual(money(0, "USD"));
    expect(changeDue(total, { changeFrom: money(5000, "USD") })).toEqual({ error: "change_from_less_than_total" });
  });
  it("respects courier cash limit", () => {
    expect(courierCanTakeCashOrder(money(900, "X"), money(100, "X"), money(1000, "X"))).toBe(true);
    expect(courierCanTakeCashOrder(money(901, "X"), money(100, "X"), money(1000, "X"))).toBe(false);
  });
});

describe("money & i18n", () => {
  it("rejects floats and mixed currencies", () => {
    expect(() => money(1.5, "USD")).toThrow();
    expect(() => sum([money(1, "USD"), money(1, "EUR")], "USD")).toThrow();
  });
  it("farsi is rtl", () => {
    expect(isRtl("fa")).toBe(true);
    expect(isRtl("ru")).toBe(false);
  });
});
