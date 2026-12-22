import { describe, expect, it } from "vitest";
import { latinDigits, normalizePhone } from "./phone.js";

describe("phone numbers as people type them", () => {
  it("drops the 0 Afghans and Turks write before their numbers", () => {
    expect(normalizePhone("+93 070 123 4567")).toBe("+93701234567");
    expect(normalizePhone("+93701234567")).toBe("+93701234567");
    expect(normalizePhone("+90 (0532) 111-22-33")).toBe("+905321112233");
  });

  it("leaves zeros alone elsewhere", () => {
    expect(normalizePhone("+998 00 000 00 00")).toBe("+998000000000");
    expect(normalizePhone("+93700000000")).toBe("+93700000000");
  });

  it("reads Persian and Arabic digits", () => {
    expect(latinDigits("۰۱۲۳۴۵۶۷۸۹ ٠١٢٣٤٥٦٧٨٩")).toBe("0123456789 0123456789");
    expect(normalizePhone("+۹۳ ۰۷۰ ۱۲۳ ۴۵۶۷")).toBe("+93701234567");
  });
});
