import { test as base, expect, type BrowserContext, type Locator, type Page, devices } from "@playwright/test";
import { formatMoney, requiredCourierDocs } from "@zarify/shared";
import { call, DEMO, login, upload } from "./api";
import { API, PHONE, WEB } from "./env";
import { offline } from "./screens";
import { dictText } from "./texts";

/**
 * Journeys: what people of each role do in the apps from start to end, through the real screens (in English)
 * and against the real API. Each test makes its own people and venues, so tests don't meet each other.
 *
 * Names are in capitals: the translation checks take those for abbreviations, not for untranslated words,
 * when these people show up in an admin list of a later run against the same database.
 */

/** Samarkand, where the demo venues are. */
export const CITY = "samarkand";
/** About a kilometre from the venues below. */
export const HOME = { street: "REGISTAN 5", lat: 39.6548, lng: 66.9757, flat: "12" };
const VENUE_POINT = { lat: 39.65, lng: 66.965 };

/** The visible text of a screen of the phone app / the web panel, by its dictionary key. */
export const P = (key: string) => dictText("phone", "en", key);
export const W = (key: string) => dictText("web", "en", key);

export const digits = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, "0");
/** Something no other test or run has. */
export const unique = (name: string) => `${name} ${digits(8)}`;
/** A phone number nobody has used, without the country code +998. */
export const newNumber = () => `97${digits(7)}`;

export interface Person {
  id: string;
  name: string;
  phone: string;
  token: string;
}

/** Someone who has just signed up. */
export async function person(name: string, phone = `+998${newNumber()}`): Promise<Person> {
  const token = await login(phone);
  const full = unique(name);
  const me = await call<{ id: string }>("/me", token, { name: full }, "PATCH");
  return { id: me.id, name: full, phone, token };
}

export const admin = () => login(DEMO.admin);

export interface Dish {
  id: string;
  name: string;
  price: number;
}
export interface Venue {
  id: string;
  slug: string;
  name: string;
  owner: Person;
  dishes: Dish[];
}

/** A venue of its own: open around the clock, two dishes at $12.00 and $5.50, delivery by Shaeen Adolt or by itself. */
export async function venue(deliveryMode: "platform" | "own", extra: object = {}): Promise<Venue> {
  const a = await admin();
  const name = unique("QA VENUE");
  const ownerPhone = `+998${newNumber()}`;
  const store = await call<{ id: string; slug: string }>("/admin/stores", a, {
    slug: name.toLowerCase().replaceAll(" ", "-"),
    name,
    cityId: CITY,
    cuisine: { ru: "QA" },
    address: { ru: "QA 1" },
    ...VENUE_POINT,
    deliveryMode,
    partner: { name, type: "restaurant" },
    owner: { phone: ownerPhone, name: "QA OWNER" },
    ...extra,
  });
  const owner = await person("QA OWNER", ownerPhone);
  const category = await call<{ id: string }>(`/partner/stores/${store.id}/categories`, owner.token, { name: { ru: "QA MENU" } });
  const dishes: Dish[] = [];
  for (const [dish, price] of [["QA PLOV", 1200], ["QA SOMSA", 550]] as const) {
    const item = await call<{ id: string }>(`/partner/stores/${store.id}/items`, owner.token, { categoryId: category.id, name: { ru: dish }, price, emoji: "🍲" });
    dishes.push({ id: item.id, name: dish, price });
  }
  await call(`/partner/stores/${store.id}/hours`, owner.token, { hours: null }, "PUT");
  await call(`/partner/stores/${store.id}/open`, owner.token, { isOpen: true });
  return { id: store.id, slug: store.slug, name, owner, dishes };
}

/** Someone with an account of their own whom the owner invited and who accepted. */
export async function staff(v: Venue, role: "manager" | "cashier"): Promise<Person> {
  const p = await person(`QA ${role.toUpperCase()}`);
  await call(`/partner/stores/${v.id}/staff`, v.owner.token, { phone: p.phone, name: p.name, role });
  await call(`/me/staff-invites/${v.id}/accept`, p.token, {});
  return p;
}

/** An approved courier, Shaeen Adolt's (with the documents that takes) or the venue's own; offline until they say otherwise. */
export async function courier(of?: Venue): Promise<Person> {
  const p = await person("QA COURIER");
  const a = await admin();
  await call("/admin/couriers", a, { phone: p.phone, name: p.name, kind: of ? "store" : "platform", storeId: of?.id, vehicle: "scooter", cashLimit: 1_000_000, ...(of ? {} : { cityId: CITY }) });
  if (!of) {
    for (const kind of requiredCourierDocs("scooter")) {
      await upload(`/courier/documents/${kind}`, p.token);
      await call(`/admin/couriers/${p.id}/documents/${kind}/review`, a, { status: "approved" });
    }
    await call(`/admin/couriers/${p.id}`, a, { status: "active" }, "PATCH");
  }
  return p;
}

export interface Placed {
  id: string;
  number: number;
  total: number;
  status: string;
}

