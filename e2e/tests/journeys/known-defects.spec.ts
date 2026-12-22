import { call } from "../../support/api";
import { API } from "../../support/env";
import { admin, courier, dialog, expect, HOME, newNumber, order, P, person, sees, seen, tap, test, unique, usd, venue, W } from "../../support/journey";
import { dictText } from "../../support/texts";

/**
 * Defects of the apps' own screens, listed in docs/QA-FINDINGS.md: each fixed one has a test here that keeps it
 * fixed; a new one still open is a `knownDefect`. Those of the API are in apps/api/test.
 */

test("UI-01: every delivery time the checkout offers can be ordered", async ({ phone }) => {
  const v = await venue("platform");
  const customer = await person("QA LATER");
  const app = await phone(customer, `/store/${v.slug}`);
  // A phone set to another zone, half an hour off the venue's: the times are still the venue's.
  const cdp = await app.context().newCDPSession(app);
  await cdp.send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Kabul" });
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, P("cart.next"));
  const place = app.getByRole("button", { name: P("checkout.place") });
  await expect(place).toBeEnabled();
  const slots = app.getByText(/^\d\d:\d\d–\d\d:\d\d$/).filter({ visible: true });
  await expect(slots.first()).toBeVisible();
  const labels = await slots.allTextContents();
  expect(labels.length).toBeGreaterThanOrEqual(7);
  for (const label of [labels[0]!, labels.at(-1)!]) {
    const quoted = app.waitForResponse((r) => r.url() === `${API}/orders/quote`);
    await slots.filter({ hasText: label }).click();
    const q = await quoted;
    expect(q.status(), `${label}: ${await q.text()}`).toBe(200);
    const { scheduledFor } = q.request().postDataJSON() as { scheduledFor: string };
    expect(new Date(scheduledFor).toLocaleTimeString("en-GB", { timeZone: "Asia/Samarkand", hour: "2-digit", minute: "2-digit" })).toBe(label.slice(0, 5));
  }
  await expect(place).toBeEnabled();
  await place.click();
  await expect(app).toHaveURL(/\/order\//);
});

