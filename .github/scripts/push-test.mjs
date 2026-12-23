// Tries a push notification for real: checks that Expo has Firebase's key for this app, then, as the review
// accounts, orders from the test kitchen for pickup, accepts the order (the customer's phone gets "Order accepted")
// and cancels it again (a second notification). No courier is called and no money is recorded.
// The phone must be signed in as the customer, +998000000001, with notifications allowed.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const API = process.env.API_URL;
const code = process.env.REVIEW_CODE;
const app = JSON.parse(readFileSync("apps/mobile/app.json", "utf8")).expo;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function expo() {
  const query = `query($name: String!, $pkg: String) { app { byFullName(fullName: $name) { androidAppCredentials(filter: { applicationIdentifier: $pkg }) { googleServiceAccountKeyForFcmV1 { projectIdentifier } } } } }`;
  const res = await fetch("https://api.expo.dev/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.EXPO_TOKEN}` },
    body: JSON.stringify({ query, variables: { name: `@${app.owner}/${app.slug}`, pkg: app.android.package } }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.errors || !json.data) return console.log(`- Expo: could not be asked (${res.status} ${json.errors?.[0]?.message ?? ""})`);
  const key = json.data.app.byFullName.androidAppCredentials.map((c) => c.googleServiceAccountKeyForFcmV1).find(Boolean);
  if (!key) {
    console.log("::error::Expo has no FCM V1 service account key for this app: no notification can reach a phone");
    return void (process.exitCode = 1);
  }
  const mine = JSON.parse(process.env.GOOGLE_SERVICES_JSON || "{}").project_info?.project_id;
  if (mine && mine !== key.projectIdentifier) {
    console.log("::error::Expo's FCM V1 key and google-services.json are from different Firebase projects");
    return void (process.exitCode = 1);
  }
  console.log("- Expo: has the FCM V1 key, from the same Firebase project as the app");
}

async function call(path, token, body) {
  const res = await fetch(API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path.replace(/[a-z0-9]{20,}/g, "…")}: ${res.status} ${json?.code ?? json?.message ?? ""}`);
  return json;
}
async function signIn(phone) {
  await call("/auth/otp/request", null, { phone });
  return (await call("/auth/otp/verify", null, { phone, code })).token;
}

await expo();
if (process.exitCode) process.exit();
const customer = await signIn("+998000000001");
const venue = await signIn("+998000000003");
console.log("- Review accounts: customer and venue owner signed in");
const t = await call("/me/push-token/test", customer, {});
console.log(`- Phones signed in as the customer: ${t.phones}${t.phones ? `; test notification: ${t.results.join(", ")}` : ""}`);
if (!t.phones) {
  console.log("::error::No phone is registered for +998000000001: sign in to the app with it, allow notifications, and open the app again");
  process.exit(1);
}
const order = await call("/orders", customer, { storeId: "test-store", items: [{ menuItemId: "test-item-plov", quantity: 1 }], fulfillment: "pickup", comment: "Push test", key: randomUUID() });
console.log(`- Order ${order.number} placed`);
try {
  await call(`/partner/orders/${order.id}/accept`, venue, {});
  console.log(`- Accepted at ${new Date().toISOString()}: "Order accepted" sent to the customer's phones`);
  await wait(25);
} finally {
  await call(`/partner/orders/${order.id}/cancel`, venue, { reason: "Push test" });
  console.log(`- Cancelled at ${new Date().toISOString()}: a second notification sent`);
}
