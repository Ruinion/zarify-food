import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test as setup } from "@playwright/test";
import { cartLineKey } from "@zarify/shared";
import { API } from "../support/env";
import { FIXTURES, type Fixtures } from "../support/fixtures";

/** Demo accounts of the seed (apps/api/prisma/seed.ts) and customers of this suite. */
const PHONES = { admin: "+998111111111", courier: "+998222222222", partner: "+998333333333", customer: "+998901110001", other: "+998901110002", applicant: "+998901110003", venue: "+998901110004" };
/**
 * People's names, in Latin letters and not words of any dictionary, so they read the same in every language
 * and the text checks can tell them from the app's own words.
 */
const NAMES = { customer: "Laylo", other: "Nodira", applicant: "Jasur", venue: "Dilshod", payee: "Rustam Karimov" };
/** A venue that signed up by itself: its names are data, the same in every language. */
const APPLICATION = { name: "Bahor", legalName: "Bahor", bankName: "Kapitalbank" };
const ADDRESS = { street: "Registan 1", lat: 39.6548, lng: 66.9757, entrance: "2", floor: "4", flat: "17" };

/** Cities in the newer currencies, switched off so customers don't see them: the admin's list shows their tariffs. */
const MORE_CITIES = [
  {
    id: "dushanbe",
    name: { ru: "Душанбе", fa: "دوشنبه", uz: "Dushanbe", tg: "Душанбе", tr: "Duşanbe", en: "Dushanbe" },
    currency: "TJS",
    timezone: "Asia/Dushanbe",
    phoneCode: "+992",
    lat: 38.5598,
    lng: 68.787,
    tariff: { baseDeliveryFee: 500, includedKm: 2, perKmFee: 150, freeDeliveryFrom: 20000, serviceFee: 200, courierBasePay: 800, courierPerKm: 100 },
  },
  {
    id: "istanbul",
    name: { ru: "Стамбул", fa: "استانبول", uz: "Istanbul", tg: "Истанбул", tr: "İstanbul", en: "Istanbul" },
    currency: "TRY",
    timezone: "Europe/Istanbul",
    phoneCode: "+90",
    lat: 41.0082,
    lng: 28.9784,
    tariff: { baseDeliveryFee: 2500, includedKm: 2, perKmFee: 1000, freeDeliveryFrom: 50000, serviceFee: 500, courierBasePay: 6000, courierPerKm: 500 },
  },
];

async function call<T = any>(path: string, token?: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json as T;
}

/** Sessions of an earlier run, reused while they are valid: a new code can be asked for only once a minute. */
const SESSIONS = join(dirname(FIXTURES), "sessions.json");
const sessions: Record<string, string> = existsSync(SESSIONS) ? JSON.parse(readFileSync(SESSIONS, "utf8")) : {};