test("UI-01: a venue that closes soon is offered only for the hours it is open", async ({ phone }) => {
  const v = await venue("platform");
  // Open from an hour ago until two full hours from now, by the venue's clock.
  const at = (h: number) => `${String(Number(new Date(Date.now() + h * 3600_000).toLocaleTimeString("en-GB", { timeZone: "Asia/Samarkand", hour: "2-digit" }).slice(0, 2)) % 24).padStart(2, "0")}:00`;
  const day = [[at(-1), at(3)]];
  await call(`/partner/stores/${v.id}/hours`, v.owner.token, { hours: Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, day])) }, "PUT");
  const app = await phone(await person("QA CLOSING"), `/store/${v.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, P("cart.next"));
  const slots = app.getByText(/^\d\d:\d\d–\d\d:\d\d$/).filter({ visible: true });
  await expect(slots.last()).toHaveText(`${at(2)}–${at(3)}`);
  expect(await slots.count()).toBeLessThanOrEqual(2);
});

test("UI-02: only a halal venue is shown as halal", async ({ phone }) => {
  for (const halal of [false, true]) {
    const v = await venue("platform", { halal });
    const app = await phone(null, `/store/${v.slug}`);
    const label = app.getByText(P("common.halal"), { exact: true }).filter({ visible: true });
    await sees(app, "QA PLOV");
    await expect(label).toHaveCount(halal ? 1 : 0);
    await tap(app, "QA PLOV");
    // Its card is open over the menu.
    await expect(app.getByText("QA PLOV", { exact: true }).filter({ visible: true })).toHaveCount(2);
    await expect(label).toHaveCount(halal ? 2 : 0);
  }
});

test("UI-03: a customer in another city sees that city's venues, by their address or by choosing it", async ({ phone }) => {
  const a = await admin();
  // One of the fixtures' cities, open for this test only: a new one each time would pile up in the admin lists.
  const id = "istanbul";
  const at = { lat: 41.0082, lng: 28.9784 };
  await call(`/admin/cities/${id}`, a, { active: true }, "PATCH");
  try {
    const [there, here] = [await venue("platform", { cityId: id, ...at }), await venue("platform")];
    const cities = await call<{ id: string; name: { en: string } }[]>("/cities");
    const name = (c: string) => cities.find((x) => x.id === c)!.name.en;
    // Their address decides the city.
    const moved = await phone(null, "/", { address: { ...HOME, ...at } });
    await sees(moved, there.name);
    await expect(moved.getByText(here.name)).toHaveCount(0);

    // Without an address they choose it; the cart of the city before is emptied.
    const app = await phone(null, `/store/${here.slug}`, { address: null });
    await tap(app, `+ ${P("common.add")}`);
    await expect(app.getByText(new RegExp(`·\\s*${here.name}`)).first()).toBeVisible();
    await app.goto("/");
    await sees(app, here.name);
    await app.getByText(P("home.chooseAddress")).first().click();
    await app.getByText(P("address.city"), { exact: true }).click();
    await app.getByText(name(id), { exact: true }).filter({ visible: true }).last().click();
    await app.getByLabel(P("common.back")).first().click();
    await sees(app, there.name);
    await expect(app.getByText(here.name)).toHaveCount(0);
    await expect(app.getByText(`${P("home.deliverTo")} · ${name(id)}`)).toBeVisible();
  } finally {
    await call(`/admin/cities/${id}`, a, { active: false }, "PATCH");
  }
});

test("UI-04: the checkout suggests only promo codes that work", async ({ phone }) => {
  const a = await admin();
  const v = await venue("platform");
  const customer = await person("QA SUGGESTED");
  // Codes of its own: the demo ones are on the screens other tests look at.
  const [good, off, first] = ["GOOD", "OFF", "FIRST"].map((x) => unique(`QA${x}`).replace(" ", ""));
  const title = { ru: "QA" };
  await call("/admin/promos", a, { code: good, title, kind: "free_delivery", listed: true });
  await call("/admin/promos", a, { code: off, title, kind: "free_delivery", listed: true });
  await call(`/admin/promos/${off}`, a, { active: false }, "PATCH");
  await call("/admin/promos", a, { code: first, title, kind: "free_delivery", listed: true, firstOrder: true });
  await order(customer, v);
  try {
    const app = await phone(customer, `/store/${v.slug}`);
    await tap(app, `+ ${P("common.add")}`);
    await tap(app, new RegExp(`·\\s*${v.name}`));
    await tap(app, P("cart.next"));
    await tap(app, P("checkout.promo"));
    await sees(app, P("checkout.apply"));
    await sees(app, good!);
    for (const code of [off!, first!]) await expect(app.getByText(code)).toHaveCount(0);
    // Typed in all the same, it is refused with the reason.
    await app.getByPlaceholder(P("checkout.promoEnter")).fill(first!);
    await tap(app, P("checkout.apply"));
    await sees(app, P("errors.promo_first_order"));
    await expect(app.getByRole("button", { name: P("checkout.place") })).toBeEnabled();
  } finally {
    for (const code of [good, first]) await call(`/admin/promos/${code}`, a, { active: false }, "PATCH");
  }
});

test("UI-05: the cart's total is the total of the checkout", async ({ phone }) => {
  const v = await venue("platform");
  const customer = await person("QA TOTAL");
  const app = await phone(customer, `/store/${v.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  // The last dish of the menu.
  const { total, serviceFee } = await call<{ total: number; serviceFee: number }>("/orders/quote", customer.token, { storeId: v.id, items: [{ menuItemId: v.dishes[1]!.id, quantity: 1 }], address: HOME });
  expect(serviceFee).toBeGreaterThan(0);
  await expect(app.getByRole("button", { name: P("cart.next") })).toContainText(usd(total));
  await sees(app, P("checkout.serviceFee"));
  await tap(app, P("cart.next"));
  await expect(app.getByRole("button", { name: P("checkout.place") })).toContainText(usd(total));
});

