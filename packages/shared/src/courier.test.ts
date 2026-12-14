import { describe, expect, it } from "vitest";
import { type BonusRule, bonusActive, courierBonus, maskPayoutAccount, missingCourierDocs, requiredCourierDocs } from "./courier.js";

const TZ = "Asia/Samarkand"; // UTC+5, no daylight saving
/** A moment given in Samarkand time. */
const at = (iso: string) => new Date(`${iso}+05:00`);
const peak = (weekdays: number[], fromMin: number, toMin: number, amount = 300): BonusRule => ({ kind: "peak", amount, active: true, weekdays, fromMin, toMin, startsAt: null, endsAt: null });

describe("courier documents", () => {
  it("depend on the vehicle", () => {
    expect(requiredCourierDocs("foot")).toEqual(["id_card", "selfie"]);
    expect(requiredCourierDocs("bike")).toEqual(["id_card", "selfie"]);
    expect(requiredCourierDocs("scooter")).toEqual(["id_card", "selfie", "driver_license"]);
    expect(requiredCourierDocs("car")).toEqual(["id_card", "selfie", "driver_license", "vehicle_registration"]);
  });

  it("count as missing until approved and while expired", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    expect(missingCourierDocs("scooter", [], now)).toEqual(["id_card", "selfie", "driver_license"]);
    const docs = [
      { kind: "id_card", status: "approved" as const },
      { kind: "selfie", status: "pending" as const },
      { kind: "driver_license", status: "approved" as const, expiresAt: "2026-12-01T00:00:00Z" },
    ];
    expect(missingCourierDocs("scooter", docs, now)).toEqual(["selfie", "driver_license"]);
    docs[1]!.status = "approved";
    docs[2]!.expiresAt = "2027-06-01T00:00:00Z";
    expect(missingCourierDocs("scooter", docs, now)).toEqual([]);
    // A bike courier's extra documents are not needed.
    expect(missingCourierDocs("bike", [{ kind: "id_card", status: "approved" }, { kind: "selfie", status: "approved" }], now)).toEqual([]);
  });
});

describe("courier bonuses", () => {
  it("peak hours: on the listed days, in city time", () => {
    const lunch = peak([1, 2, 3, 4, 5], 12 * 60, 14 * 60); // weekdays 12:00–14:00
    expect(bonusActive(lunch, at("2026-12-14T12:00:00"), TZ)).toBe(true); // Monday
    expect(bonusActive(lunch, at("2026-12-14T13:59:00"), TZ)).toBe(true);
    expect(bonusActive(lunch, at("2026-12-14T14:00:00"), TZ)).toBe(false);
    expect(bonusActive(lunch, at("2026-12-14T11:59:00"), TZ)).toBe(false);
    expect(bonusActive(lunch, at("2026-12-13T12:30:00"), TZ)).toBe(false); // Sunday
    // 12:30 in Samarkand is 07:30 UTC: the city's clock counts, not the server's.
    expect(bonusActive(lunch, new Date("2026-12-14T07:30:00Z"), TZ)).toBe(true);
  });

  it("peak hours past midnight belong to the day they start", () => {
    const night = peak([5], 22 * 60, 2 * 60); // Friday 22:00 – Saturday 02:00
    expect(bonusActive(night, at("2026-12-18T23:00:00"), TZ)).toBe(true); // Friday
    expect(bonusActive(night, at("2026-12-19T01:30:00"), TZ)).toBe(true); // Saturday night
    expect(bonusActive(night, at("2026-12-19T02:00:00"), TZ)).toBe(false);
    expect(bonusActive(night, at("2026-12-19T23:00:00"), TZ)).toBe(false); // Saturday evening
    expect(bonusActive(night, at("2026-12-18T01:00:00"), TZ)).toBe(false); // Friday's early hours: Thursday's night
  });

  it("bad weather: from when it was switched on until it ends", () => {
    const rain: BonusRule = { kind: "weather", amount: 500, active: true, weekdays: [], fromMin: 0, toMin: 0, startsAt: at("2026-12-14T15:00:00"), endsAt: at("2026-12-14T18:00:00") };
    expect(bonusActive(rain, at("2026-12-14T14:59:00"), TZ)).toBe(false);
    expect(bonusActive(rain, at("2026-12-14T15:00:00"), TZ)).toBe(true);
    expect(bonusActive(rain, at("2026-12-14T17:59:00"), TZ)).toBe(true);
    expect(bonusActive(rain, at("2026-12-14T18:00:00"), TZ)).toBe(false);
    expect(bonusActive({ ...rain, endsAt: null }, at("2026-12-20T10:00:00"), TZ)).toBe(true); // until switched off
    expect(bonusActive({ ...rain, active: false }, at("2026-12-14T16:00:00"), TZ)).toBe(false);
  });

  it("add up when several apply", () => {
    const rules = [peak([1], 12 * 60, 14 * 60, 300), { kind: "weather", amount: 500, active: true, weekdays: [], fromMin: 0, toMin: 0, startsAt: at("2026-12-14T00:00:00"), endsAt: null } as BonusRule];
    expect(courierBonus(rules, at("2026-12-14T13:00:00"), TZ)).toBe(800);
    expect(courierBonus(rules, at("2026-12-14T15:00:00"), TZ)).toBe(500);
    expect(courierBonus(rules, at("2026-12-13T15:00:00"), TZ)).toBe(0);
  });
});

describe("payout accounts", () => {
  it("shows only the last four characters", () => {
    expect(maskPayoutAccount({ kind: "bank", holder: "A", bank: "Alif", account: "20208000123456789012", bankCode: "350101" })).toBe("Alif · •••• 9012");
    expect(maskPayoutAccount({ kind: "phone", holder: "A", bank: "Payme", phone: "+998901234567" })).toBe("Payme · •••• 4567");
  });
});
