import { describe, expect, it } from "vitest";
import {
  canTransition, changeDue, courierCanTakeCashOrder, initialOrderStatus, isRtl, money,
  nextStatuses, sum, transition, TERMINAL_STATUSES,
} from "./index.js";

describe("order state machine", () => {
  it("runs the happy path", () => {
    let s = initialOrderStatus("cash");
    s = transition(s, "accepted_by_store", "store");
    s = transition(s, "preparing", "store");
    s = transition(s, "ready_for_pickup", "store");
    s = transition(s, "picked_up", "courier");
    s = transition(s, "delivered", "courier");
    expect(s).toBe("delivered");
  });
  it("card orders wait for payment", () => {
    expect(initialOrderStatus("card")).toBe("awaiting_payment");
    expect(canTransition("awaiting_payment", "accepted_by_store", "store")).toBe(false);
  });
  it("enforces actors", () => {
    expect(canTransition("created", "accepted_by_store", "courier")).toBe(false);
    expect(canTransition("preparing", "cancelled", "customer")).toBe(false);
    expect(() => transition("delivered", "cancelled", "admin")).toThrow();
  });
  it("lists next statuses", () => {
    expect(nextStatuses("created", "customer")).toEqual(["cancelled"]);
  });
  it("terminal statuses", () => {
    expect([...TERMINAL_STATUSES].sort()).toEqual(
      ["cancelled", "delivered", "failed_delivery", "rejected_by_store"].sort(),
    );
  });
});

describe("cash", () => {
  const total = money(85_000, "IRR");
  it("computes change", () => {
    expect(changeDue(total, { changeFrom: money(100_000, "IRR") })).toEqual(money(15_000, "IRR"));
    expect(changeDue(total, {})).toEqual(money(0, "IRR"));
    expect(changeDue(total, { changeFrom: money(50_000, "IRR") })).toEqual({ error: "change_from_less_than_total" });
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