test("UI-06: a moment without connection does not sign the web panel out", async ({ web }) => {
  const v = await venue("platform");
  const board = await web(v.owner.token, "/partner", v);
  await expect(board.getByRole("link", { name: W("partner.nav.orders") })).toBeVisible();
  await board.route(`${API}/me`, (r) => r.abort());
  await board.reload();
  await expect(board.getByText(W("app.offline"))).toBeVisible();
  await expect(board).toHaveURL(/\/partner/);
  await board.unroute(`${API}/me`);
  // Asked again by itself.
  await expect(board.getByRole("link", { name: W("partner.nav.orders") })).toBeVisible();
  await expect(board.getByText(W("app.offline"))).toHaveCount(0);
});

test("UI-07: asked for a code too soon, the app says how long to wait", async ({ phone }) => {
  const number = newNumber();
  await call("/auth/otp/request", undefined, { phone: `+998${number}` });
  const app = await phone(null, "/login");
  await app.getByTestId("phone").fill(number);
  await tap(app, P("login.getCode"));
  await sees(app, P("login.codeTitle"));
  await expect(app.getByText(new RegExp(P("login.resendIn").replace("{{s}}", "\\d+")))).toBeVisible();
  await expect(seen(app, P("login.resend"))).toHaveCount(0);
});

test("UI-08: the next person on the same phone does not see the last one's orders", async ({ phone }) => {
  const v = await venue("platform");
  const first = await person("QA FIRST");
  await order(first, v);
  const app = await phone(first, "/orders", { cart: { storeId: v.id, storeName: v.name, items: { x: { menuItemId: v.dishes[0]!.id, quantity: 1, unit: "pcs", price: 1200, name: { ru: "QA PLOV" }, emoji: "", imageUrl: "", weightLabel: null } } } });
  await sees(app, v.name);
  await tap(app, P("tabs.profile"));
  await tap(app, P("profile.logout"));
  await sees(app, P("profile.logoutTitle"));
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
  await expect(app.getByText(v.name).filter({ visible: true })).toHaveCount(0);
  // Nor their address or cart.
  await tap(app, P("tabs.cart"));
  await expect(app.getByText("QA PLOV").filter({ visible: true })).toHaveCount(0);
  await tap(app, P("tabs.home"));
  await sees(app, P("home.chooseAddress"));
});

test("UI-09: the customer reads why the venue declined, in their own language", async ({ phone, web }) => {
  const v = await venue("platform");
  const customer = await person("QA WHY");
  const o = await order(customer, v);
  await call(`/partner/orders/${o.id}/reject`, v.owner.token, { reason: "QA NO GAS" });
  const app = await phone(customer, `/order/${o.id}`);
  await sees(app, P("order.rejected"));
  await sees(app, "QA NO GAS");

  // One of the usual reasons, chosen by a venue that works in Russian.
  const another = await order(customer, v);
  const board = await web(v.owner.token, "/partner", v);
  await board.evaluate(() => localStorage.setItem("zarify-web-locale", "ru"));
  await board.reload();
  const card = board.getByRole("article").filter({ hasText: customer.name });
  await card.getByRole("button", { name: dictText("web", "ru", "partner.orders.reject") }).click();
  await dialog(board).getByRole("button", { name: dictText("web", "ru", "partner.orders.reasons.noItems") }).click();
  await expect(card).toHaveCount(0);
  await app.goto(`/order/${another.id}`);
  await sees(app, P("order.why.noItems"));
});