/** An order placed through the API, for journeys that are about what happens next. */
export const order = (customer: Person, v: Venue, extra: object = {}) =>
  call<Placed>("/orders", customer.token, { storeId: v.id, items: [{ menuItemId: v.dishes[0]!.id, quantity: 2 }], address: HOME, ...extra });

interface PhoneState {
  address?: typeof HOME | null;
  cart?: object;
  /** Where the phone is, for couriers. */
  at?: { lat: number; lng: number };
}
interface Apps {
  /** Opens the phone app at `path`, signed in as `who` (or as a guest). */
  phone: (who: Person | null, path?: string, state?: PhoneState) => Promise<Page>;
  /** Opens the web panel at `path`, signed in with `token`; `v` is the venue it shows. */
  web: (token: string | null, path: string, v?: Venue) => Promise<Page>;
}

/** Tests get `phone` and `web` to open apps with, each in a browser of its own. A crash or a server error fails the test. */
export const test = base.extend<Apps & { opened: BrowserContext[] }>({
  opened: async ({}, use) => {
    const opened: BrowserContext[] = [];
    await use(opened);
    await Promise.all(opened.map((c) => c.close()));
  },
  phone: async ({ browser, opened }, use) => {
    const errors: string[] = [];
    await use(async (who, path = "/", state = {}) => {
      const context = await browser.newContext({
        ...devices["Pixel 7"],
        baseURL: PHONE,
        locale: "en-GB",
        ...(state.at ? { geolocation: { latitude: state.at.lat, longitude: state.at.lng }, permissions: ["geolocation"] } : {}),
      });
      opened.push(context);
      const settings = { state: { locale: "en", theme: "registan", city: CITY, address: state.address === undefined ? HOME : state.address, customerMode: false, partnerStoreId: null }, version: 0 };
      return start(context, errors, path, { settings: JSON.stringify(settings), ...(who ? { token: who.token } : {}), ...(state.cart ? { cart: JSON.stringify({ state: state.cart, version: 0 }) } : {}) });
    });
    expect(errors).toEqual([]);
  },
  web: async ({ browser, opened }, use) => {
    const errors: string[] = [];
    await use(async (token, path, v) => {
      const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, baseURL: WEB, locale: "en-GB" });
      opened.push(context);
      return start(context, errors, path, { "zarify-web-locale": "en", ...(token ? { "zarify-web-token": token } : {}), ...(v ? { "zarify-web-store": v.id } : {}) });
    });
    expect(errors).toEqual([]);
  },
});
export { expect };

async function start(context: BrowserContext, errors: string[], path: string, storage: Record<string, string>): Promise<Page> {
  await offline(context);
  // Once: signing out or emptying the cart must last through a reload.
  await context.addInitScript((s) => {
    if (localStorage.getItem("qa-started")) return;
    localStorage.setItem("qa-started", "1");
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, storage);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.url().startsWith(API) && r.status() >= 500 && errors.push(`${r.status()} from ${r.request().method()} ${r.url().slice(API.length)}`));
  await page.goto(path);
  return page;
}

/** Text a person sees on the phone; screens underneath stay in the page, so the topmost one counts. */
export const seen = (page: Page, text: string | RegExp, exact = false): Locator => page.getByText(text, { exact }).filter({ visible: true }).last();
/** Taps what carries exactly this text (most of the phone app's buttons are plain text). */
export const tap = (page: Page, text: string | RegExp) => seen(page, text, true).click();
export const sees = (page: Page, text: string | RegExp, timeout?: number) => expect(seen(page, text)).toBeVisible({ timeout });
/** A button of the web panel. */
export const button = (within: Page | Locator, key: string) => within.getByRole("button", { name: W(key), exact: true });
export const dialog = (page: Page) => page.getByRole("dialog");

/** An amount as both apps show it in English. */
export const usd = (minor: number) => formatMoney(minor, "USD", "en");

/** QA_STRICT=1 runs known defects as ordinary tests: each one still open fails with its real message. */
const STRICT = process.env.QA_STRICT === "1";

/**
 * A defect listed in docs/QA-FINDINGS.md, seen on the screen. `arrange` must succeed; it returns the
 * assertions of the CORRECT behaviour. While the defect is open they fail and the test passes; once it is
 * fixed the test fails, asking to turn it into an ordinary test (and to close the finding).
 */
export function knownDefect(id: string, correct: string, arrange: (apps: Apps) => Promise<() => Promise<void>>) {
  test(`[${id}] ${correct}${STRICT ? "" : " (known defect, still open)"}`, async ({ phone, web }) => {
    const assertCorrect = await arrange({ phone, web });
    if (STRICT) return assertCorrect();
    try {
      await assertCorrect();
    } catch (e) {
      if (e && typeof e === "object" && "matcherResult" in e) return;
      throw e;
    }
    throw new Error(`${id} looks fixed: replace knownDefect(...) with test(...) and mark it closed in docs/QA-FINDINGS.md`);
  });
}
