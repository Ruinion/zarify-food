import { describe, expect, it } from "vitest";
import { cashAllowance, cashRefusal } from "./cash-rules";

const rules = { newCustomerCashMax: 50_000, noShowsToBlockCash: 2 };

describe("cash rules", () => {
  it("limit a new customer's cash order until one is received", () => {
    const a = cashAllowance(rules, { received: 0, noShows: 0 });
    expect(a).toEqual({ blocked: false, limit: 50_000, reason: "new" });
    expect(cashRefusal(a, 50_000)).toBeNull();
    expect(cashRefusal(a, 50_001)).toEqual({ code: "cash_order_limit", limit: 50_000, reason: "new" });
    expect(cashAllowance(rules, { received: 1, noShows: 0 })).toEqual({ blocked: false, limit: null, reason: null });
  });

  it("limit again after a missed delivery, close cash after enough", () => {
    expect(cashAllowance(rules, { received: 5, noShows: 1 })).toEqual({ blocked: false, limit: 50_000, reason: "no_show" });
    const closed = cashAllowance(rules, { received: 5, noShows: 2 });
    expect(closed).toEqual({ blocked: true, noShows: 2 });
    expect(cashRefusal(closed, 1)).toEqual({ code: "cash_blocked" });
  });

  it("0 switches either rule off", () => {
    expect(cashAllowance({ newCustomerCashMax: 0, noShowsToBlockCash: 2 }, { received: 0, noShows: 1 })).toEqual({ blocked: false, limit: null, reason: null });
    expect(cashAllowance({ newCustomerCashMax: 50_000, noShowsToBlockCash: 0 }, { received: 0, noShows: 9 })).toMatchObject({ blocked: false, reason: "no_show" });
  });
});