test("UI-10: with only the street typed, the app puts the pin there, or asks to", async ({ phone }) => {
  const app = await phone(null, "/", { address: null });
  await tap(app, P("home.chooseAddress"));
  await expect(app.locator(".leaflet-container")).toBeVisible();
  let found: object[] = [];
  await app.route((u) => u.pathname.endsWith("/geo/search"), (r) => r.fulfill({ json: found }));
  const go = app.getByRole("button", { name: P("address.deliverHere") });
  await go.click();
  await sees(app, P("address.needStreet"));
  const street = app.getByRole("textbox").filter({ visible: true }).nth(1);
  await street.fill("REGISTAN 5");
  await go.click();
  await sees(app, P("address.movePin"));
  await expect(app).toHaveURL(/address/);
  // Found on the map: the pin is there, to be checked before it is used.
  found = [{ street: "REGISTAN STREET", label: "", lat: HOME.lat, lng: HOME.lng }];
  await go.click();
  await sees(app, P("address.checkPin"));
  await expect(street).toHaveValue("REGISTAN 5");
  await go.click();
  await sees(app, P("home.allRestaurants"));
  await sees(app, "REGISTAN 5");
});

test("UI-11: a venue without ratings does not show a rating of 0", async ({ phone }) => {
  const v = await venue("platform");
  const app = await phone(null, `/store/${v.slug}`);
  await sees(app, "QA PLOV");
  await sees(app, P("common.newVenue"));
  await sees(app, P("common.noRatings"));
  await expect(app.getByText("0", { exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("UI-12: a courier who now needs another document is not told that one has expired", async ({ phone }) => {
  const rider = await courier();
  // A car needs its registration too, which nobody has asked for yet.
  await call(`/admin/couriers/${rider.id}`, await admin(), { vehicle: "car" }, "PATCH");
  const app = await phone(rider, "/courier");
  await sees(app, P("courier.work.goOnline"));
  await sees(app, P("courier.docs.needed"));
  await expect(seen(app, P("courier.docs.renew"))).toHaveCount(0);

  // One whose document has run out is told so.
  const other = await courier();
  await call(`/admin/couriers/${other.id}/documents/id_card/review`, await admin(), { status: "approved", expiresAt: new Date(Date.now() - 86_400_000).toISOString() });
  const theirs = await phone(other, "/courier");
  await sees(theirs, P("courier.docs.renew"));
  await expect(seen(theirs, P("courier.docs.needed"))).toHaveCount(0);
});

test("ORD-03: a venue's courier given two orders sees and opens both", async ({ phone }) => {
  const v = await venue("own");
  const rider = await courier(v);
  const placed = [await order(await person("QA ONE"), v), await order(await person("QA TWO"), v)];
  for (const o of placed) {
    await call(`/partner/orders/${o.id}/accept`, v.owner.token, {});
    await call(`/partner/orders/${o.id}/assign`, v.owner.token, { courierId: rider.id });
  }
  const app = await phone(rider, "/courier");
  const open = app.getByRole("button", { name: P("courier.work.open") });
  await expect(open).toHaveCount(2);
  for (const [i, o] of placed.entries()) {
    await open.nth(i).click();
    await expect(app).toHaveURL(new RegExp(`/courier/order/${o.id}`));
    await sees(app, P("courier.order.pickedUp"));
    await app.goto("/courier");
  }
});

test("ORD-02: the venue moves an order from one of its couriers to another", async ({ web }) => {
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
  await expect(card.getByRole("button", { name: free.name })).toBeVisible();
});

test("UI-13: an order clicked right after typing in the search opens, on a slow connection too", async ({ web }) => {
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
  expect(new URL(office.url()).pathname).toBe(`/admin/orders/${o.id}`);
  await expect(office.getByRole("heading", { name: new RegExp(String(o.number)) })).toBeVisible();
  // The search itself still works.
  await office.goto("/admin/orders");
  await office.getByRole("searchbox").fill(String(o.number));
  await expect(office).toHaveURL(new RegExp(`q=${o.number}`));
  await expect(row).toBeVisible();
  await call(`/admin/orders/${o.id}/cancel`, await admin(), { reason: "QA" });
});
