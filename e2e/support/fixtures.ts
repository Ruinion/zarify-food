import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Written by tests/fixtures.setup.ts, read by the screen tests. */
export const FIXTURES = join(__dirname, "../.cache/fixtures.json");

export interface Fixtures {
  tokens: { admin: string; partner: string; courier: string; customer: string; venue: string };
  platanId: string;
  activeOrderId: string;
  deliveredOrderId: string;
  /** Declined by the venue for one of the usual reasons. */
  declinedOrderId: string;
  supportThreadId: string;
  /** The demo Shaeen Adolt courier, and a courier applicant waiting for review. */
  courierId: string;
  applicantId: string;
  /** A venue that signed up by itself, its application sent and partly checked; `tokens.venue` is its owner. */
  venueAppId: string;
  address: { street: string; lat: number; lng: number };
  /** The phone app's saved cart (zustand state). */
  cart: { storeId: string; storeName: string; items: Record<string, object> };
  /** The name, per language, of a demo dish with add-ons. */
  optionDish: Record<string, string>;
  /** Names of the people in the database: data, the same in every language. */
  people: string[];
  /** Cities added by the fixtures: code and time zone are identifiers; the name is per language. */
  cities: { id: string; timezone: string; name: Record<string, string> }[];
}

let cached: Fixtures | undefined;
export const fixtures = (): Fixtures => (cached ??= JSON.parse(readFileSync(FIXTURES, "utf8")) as Fixtures);
