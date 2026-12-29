import { call } from "../../support/api";
import { admin, button, digits, expect, order, P, person, sees, seen, staff, tap, test, usd, venue, W, type Venue } from "../../support/journey";

let v: Venue;
test.beforeAll(async () => {
  v = await venue("platform");
});

test("Pickup: the customer orders without an address, the manager hands it over on the phone", async ({ phone }) => {
  const customer = await person("QA PICKUP");
  const manager = await staff(v, "manager");
  const app = await phone(customer, `/store/${v.slug}`, { address: null });
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, P("cart.next"));
  await tap(app, P("checkout.pickup"));
  await sees(app, P("checkout.cashPickup"));
  await expect(seen(app, P("checkout.tipHint"))).toHaveCount(0);
  await tap(app, P("checkout.place"));
  await sees(app, P("order.placed"));

  const kitchen = await phone(manager, "/partner");
  await sees(kitchen, customer.name);
  await tap(kitchen, P("partner.orders.accept"));
  await sees(app, P("order.cooking"));
  await tap(kitchen, P("partner.orders.tabs.work"));
  await tap(kitchen, P("partner.orders.readyPickup"));
  await sees(app, P("order.readyPickup"));
  await tap(kitchen, P("partner.orders.tabs.ready"));
  await tap(kitchen, P("partner.orders.handover"));
  await sees(app, P("order.rateTitle"));
});

test("The customer cancels before the venue accepts; after that only support can", async ({ phone }) => {
  const customer = await person("QA CANCEL");
  const first = await order(customer, v);
  const app = await phone(customer, `/order/${first.id}`);
  await tap(app, P("order.cancel"));
  await tap(app, P("order.reasons.mistake"));
  await sees(app, P("order.cancelled"));

  // For pickup: a delivery being cooked would be offered to the courier of delivery.spec.ts.
  const second = await order(customer, v, { fulfillment: "pickup", address: undefined });
  await call(`/partner/orders/${second.id}/accept`, v.owner.token, {});
  await app.goto(`/order/${second.id}`);
  await sees(app, P("order.cancelOnlyBefore"));
  await expect(seen(app, P("order.cancel"), true)).toHaveCount(0);
  await call(`/admin/orders/${second.id}/cancel`, await admin(), { reason: "QA" });
});

test("The venue declines on the web board; the customer sees it and repeats the order", async ({ phone, web }) => {
  const customer = await person("QA REJECTED");
  const o = await order(customer, v);
  const app = await phone(customer, `/order/${o.id}`);
  await sees(app, P("order.placed"));
  const board = await web(v.owner.token, "/partner", v);
  const card = board.getByRole("article").filter({ hasText: customer.name });
  await button(card, "partner.orders.reject").click();
  await button(card, "partner.orders.reasons.busy").click();
  await expect(card).toHaveCount(0);
  await sees(app, P("order.rejected"));
  await tap(app, P("order.repeat"));
  await sees(app, P("cart.next"));
  await sees(app, "QA PLOV");
  await sees(app, usd(2400));
});

test("The dish card: − and + choose how many, then change the cart; other options are a line of their own", async ({ phone }) => {
  const own = await venue("platform");
  const [category] = await call<{ id: string }[]>(`/partner/stores/${own.id}/menu`, own.owner.token);
  const option = (name: string, price = 0) => ({ name: { ru: name }, price });
  const items = `/partner/stores/${own.id}/items`;
  const dish = await call<{ id: string }>(items, own.owner.token, { categoryId: category!.id, name: { ru: "QA KEBAB" }, price: 1000, emoji: "🍢" });
  await call(`${items}/${dish.id}/options`, own.owner.token, { groups: [{ name: { ru: "QA SAUCE" }, min: 0, max: 1, options: [option("QA TOMATO"), option("QA GARLIC", 200)] }] }, "PUT");
  const customer = await person("QA CARD");
  const app = await phone(customer, `/store/${own.slug}`);
  await tap(app, "QA KEBAB");
  const card = app.getByRole("dialog");
  const plus = card.getByLabel("+", { exact: true });
  const minus = card.getByLabel("−", { exact: true });
  await card.getByRole("radio", { name: "QA GARLIC" }).click();
  await plus.click();
  await plus.click();
  await minus.click();
  await expect(card.getByText(usd(2400), { exact: true })).toBeVisible();
  await card.getByRole("button", { name: P("store.options.add") }).click();
  // In the cart now: the buttons change it.
  await plus.click();
  await expect(card.getByText(`${P("store.toCart")} ${usd(3600)}`, { exact: true })).toBeVisible();
  // With another sauce it is another line.
  await card.getByRole("radio", { name: "QA TOMATO" }).click();
  await expect(card.getByText(`${P("store.options.inCart")} 3`, { exact: true })).toBeVisible();
  await expect(card.getByText(usd(1000), { exact: true })).toBeVisible();
  await card.getByRole("button", { name: P("store.options.add") }).click();
  await expect(card.getByText(`${P("store.toCart")} ${usd(4600)}`, { exact: true })).toBeVisible();
  // The last − takes the line out.
  await minus.click();
  await expect(card.getByRole("button", { name: P("store.options.add") })).toBeVisible();
  await expect(minus).toBeDisabled();

  // Another venue's dish asks about the cart over the card, and all of the chosen quantity goes in.
  await app.goto(`/store/${v.slug}`);
  await tap(app, "QA PLOV");
  await plus.first().click();
  await card.getByRole("button", { name: P("store.options.add") }).click();
  await tap(app, P("store.swapConfirm"));
  await tap(app, `${P("store.toCart")} ${usd(2400)}`);
  await sees(app, P("cart.next"));
  await sees(app, usd(2400));
});