async function login(phone: string): Promise<string> {
  const saved = sessions[phone];
  if (saved && (await call("/me", saved).then(() => true, () => false))) return saved;
  for (;;) {
    const sent = await fetch(`${API}/auth/otp/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
    if (sent.status !== 429) break;
    await new Promise((r) => setTimeout(r, 5000)); // a code was sent less than a minute ago
  }
  return (sessions[phone] = (await call<{ token: string }>("/auth/otp/verify", undefined, { phone, code: "1234" })).token);
}

/** A small PNG (a 4×4 grey square), standing in for a photo of a document. */
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAAAAACMmsGiAAAADklEQVR4nGNoAAIGVAIAUBQIAXAlrj8AAAAASUVORK5CYII=", "base64");

async function upload<T = unknown>(path: string, token: string, fields: Record<string, string> = {}): Promise<T> {
  const form = new FormData();
  form.append("file", new Blob([PHOTO], { type: "image/png" }), "photo.png");
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await fetch(API + path, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (!res.ok) throw new Error(`POST ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

type Option = { id: string; name: Record<string, string>; price: number; available: boolean };
type Item = { id: string; name: Record<string, string>; price: number; unit: "pcs" | "kg"; emoji: string; imageUrl: string; weightLabel: unknown; available: boolean; optionGroups?: { options: Option[] }[] };
type Store = { id: string; name: string; lat: number; lng: number; categories: { name: Record<string, string>; items: Item[] }[] };

setup("demo data for every screen", async () => {
  setup.setTimeout(240_000);
  const t = Object.fromEntries(await Promise.all(Object.entries(PHONES).map(async ([k, p]) => [k, await login(p)]))) as Record<keyof typeof PHONES, string>;
  const platan = await call<Store>("/stores/platan");
  const kyzyl = await call<Store>("/stores/kyzyl");
  const items = (s: Store) => s.categories.flatMap((c) => c.items).filter((i) => i.available && i.unit === "pcs");
  /** Two dishes, the second with an extra from the demo add-ons, so screens show chosen options too. */
  const lines = (s: Store) => {
    const extra = items(s).find((i) => i.optionGroups?.length);
    if (!extra) return items(s).slice(0, 2).map((item) => ({ item, options: [] as Option[] }));
    return [
      { item: items(s).find((i) => i.id !== extra.id)!, options: [] as Option[] },
      { item: extra, options: [extra.optionGroups![0]!.options.find((o) => o.available)!] },
    ];
  };

  // Both venues of the partner open around the clock, so orders can be placed at any hour.
  for (const s of [platan, kyzyl]) {
    await call(`/partner/stores/${s.id}/hours`, t.partner, { hours: null }, "PUT");
    await call(`/partner/stores/${s.id}/open`, t.partner, { isOpen: true });
  }

  for (const k of ["customer", "other", "applicant"] as const) await call("/me", t[k], { name: NAMES[k] }, "PATCH");
  if (!(await call<unknown[]>("/me/addresses", t.customer)).length) await call("/me/addresses", t.customer, ADDRESS);
  await call(`/me/favorites/${platan.id}`, t.customer, {}, "PUT");
  for (const l of lines(platan)) await call(`/me/favorites/items/${l.item.id}`, t.customer, {}, "PUT");

  const order = (token: string, store: Store, extra: object = {}) =>
    call<{ id: string }>("/orders", token, { storeId: store.id, items: lines(store).map((l) => ({ menuItemId: l.item.id, quantity: 3, options: l.options.map((o) => o.id) })), address: ADDRESS, ...extra });
  const deliverUpTo = async (id: string, last: "pickup" | "deliver") => {
    await call(`/partner/orders/${id}/accept`, t.partner, {});
    await call(`/courier/orders/${id}/accept`, t.courier, {});
    await call(`/courier/orders/${id}/arrived`, t.courier, {});
    await call(`/partner/orders/${id}/ready`, t.partner, {});
    await call(`/courier/orders/${id}/pickup`, t.courier, {});
    if (last === "deliver") await call(`/courier/orders/${id}/deliver`, t.courier, {});
  };

  // The platform courier is on the road next to Platan, free, with no cash from earlier runs.
  await call("/courier/online", t.courier, { online: true });
  await call("/courier/location", t.courier, { lat: platan.lat, lng: platan.lng });
  const before = await call<{ userId: string; activeOrder: { id: string } | null }>("/courier/me", t.courier);
  if (before.activeOrder)
    for (const [who, step] of [[t.courier, "arrived"], [t.partner, "ready"], [t.courier, "pickup"], [t.courier, "deliver"]] as const)
      await call(`/${who === t.partner ? "partner" : "courier"}/orders/${before.activeOrder.id}/${step}`, who, {}).catch(() => undefined);
  const { cashToHandIn } = await call<{ cashToHandIn: number }>("/courier/me", t.courier);
  if (cashToHandIn > 0) await call(`/admin/couriers/${before.userId}/hand-in`, t.admin, { amount: cashToHandIn });
  await call(`/admin/couriers/${before.userId}`, t.admin, { cashLimit: 10_000_000 }, "PATCH");

  const cities = await call<{ id: string }[]>("/admin/cities", t.admin);
  for (const c of MORE_CITIES) {
    if (!cities.some((x) => x.id === c.id)) await call("/admin/cities", t.admin, c);
    await call(`/admin/cities/${c.id}`, t.admin, { active: false }, "PATCH");
  }

  // Cash rules in Samarkand: cash orders up to $200 for new customers and after a missed delivery.
  // The customer starts each run with a clean record (earlier runs' misses forgiven).
  await call("/admin/cities/samarkand", t.admin, { newCustomerCashMax: 20_000, noShowsToBlockCash: 2 }, "PATCH");
  await call(`/admin/users/${(await call<{ id: string }>("/me", t.customer)).id}/cash-reset`, t.admin, {});

  // A delivered order (to rate) and one on its way, with a chat and calls between the customer and the courier.
  const delivered = await order(t.customer, platan);
  await deliverUpTo(delivered.id, "deliver");
  // One the customer rated: the courier's rating shows to admins and weighs in dispatch.
  const rated = await order(t.customer, platan);
  await deliverUpTo(rated.id, "deliver");
  await call(`/orders/${rated.id}/rating`, t.customer, { food: 5, courier: 5, tags: [] });
  // One the customer did not answer for: their cash orders are limited again.
  const missed = await order(t.customer, platan);
  await deliverUpTo(missed.id, "pickup");
  await call(`/courier/orders/${missed.id}/fail`, t.courier, { reason: "🚪", code: "noAnswer" });
  const active = await order(t.customer, platan, { tip: 100 });
  await deliverUpTo(active.id, "pickup");
  await call(`/orders/${active.id}/chat`, t.customer, { body: "👍" });
  await call(`/orders/${active.id}/chat`, t.courier, { body: "🙂" });
  // A masked call each way (the API logs them: no phone rings), shown on the admin order page.
  await call(`/orders/${active.id}/call`, t.customer, {});
  await call(`/orders/${active.id}/call`, t.courier, {});
  // The courier's payout details, and a transfer they asked for waiting for an admin.
  await call("/courier/payout-account", t.courier, { kind: "bank", holder: NAMES.payee, bank: APPLICATION.bankName, account: "20208000123456789012", bankCode: "00974" }, "PUT");
  const pay = await call<{ available: Record<string, number>; requests: { status: string }[] }>("/courier/payouts", t.courier);
  if (!pay.requests.some((r) => r.status === "requested") && (pay.available.USD ?? 0) > 0)
    await call("/courier/payout-requests", t.courier, { currency: "USD", amount: Math.min(pay.available.USD!, 500) });

  // The venue board: a new order at Platan, one being cooked for pickup at Kyzyl.
  await order(t.other, platan);
  const pickup = await order(t.other, kyzyl, { fulfillment: "pickup", address: undefined });
  await call(`/partner/orders/${pickup.id}/accept`, t.partner, {});
  // And one ready for pickup that nobody has come for yet (earlier runs' are handed over).
  for (const o of await call<{ id: string; fulfillment: string }[]>(`/partner/stores/${kyzyl.id}/orders?tab=ready`, t.partner))
    if (o.fulfillment === "pickup") await call(`/partner/orders/${o.id}/handover`, t.partner, {});
  const waiting = await order(t.other, kyzyl, { fulfillment: "pickup", address: undefined });
  await call(`/partner/orders/${waiting.id}/accept`, t.partner, {});
  await call(`/partner/orders/${waiting.id}/ready`, t.partner, {});

  // A support conversation and a courier application waiting for review.
  await call("/me/support", t.customer, { body: "🙏" });
  const thread = (await call<{ id: string; user: { name: string } }[]>("/admin/support", t.admin)).find((x) => x.user.name === NAMES.customer)!;
  await call(`/admin/support/${thread.id}`, t.admin, { body: "👌" });
  if (!(await call<{ status?: string } | null>("/me/courier-application", t.applicant))?.status)
    await call("/me/courier-application", t.applicant, { name: NAMES.applicant, vehicle: "bike" });
  // The applicant has photographed their ID (waiting for review) but not yet taken the selfie.
  await upload("/courier/documents/id_card", t.applicant);
  const applicantId = (await call<{ id: string }>("/me", t.applicant)).id;

  // A restaurant that signed up by itself: filled in and sent; an admin has checked two of its items.
  const { id: venueAppId } = await call<{ id: string }>("/partner/applications", t.venue, { type: "restaurant", name: APPLICATION.name, cityId: "samarkand", ownerName: NAMES.venue });
  const app = await call<{ verification: string; menuItems: number }>(`/partner/stores/${venueAppId}/application`, t.venue);
  if (app.verification === "draft") {
    const { url } = await upload<{ url: string }>(`/partner/stores/${venueAppId}/uploads`, t.venue);
    const cuisine = { ru: "Узбекская", en: "Uzbek", uz: "O'zbek", tg: "Ӯзбекӣ", fa: "ازبکی", tr: "Özbek" };
    await call(`/partner/stores/${venueAppId}/application`, t.venue, {
      info: { name: APPLICATION.name, cuisine, address: { ru: ADDRESS.street }, lat: ADDRESS.lat, lng: ADDRESS.lng, phone: PHONES.venue, imageUrl: url, halal: true },
      legal: { legalForm: "llc", legalName: APPLICATION.legalName, taxId: "301234567", bankName: APPLICATION.bankName, bankCode: "01088", bankAccount: "20208000905123456001" },
    }, "PATCH");
    const nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    for (const kind of ["registration", "tax_certificate", "owner_id", "photo_facade", "photo_hall", "photo_kitchen"]) await upload(`/partner/stores/${venueAppId}/application/documents/${kind}`, t.venue);
    for (const kind of ["sanitary", "halal"]) await upload(`/partner/stores/${venueAppId}/application/documents/${kind}`, t.venue, { expiresAt: nextYear });
    if (app.menuItems < 3) {
      // Dishes copied from Platan, whose names are translated.
      const category = await call<{ id: string }>(`/partner/stores/${venueAppId}/categories`, t.venue, { name: platan.categories[0]!.name });
      for (const i of items(platan).slice(0, 3)) await call(`/partner/stores/${venueAppId}/items`, t.venue, { categoryId: category.id, name: i.name, price: i.price, imageUrl: i.imageUrl, emoji: i.emoji });
    }
    await call(`/partner/stores/${venueAppId}/application/submit`, t.venue, {});
  }
  await call(`/admin/applications/${venueAppId}/documents/registration/review`, t.admin, { status: "approved" }).catch(() => undefined);
  await call(`/admin/applications/${venueAppId}/sections/info/review`, t.admin, { status: "ok" }).catch(() => undefined);

  // Courier bonuses in Samarkand: lunchtime peak hours on weekdays, and bad weather today.
  const bonuses = await call<{ bonuses: { kind: string; live: boolean }[] }>("/admin/cities/samarkand/bonuses", t.admin);
  if (!bonuses.bonuses.some((b) => b.kind === "peak")) await call("/admin/cities/samarkand/bonuses", t.admin, { kind: "peak", amount: 300000, weekdays: [1, 2, 3, 4, 5], fromMin: 660, toMin: 840 });
  if (!bonuses.bonuses.some((b) => b.kind === "weather" && b.live)) await call("/admin/cities/samarkand/bonuses", t.admin, { kind: "weather", amount: 500000, hours: 24 });

  // Platan (approved) sent its sanitary certificate after approval and it runs out soon; its lease waits for a check.
  type Doc = { kind: string; status: string };
  const docs = (await call<{ documents: Doc[] }>(`/partner/stores/${platan.id}/application`, t.partner)).documents;
  if (!docs.some((d) => d.kind === "sanitary" && d.status === "approved")) {
    await upload(`/partner/stores/${platan.id}/documents/sanitary/renew`, t.partner, { expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10) });
    await call(`/admin/applications/${platan.id}/documents/sanitary/review`, t.admin, { status: "approved", expiresAt: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10) });
  }
  if (!docs.some((d) => d.kind === "lease")) await upload(`/partner/stores/${platan.id}/documents/lease/renew`, t.partner);

  const people = (await call<{ rows: { name: string | null }[] }>("/admin/users", t.admin)).rows.map((u) => u.name ?? "").filter(Boolean);
  const fixtures: Fixtures = {
    tokens: { admin: t.admin, partner: t.partner, courier: t.courier, customer: t.customer, venue: t.venue },
    platanId: platan.id,
    activeOrderId: active.id,
    deliveredOrderId: delivered.id,
    supportThreadId: thread.id,
    courierId: before.userId,
    applicantId,
    venueAppId,
    address: ADDRESS,
    cart: {
      storeId: platan.id,
      storeName: platan.name,
      // Keyed by cart line, as the app keeps it: a dish with other options is another line.
      items: Object.fromEntries(
        lines(platan).map(({ item: i, options }) => [
          cartLineKey(i.id, options.map((o) => o.id)),
          {
            menuItemId: i.id, quantity: 1, unit: i.unit, price: i.price + options.reduce((a, o) => a + o.price, 0), name: i.name, emoji: i.emoji,
            imageUrl: i.imageUrl, weightLabel: i.weightLabel, options: options.map((o) => ({ id: o.id, name: o.name, price: o.price })),
          },
        ]),
      ),
    },
    optionDish: lines(platan)[1]!.item.name,
    people: [...new Set([...people, ...Object.values(NAMES), ...Object.values(APPLICATION)])],
    cities: MORE_CITIES.map(({ id, timezone, name }) => ({ id, timezone, name })),
  };
  mkdirSync(dirname(FIXTURES), { recursive: true });
  writeFileSync(FIXTURES, JSON.stringify(fixtures, null, 2));
  writeFileSync(SESSIONS, JSON.stringify(sessions, null, 2));
});
