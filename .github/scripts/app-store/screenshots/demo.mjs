// The people and orders on the App Store screenshots: Dilnoza in Samarkand, whose order Azamat is bringing.
//   node demo.mjs <file for what the app keeps on the phone>
// Needs the API with the demo catalog (seed.ts, then demo.sql) at API_URL and its database at DATABASE_URL.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const API = process.env.API_URL ?? "http://localhost:3100/v1";
const DEMO = { admin: "+998111111111", courier: "+998222222222", partner: "+998333333333", customer: "+998901234567" };
const ADDRESS = { street: "Registan St, 12", lat: 39.6502, lng: 66.9712, entrance: "2", floor: "4", flat: "17" };

async function call(path, token, body, method = body === undefined ? "GET" : "POST") {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json;
}
async function login(phone) {
  await call("/auth/otp/request", undefined, { phone });
  return (await call("/auth/otp/verify", undefined, { phone, code: "1234" })).token;
}
const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL.replace(/\?.*/, ""), "-v", "ON_ERROR_STOP=1", "-qc", q], { stdio: "inherit" });

const admin = await login(DEMO.admin);
const courier = await login(DEMO.courier);
const partner = await login(DEMO.partner);
const customer = await login(DEMO.customer);
// The app signs in with these numbers next: without this it would be "too soon" for another code.
sql(`UPDATE "OtpCode" SET "createdAt" = "createdAt" - interval '5 minutes'`);
await call("/me", customer, { name: "Dilnoza" }, "PATCH");
await call("/me/addresses", customer, ADDRESS);

const venue = await call("/stores/platan");
const dish = (store, ru) => {
  const item = store.categories.flatMap((c) => c.items).find((i) => i.name.ru === ru);
  if (!item) throw new Error(`${store.name} has no ${ru}`);
  return item;
};

// The order on its way: the courier is halfway between the venue and the customer.
await call("/courier/online", courier, { online: true });
await call("/courier/location", courier, { lat: venue.lat, lng: venue.lng });
const items = [["Ифтар-сет на двоих", 1], ["Самаркандский плов", 1], ["Зелёный чай, чайник", 1]].map(([ru, quantity]) => ({ menuItemId: dish(venue, ru).id, quantity, options: [] }));
const { id } = await call("/orders", customer, { storeId: venue.id, items, address: ADDRESS });
await call(`/partner/orders/${id}/accept`, partner, {});
await call(`/courier/orders/${id}/accept`, courier, {});
await call(`/courier/orders/${id}/arrived`, courier, {});
await call(`/partner/orders/${id}/ready`, partner, {});
await call(`/courier/orders/${id}/pickup`, courier, {});
const between = { lat: (venue.lat + ADDRESS.lat) / 2, lng: (venue.lng + ADDRESS.lng) / 2 };
await call("/courier/location", courier, between);
// It did not all happen in one second.
sql(`UPDATE "Order" SET "createdAt" = "createdAt" - interval '26 minutes' WHERE id = '${id}'`);
for (const [status, minutes] of [["placed", 26], ["cooking", 24], ["ready", 9], ["picked_up", 5]])
  sql(`UPDATE "OrderEvent" SET "createdAt" = "createdAt" - interval '${minutes} minutes' WHERE "orderId" = '${id}' AND "to" = '${status}'`);

const plov = await call("/stores/karimbek");
const line = (ru, quantity) => {
  const i = dish(plov, ru);
  return [i.id, { menuItemId: i.id, quantity, unit: i.unit, price: i.price, name: i.name, emoji: i.emoji, imageUrl: i.imageUrl, weightLabel: i.weightLabel, options: [] }];
};
const out = {
  orderId: id,
  // A dish with extras to choose, of another venue than the cart's.
  otherDish: `/store/${venue.slug}?item=${dish(venue, "Самаркандский плов").id}`,
  between,
  customer: { locale: "en", theme: "registan", city: "samarkand", address: ADDRESS, customerMode: false, partnerStoreId: null },
  cart: { storeId: plov.id, storeName: plov.name, items: Object.fromEntries([line("Самаркандский плов", 2), line("Шашлык из баранины", 1), line("Зелёный чай, чайник", 2)]) },
};
writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
console.log(`Order ${id} is on its way; ${(await call("/admin/orders?status=active", admin)).rows.length} active`);
