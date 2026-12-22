import { call } from "../../support/api";
import { API } from "../../support/env";
import { admin, courier, dialog, expect, HOME, knownDefect, newNumber, order, P, person, sees, seen, tap, unique, venue, W } from "../../support/journey";

/** Defects of the apps' own screens, listed in docs/QA-FINDINGS.md. Those of the API are in apps/api/test. */

const SOON = { timeout: 5000 };

knownDefect("UI-01", "every delivery time the checkout offers can be ordered", async ({ phone }) => {
  const v = await venue("platform");
  const customer = await person("QA LATER");
  const app = await phone(customer, `/store/${v.slug}`);
  // The first slot starts at the next full hour of the phone's clock. Kabul is half an hour off most zones,
  // so in one of the two that hour is less than 30 minutes away, too soon for the API.
  const cdp = await app.context().newCDPSession(app);
  await cdp.send("Emulation.setTimezoneOverride", { timezoneId: new Date().getUTCMinutes() >= 30 ? "Asia/Samarkand" : "Asia/Kabul" });
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, P("cart.next"));
  await expect(app.getByRole("button", { name: P("checkout.place") })).toBeEnabled();
  const slots = app.getByText(/^\d\d:\d\d–\d\d:\d\d$/).filter({ visible: true });
  await slots.nth(1).click();
  await expect(app.getByRole("button", { name: P("checkout.place") })).toBeEnabled();
  const quoted = app.waitForResponse((r) => r.url() === `${API}/orders/quote`);
  await slots.first().click();
  if ((await quoted).status() === 400) expect(await (await quoted).json()).toMatchObject({ code: "invalid_schedule_time" });
  return () => expect(app.getByRole("button", { name: P("checkout.place") })).toBeEnabled(SOON);
});

knownDefect("UI-02", "a venue that is not halal is not shown as halal", async ({ phone }) => {
  const v = await venue("platform", { halal: false });
  const app = await phone(null, `/store/${v.slug}`);
  await sees(app, "QA PLOV");
  return () => expect(app.getByText(P("common.halal"), { exact: true }).filter({ visible: true })).toHaveCount(0, SOON);
});

knownDefect("UI-03", "a customer in another city sees that city's venues", async ({ phone }) => {
  const a = await admin();
  // One of the fixtures' cities, open for this test only: a new one each time would pile up in the admin lists.
  const id = "istanbul";
  const at = { lat: 41.0082, lng: 28.9784 };
  await call(`/admin/cities/${id}`, a, { active: true }, "PATCH");
  try {
    const v = await venue("platform", { cityId: id, ...at });
    const app = await phone(null, "/", { address: { ...HOME, ...at } });
    await sees(app, P("home.allRestaurants"));
    await expect(seen(app, "Platan")).toBeVisible();
    const shown = await seen(app, v.name).isVisible();
    return async () => expect(shown).toBe(true);
  } finally {
    await call(`/admin/cities/${id}`, a, { active: false }, "PATCH");
  }
});

knownDefect("UI-04", "the checkout suggests only promo codes that work", async ({ phone }) => {
  const a = await admin();
  const v = await venue("platform");
  const customer = await person("QA SUGGESTED");
  await call("/admin/promos/DOSTAVKA", a, { active: false }, "PATCH");
  try {
    const app = await phone(customer, `/store/${v.slug}`);
    await tap(app, `+ ${P("common.add")}`);
    await tap(app, new RegExp(`·\\s*${v.name}`));
    await tap(app, P("cart.next"));
    await tap(app, P("checkout.promo"));
    await sees(app, P("checkout.apply"));
    const suggested = await seen(app, "DOSTAVKA").isVisible();
    return async () => expect(suggested).toBe(false);
  } finally {
    await call("/admin/promos/DOSTAVKA", a, { active: true }, "PATCH");
  }
});

