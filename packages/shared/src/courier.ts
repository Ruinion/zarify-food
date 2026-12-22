import { localTime, WEEKDAYS } from "./hours.js";

/** How a courier gets around. */
export const VEHICLES = ["foot", "bike", "scooter", "car"] as const;
export type Vehicle = (typeof VEHICLES)[number];

/**
 * Documents a Shaeen Adolt courier uploads and an admin checks before the courier may work: an ID and a photo of
 * the courier holding it for everyone; a driving licence for motor vehicles; the vehicle's registration for cars.
 */
export const COURIER_DOC_KINDS = ["id_card", "selfie", "driver_license", "vehicle_registration"] as const;
export type CourierDocKind = (typeof COURIER_DOC_KINDS)[number];
export type DocStatus = "pending" | "approved" | "rejected";

export function requiredCourierDocs(vehicle: string): CourierDocKind[] {
  if (vehicle === "car") return ["id_card", "selfie", "driver_license", "vehicle_registration"];
  if (vehicle === "scooter") return ["id_card", "selfie", "driver_license"];
  return ["id_card", "selfie"];
}

interface CourierDoc {
  kind: string;
  status: DocStatus;
  expiresAt?: Date | string | null;
}
const hasExpired = (d: CourierDoc, now: Date) => d.expiresAt != null && new Date(d.expiresAt).getTime() <= now.getTime();

/** Required documents not approved (or approved but expired) yet. */
export function missingCourierDocs(vehicle: string, docs: CourierDoc[], now = new Date()): CourierDocKind[] {
  return requiredCourierDocs(vehicle).filter((k) => {
    const d = docs.find((x) => x.kind === k);
    return !d || d.status !== "approved" || hasExpired(d, now);
  });
}

/** Those of the missing ones that were approved and have run out. */
export function expiredCourierDocs(vehicle: string, docs: CourierDoc[], now = new Date()): CourierDocKind[] {
  return requiredCourierDocs(vehicle).filter((k) => docs.some((d) => d.kind === k && d.status === "approved" && hasExpired(d, now)));
}

/**
 * Extra pay per delivery for Shaeen Adolt couriers. `peak`: every week on `weekdays` (0 = Sunday) from `fromMin`
 * to `toMin` minutes after midnight, city time; `toMin <= fromMin` runs past midnight (the part after
 * midnight belongs to the day it started). `weather`: from `startsAt` until `endsAt` (null: until switched off).
 */
export interface BonusRule {
  kind: "peak" | "weather";
  amount: number;
  active: boolean;
  weekdays: number[];
  fromMin: number;
  toMin: number;
  startsAt: Date | string | null;
  endsAt: Date | string | null;
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function bonusActive(r: BonusRule, at: Date, timeZone: string): boolean {
  if (!r.active || r.amount <= 0) return false;
  if (r.kind === "weather") {
    if (!r.startsAt || new Date(r.startsAt).getTime() > at.getTime()) return false;
    return !r.endsAt || new Date(r.endsAt).getTime() > at.getTime();
  }
  const { day, time } = localTime(at, timeZone);
  const d = WEEKDAYS.indexOf(day);
  const m = minutesOf(time);
  if (r.fromMin < r.toMin) return r.weekdays.includes(d) && m >= r.fromMin && m < r.toMin;
  // Past midnight: the evening part on the day itself, the night part on the next day.
  return (r.weekdays.includes(d) && m >= r.fromMin) || (r.weekdays.includes((d + 6) % 7) && m < r.toMin);
}

/** The bonus per delivery a Shaeen Adolt courier gets for an order taken at `at`: every active rule counts. */
export function courierBonus(rules: BonusRule[], at: Date, timeZone: string): number {
  return rules.filter((r) => bonusActive(r, at, timeZone)).reduce((a, r) => a + r.amount, 0);
}

/** "HH:MM" of minutes after midnight (24:00 for the end of the day). */
export const minutesToTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Ledger reasons for money Shaeen Adolt owes a courier (their balance for payouts). */
export const COURIER_EARNING_REASONS = ["courier_pay", "courier_bonus", "tip"] as const;

/**
 * Where a Shaeen Adolt courier's transfers go: a bank account (account number or IBAN, and the bank's code where the
 * country uses one: BIK, MFO, SWIFT), or a phone number the bank or wallet pays to (fast payments, Payme, Alif…).
 */
export type PayoutAccount =
  | { kind: "bank"; holder: string; bank: string; account: string; bankCode: string }
  | { kind: "phone"; holder: string; bank: string; phone: string };

/** A payout request's state: waiting, in a bank file, paid, returned or turned down, withdrawn. */
export const PAYOUT_REQUEST_STATUSES = ["requested", "sending", "paid", "failed", "cancelled"] as const;
export type PayoutRequestStatus = (typeof PAYOUT_REQUEST_STATUSES)[number];

/** "Bank · •••• 1234", for lists: the account's last four characters (or the phone's). */
export function maskPayoutAccount(a: PayoutAccount): string {
  const v = a.kind === "bank" ? a.account : a.phone;
  return `${a.bank} · •••• ${v.slice(-4)}`;
}