test("A long menu: the category tabs stay under the phone's clock, and lead to a category and back", async ({ phone }) => {
  const app = await phone(await person("QA MENU"), "/store/karimbek");
  const edge = await app.context().newCDPSession(app);
  await edge.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59 } });
  const tabs = app.getByTestId("menu-tabs");
  await tap(app, "Shashlik & grill");
  const drinks = tabs.getByText("Drinks", { exact: true });
  await drinks.click();
  await expect(app.getByText("Green tea, teapot", { exact: true })).toBeInViewport();
  expect((await drinks.boundingBox())!.y).toBeGreaterThan(59);
  await tabs.getByRole("button", { name: P("common.back") }).click();
  await expect(app).toHaveURL(/\/$/);
});

test("One venue per cart: adding from another asks first; favourites and an unreached minimum", async ({ phone }) => {
  const customer = await person("QA CART");
  const other = await venue("platform", { minOrder: 5000 });
  const app = await phone(customer, `/store/${v.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await app.getByLabel(P("favorites.add")).filter({ visible: true }).first().click();
  await expect(app.getByLabel(P("favorites.remove")).filter({ visible: true }).first()).toBeVisible();

  await app.goto(`/store/${other.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await sees(app, P("store.swapTitle"));
  await tap(app, P("store.swapKeep"));
  await sees(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, P("store.swapConfirm"));
  await tap(app, new RegExp(`·\\s*${other.name}`));
  // $5.50 of $50.00.
  await sees(app, usd(5000));
  await expect(app.getByRole("button", { name: P("cart.next") })).toBeDisabled();

  await app.goto("/favorites");
  await sees(app, v.name);
});

test("A question to support: the customer writes, the admin takes the conversation and answers", async ({ phone, web }) => {
  const customer = await person("QA ASKS");
  const app = await phone(customer, "/support");
  await tap(app, P("support.write"));
  await app.getByPlaceholder(P("chat.placeholder")).fill("QA QUESTION");
  await app.getByRole("button", { name: P("chat.send") }).click();
  await sees(app, "QA QUESTION");

  const office = await web(await admin(), "/admin/support");
  await office.getByRole("button").filter({ hasText: customer.name }).click();
  const thread = office.getByRole("region", { name: customer.name });
  await expect(thread).toContainText("QA QUESTION");
  await button(thread, "support.take").click();
  await thread.getByRole("textbox").fill("QA ANSWER");
  await button(thread, "support.send").click();
  await sees(app, "QA ANSWER");
});

test("Signing out leaves a guest: no orders, and the cart asks to sign in before the checkout", async ({ phone }) => {
  const customer = await person("QA LEAVES");
  await order(customer, v);
  const app = await phone(customer, "/profile");
  await sees(app, customer.name);
  await tap(app, P("profile.logout"));
  await sees(app, P("profile.logoutTitle"));
  await tap(app, P("profile.logout"));
  await sees(app, P("profile.guest"));
  await app.goto("/orders");
  await sees(app, P("profile.signIn"));
  await expect(seen(app, v.name)).toHaveCount(0);
  await app.goto(`/store/${v.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, P("cart.next"));
  await expect(app.getByTestId("phone")).toBeVisible();
});

test("An Afghan customer types their number as 070… in Persian digits and deletes the account on the web", async ({ web }) => {
  const persian = (n: string) => n.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
  const local = `70${digits(7)}`;

  const page = await web(null, "/delete-account");
  await page.getByLabel(W("login.phone")).fill(persian(`+93 0${local}`));
  await button(page, "login.getCode").click();
  await page.getByLabel(W("login.code")).pressSequentially(persian("1234"));
  await button(page, "login.signIn").click();
  // The account is +93 70…, without the 0.
  await expect(page.getByText(`+93${local}`)).toBeVisible();
  await button(page, "legal.deleteButton").click();
  await expect(page.getByText(W("legal.deleted"))).toBeVisible();
});

test("The support page for the store listings opens without signing in", async ({ web }) => {
  const page = await web(null, "/support");
  await expect(page.getByRole("heading", { name: W("legal.supportTitle") })).toBeVisible();
  await expect(page.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:.+@.+/);
});