knownDefect("UI-05", "the cart's total is the total of the checkout", async ({ phone }) => {
  const v = await venue("platform");
  const customer = await person("QA TOTAL");
  const app = await phone(customer, `/store/${v.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  const amount = async (key: string) => (await app.getByRole("button", { name: P(key) }).textContent())!.match(/\$[\d.]+/)![0];
  await expect(app.getByRole("button", { name: P("cart.next") })).toContainText("$");
  const cart = await amount("cart.next");
  await tap(app, P("cart.next"));
  await expect(app.getByRole("button", { name: P("checkout.place") })).toContainText("$");
  const checkout = await amount("checkout.place");
  return async () => expect(cart).toBe(checkout);
});

knownDefect("UI-06", "a moment without connection does not sign the web panel out", async ({ web }) => {
  const v = await venue("platform");
  const board = await web(v.owner.token, "/partner", v);
  await expect(board.getByRole("link", { name: W("partner.nav.orders") })).toBeVisible();
  await board.route(`${API}/me`, (r) => r.abort());
  await board.reload();
  await board.waitForLoadState("networkidle");
  return () => expect(board.locator("input[type=tel]")).toHaveCount(0, SOON);
});

knownDefect("UI-07", "asked for a code too soon, the app says how long to wait", async ({ phone }) => {
  const number = newNumber();
  await call("/auth/otp/request", undefined, { phone: `+998${number}` });
  const app = await phone(null, "/login");
  await app.getByTestId("phone").fill(number);
  await tap(app, P("login.getCode"));
  await sees(app, P("login.codeTitle"));
  return () => expect(seen(app, P("login.resend"))).toHaveCount(0, SOON);
});

knownDefect("UI-08", "the next person on the same phone does not see the last one's orders", async ({ phone }) => {
  const v = await venue("platform");
  const first = await person("QA FIRST");
  await order(first, v);
  const app = await phone(first, "/orders");
  await sees(app, v.name);
  await tap(app, P("tabs.profile"));
  await tap(app, P("profile.logout"));
  await sees(app, P("profile.guest"));
  await tap(app, P("profile.signIn"));
  await app.getByTestId("phone").fill(newNumber());
  await tap(app, P("login.getCode"));
  await app.getByTestId("code").fill("1234");
  const second = unique("QA SECOND");
  await app.getByPlaceholder(P("login.name")).fill(second);
  await tap(app, P("login.continue"));
  await sees(app, second);
  await tap(app, P("tabs.orders"));
  await sees(app, P("order.history"));
  const theirs = await seen(app, v.name).isVisible();
  return async () => expect(theirs).toBe(false);
});

knownDefect("UI-09", "the customer reads why the venue declined", async ({ phone }) => {
  const v = await venue("platform");
  const customer = await person("QA WHY");
  const o = await order(customer, v);
  await call(`/partner/orders/${o.id}/reject`, v.owner.token, { reason: "QA NO GAS" });
  const app = await phone(customer, `/order/${o.id}`);
  await sees(app, P("order.rejected"));
  return () => expect(seen(app, "QA NO GAS")).toBeVisible(SOON);
});

knownDefect("UI-10", "with the street typed, the address can be used, or the app says what is missing", async ({ phone }) => {
  const app = await phone(null, "/address", { address: null });
  await expect(app.locator(".leaflet-container")).toBeVisible();
  await app.getByRole("textbox").nth(1).fill("REGISTAN 5");
  return () => expect(app.getByRole("button", { name: P("address.deliverHere") })).toBeEnabled(SOON);
});

knownDefect("UI-11", "a venue without ratings does not show a rating of 0", async ({ phone }) => {
  const v = await venue("platform");
  const app = await phone(null, `/store/${v.slug}`);
  await sees(app, "QA PLOV");
  return () => expect(app.getByText("0", { exact: true }).filter({ visible: true })).toHaveCount(0, SOON);
});

knownDefect("UI-12", "a courier the admin added without documents is not told that one has expired", async ({ phone }) => {
  const rider = await courier();
  const app = await phone(rider, "/courier");
  await sees(app, P("courier.work.goOnline"));
  return () => expect(seen(app, P("courier.docs.renew"))).toHaveCount(0, SOON);
});

knownDefect("ORD-02", "the venue moves an order from one of its couriers to another", async ({ web }) => {
  const v = await venue("own");
  const [ill, free] = [await courier(v), await courier(v)];
  const customer = await person("QA REASSIGN");
  const o = await order(customer, v);
  await call(`/partner/orders/${o.id}/accept`, v.owner.token, {});
  await call(`/partner/orders/${o.id}/assign`, v.owner.token, { courierId: ill.id });
  const board = await web(v.owner.token, "/partner", v);
  const card = board.getByRole("article").filter({ hasText: customer.name });
  await card.getByRole("button", { name: W("partner.orders.reassign") }).click();
  await dialog(board).getByRole("listitem").filter({ hasText: free.name }).getByRole("button").click();
  return () => expect(card.getByRole("button", { name: free.name })).toBeVisible(SOON);
});

knownDefect("UI-13", "an order clicked right after typing in the search opens, on a slow connection too", async ({ web }) => {
  const customer = await person("QA QUICK");
  const o = await order(customer, await venue("platform"));
  const office = await web(await admin(), "/admin/orders");
  // The order's page takes a second to arrive.
  await office.route((u) => u.pathname === `/admin/orders/${o.id}`, async (r) => {
    await new Promise((done) => setTimeout(done, 1000));
    await r.continue().catch(() => undefined); // the page may have given up on it
  });
  const row = office.getByRole("row").filter({ hasText: customer.name });
  await expect(row).toBeVisible();
  await office.getByRole("searchbox").fill(String(o.number));
  await row.getByRole("link").first().click();
  await office.waitForTimeout(3000);
  const path = new URL(office.url()).pathname;
  await call(`/admin/orders/${o.id}/cancel`, await admin(), { reason: "QA" });
  return async () => expect(path).toBe(`/admin/orders/${o.id}`);
});
