import { describe, expect, it } from "vitest";
import { balances, CURRENCIES, formatMoney, localize, settle, type SettlementInput } from "./index.js";

const base: SettlementInput = {
  payment: "cash", fulfillment: "delivery", deliveryMode: "platform",
  subtotal: 10000, deliveryFee: 79, serviceFee: 29, discount: 0, tip: 100, commissionPercent: 15,
};

describe("settlement", () => {
  it("platform courier, cash: courier owes platform, platform pays store", () => {
    expect(settle(base)).toEqual([
      { from: "courier", to: "platform", amount: 10108, reason: "cash_collected" },
      { from: "platform", to: "store", amount: 8500, reason: "store_payout" },
    ]);
  });
  it("own courier, cash: courier hands cash to store, store pays platform fees", () => {
    const e = settle({ ...base, deliveryMode: "own" });
    expect(e).toEqual([
      { from: "courier", to: "store", amount: 10108, reason: "cash_collected" },
      { from: "store", to: "platform", amount: 1529, reason: "platform_fees" },
    ]);
    expect(balances(e)).toEqual({ courier: -10108, store: 8579, platform: 1529 });
  });
  it("platform-funded discount reduces what the platform nets", () => {
    const b = balances(settle({ ...base, discount: 500 }));
    expect(b.store).toBe(8500);
    expect(b.platform).toBe(10108 - 500 - 8500);
  });
  it("a delivery fee waived by a Shaeen Adolt code is still the venue's when it delivers itself", () => {
    const waived = { ...base, deliveryFee: 0, waivedDeliveryFee: 79 };
    expect(balances(settle({ ...waived, deliveryMode: "own" })).store).toBe(balances(settle({ ...base, deliveryMode: "own" })).store);
    expect(balances(settle(waived)).store).toBe(8500);
  });
  it("pickup cash: store owes platform commission", () => {
    expect(settle({ ...base, fulfillment: "pickup", deliveryFee: 0, serviceFee: 0, tip: 0 })).toEqual([
      { from: "store", to: "platform", amount: 1500, reason: "platform_fees" },
    ]);
  });
  it("card: platform pays store and courier tip", () => {
    expect(balances(settle({ ...base, payment: "card" }))).toEqual({ courier: 100, store: 8500, platform: -8600 });
  });
});

describe("currency & locale", () => {
  it("formats per currency", () => {
    expect(formatMoney(1250, "USD", "en")).toBe("$12.50");
    expect(formatMoney(15000000, "UZS", "en")).toBe("150,000 so'm");
    expect(formatMoney(2550, "TJS", "tg")).toBe("25,50 сомонӣ");
    expect(formatMoney(2550, "TJS", "en")).toBe("25.50 somoni");
    expect(formatMoney(12500050, "TRY", "tr")).toBe("₺125.000,50");
    expect(formatMoney(12500, "TRY", "fa")).toBe("₺۱۲۵٫۰۰");
  });
  it("keeps the order of a price with the afghani sign, an Arabic-script letter", () => {
    // Without the marks "+20 ؋" reads "؋ 20+" on the phone.
    expect(formatMoney(50000, "AFN", "en")).toBe("\u200e500 ؋\u200e");
    expect(formatMoney(50000, "AFN", "ru")).toBe("\u200e500 ؋\u200e");
    expect(formatMoney(50000, "AFN", "fa")).toBe("۵۰۰ ؋");
  });
  it("names a currency without a sign in the UI language", () => {
    expect(formatMoney(15000000, "UZS", "ru")).toBe("150\u00a0000 сум");
    expect(formatMoney(15000000, "UZS", "uz")).toBe("150\u00a0000 so'm");
    expect(formatMoney(15000000, "UZS", "tg")).toBe("150\u00a0000 сӯм");
    expect(formatMoney(10000, "TJS", "ru")).toBe("100,00 сомони");
  });
  it("offers tips and notes in each currency, smallest first", () => {
    for (const [code, c] of Object.entries(CURRENCIES)) {
      for (const list of [c.tips, c.bills]) {
        expect(list.length, code).toBeGreaterThan(0);
        expect([...list].sort((a, b) => a - b), code).toEqual([...list]);
      }
      // A tip is smaller than the smallest note offered for change.
      expect(Math.max(...c.tips), code).toBeLessThan(Math.min(...c.bills));
    }
  });
  it("falls back to Russian", () => {
    expect(localize({ ru: "Плов", fa: "پلو" }, "fa")).toBe("پلو");
    expect(localize({ ru: "Плов" }, "uz")).toBe("Плов");
  });
});
