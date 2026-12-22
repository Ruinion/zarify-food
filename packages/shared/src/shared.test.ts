import { describe, expect, it } from "vitest";
import {
  canTransition, changeDue, cityTariff, courierCashLimit, courierPay, courierCanTakeCashOrder, deliveryFee, discountedPrice, initialOrderStatus, isRtl, lineTotal, money,
  nextStatuses, priceOrder, storePayout, sum, trackingSteps, transition, TERMINAL_STATUSES,
} from "./index.js";
import { isOpenAt, isOpenNow, normalizeHours, orderSlots, validateHours } from "./hours.js";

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
    expect(canTransition("ready", "failed_delivery", "store", "pickup")).toBe(true);
    expect(canTransition("ready", "failed_delivery", "store", "delivery")).toBe(false);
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
  it("uses the city's tariff; a free-delivery threshold of 0 means never free", () => {
    const som = cityTariff({ baseDeliveryFee: 900000, includedKm: 2, perKmFee: 200000, freeDeliveryFrom: 0, serviceFee: 0 });
    expect(deliveryFee(50_000_000, 1, false, som)).toBe(900000);
    expect(deliveryFee(50_000_000, 3.5, false, som)).toBe(1200000);
    const r = priceOrder({ subtotal: 50_000_000, distanceKm: 3.5, mode: "delivery", tariff: som });
    expect(r).toMatchObject({ deliveryFee: 1200000, serviceFee: 0, toFreeDelivery: 0 });
    expect(cityTariff(null)).toEqual(cityTariff({}));
    expect(cityTariff({ perKmFee: 1 }).baseDeliveryFee).toBe(49);
    expect(courierPay(3.26, cityTariff({ courierBasePay: 100, courierPerKm: 40 }))).toBe(230);
    expect(courierPay(5)).toBe(150);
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
  it("a cap of 0 is no cap", () => {
    expect(priceOrder({ subtotal: 10000, distanceKm: 1, mode: "delivery", promo: { kind: "percent", percent: 20, maxDiscount: 0 } }).discount).toBe(2000);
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

describe("opening hours", () => {
  const legacy = normalizeHours({ daily: [["08:00", "23:00"]], fri_break: ["12:30", "13:30"] })!;
  it("reads the early seed format with the Friday break", () => {
    expect(legacy.mon).toEqual([["08:00", "23:00"]]);
    expect(legacy.fri).toEqual([["08:00", "12:30"], ["13:30", "23:00"]]);
    expect(isOpenAt(legacy, "fri", "12:45")).toBe(false);
    expect(isOpenAt(legacy, "fri", "13:30")).toBe(true);
    expect(isOpenAt(legacy, "mon", "07:59")).toBe(false);
    expect(isOpenAt(legacy, "mon", "23:00")).toBe(false);
  });
  it("handles intervals past midnight and closed days", () => {
    const h = normalizeHours({ sat: [["18:00", "02:00"]] })!;
    expect(isOpenAt(h, "sat", "23:30")).toBe(true);
    expect(isOpenAt(h, "sun", "01:59")).toBe(true);
    expect(isOpenAt(h, "sun", "02:00")).toBe(false);
    expect(isOpenAt(h, "mon", "12:00")).toBe(false);
    expect(isOpenAt(null, "mon", "03:00")).toBe(true);
  });
  it("uses the venue's time zone", () => {
    const h = normalizeHours({ daily: [["09:00", "18:00"]] });
    // 2026-12-07 is a Monday; 05:00 UTC is 10:00 in Samarkand (UTC+5).
    expect(isOpenNow(h, "Asia/Samarkand", new Date("2026-12-07T05:00:00Z"))).toBe(true);
    expect(isOpenNow(h, "Europe/Moscow", new Date("2026-12-07T05:00:00Z"))).toBe(false);
  });
  it("rejects overlapping or empty intervals", () => {
    expect(validateHours({ ...legacy, mon: [["08:00", "12:00"], ["11:00", "15:00"]] })).toBe("hours_overlap");
    expect(validateHours({ ...legacy, tue: [["08:00", "08:00"]] })).toBe("hours_invalid");
    expect(validateHours(legacy)).toBeNull();
    const closed = Object.fromEntries(Object.keys(legacy).map((d) => [d, []])) as unknown as typeof legacy;
    expect(validateHours(closed)).toBeNull();
    // Past midnight: on the day itself, into the next day, and from the week's last day into its first.
    expect(validateHours({ ...closed, mon: [["18:00", "02:00"], ["20:00", "23:00"]] })).toBe("hours_overlap");
    expect(validateHours({ ...closed, mon: [["18:00", "02:00"]], tue: [["01:00", "05:00"]] })).toBe("hours_overlap");
    expect(validateHours({ ...closed, sat: [["18:00", "02:00"]], sun: [["01:00", "05:00"]] })).toBe("hours_overlap");
    expect(validateHours({ ...closed, mon: [["10:00", "14:00"], ["18:00", "02:00"]], tue: [["02:00", "05:00"], ["09:00", "00:00"]] })).toBeNull();
  });
});

describe("order slots", () => {
  const labels = (hours: Parameters<typeof orderSlots>[0], zone: string, now: string) => orderSlots(hours, zone, new Date(now)).map((s) => s.label);
  const day = normalizeHours({ daily: [["09:00", "18:00"]] });
  it("offers the venue's local hours, at least 45 minutes ahead", () => {
    // 13:10 in Samarkand (UTC+5): 14:00 is 50 minutes away.
    expect(labels(day, "Asia/Samarkand", "2026-12-07T08:10:00Z")).toEqual(["14:00–15:00", "15:00–16:00", "16:00–17:00", "17:00–18:00"]);
    // 13:20: 14:00 is too soon.
    expect(labels(day, "Asia/Samarkand", "2026-12-07T08:20:00Z")[0]).toBe("15:00–16:00");
  });
  it("starts on the hour where the zone is half an hour off", () => {
    // 12:40 in Kabul (UTC+4:30).
    const [first] = orderSlots(day, "Asia/Kabul", new Date("2026-12-07T08:10:30Z"));
    expect(first).toEqual({ from: "2026-12-07T09:30:00.000Z", to: "2026-12-07T10:30:00.000Z", label: "14:00–15:00" });
  });
  it("skips hours the venue is closed, and offers tomorrow's morning at night", () => {
    expect(labels(day, "Asia/Samarkand", "2026-12-07T15:00:00Z")).toEqual([]); // 20:00, opens in 13 hours
    expect(labels(day, "Asia/Samarkand", "2026-12-07T22:00:00Z")).toEqual(["09:00–10:00", "10:00–11:00", "11:00–12:00"]); // 03:00
  });
  it("offers eight hours at most, none later than the API accepts", () => {
    for (const now of ["2026-12-07T08:00:00Z", "2026-12-07T08:01:00Z", "2026-12-07T08:59:59Z"]) {
      const slots = orderSlots(null, "Asia/Samarkand", new Date(now));
      expect(slots.length).toBeGreaterThanOrEqual(7);
      for (const s of slots) {
        const ahead = (Date.parse(s.from) - Date.parse(now)) / 60_000;
        expect(ahead).toBeGreaterThanOrEqual(45);
        expect(ahead).toBeLessThanOrEqual(480);
      }
    }
  });
});

describe("menu discount", () => {
  it("rounds to what the currency shows and never to nothing", () => {
    expect(discountedPrice(1200, 15, "USD")).toBe(1020);
    expect(discountedPrice(999, 15, "USD")).toBe(849);
    expect(discountedPrice(3_333_300, 10, "UZS")).toBe(3_000_000); // whole som
    expect(discountedPrice(1200, 0, "USD")).toBe(1200);
    expect(discountedPrice(0, 50, "USD")).toBe(0);
    expect(discountedPrice(1, 90, "USD")).toBe(1);
  });
});

describe("courier cash limit", () => {
  it("is their own, else the city's, else the currency's", () => {
    expect(courierCashLimit(5, 7, "AFN")).toBe(5);
    expect(courierCashLimit(null, 7, "AFN")).toBe(7);
    expect(courierCashLimit(null, null, "AFN")).toBe(700_000);
  });
});
