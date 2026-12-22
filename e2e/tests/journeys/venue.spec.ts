import { call } from "../../support/api";
import { admin, button, courier, dialog, expect, newNumber, order, P, person, seen, sees, staff, tap, test, usd, venue, W } from "../../support/journey";

test("Own delivery: the manager sends the venue's courier, who delivers and hands the cash in to the venue", async ({ phone, web }) => {
  test.setTimeout(120_000);
  const v = await venue("own");
  const rider = await courier(v);
  const manager = await staff(v, "manager");
  const customer = await person("QA OWNDELIVERY");
  const o = await order(customer, v);

  const board = await web(manager.token, "/partner", v);
  const card = board.getByRole("article").filter({ hasText: customer.name });
  await button(card, "partner.orders.accept").click();
  await button(card, "partner.orders.assign").click();
  await dialog(board).getByRole("listitem").filter({ hasText: rider.name }).getByRole("button").click();
  await expect(card).toContainText(rider.name);

  const road = await phone(rider, "/courier");
  await tap(road, P("courier.work.open"));
  await expect(road.getByRole("button", { name: P("courier.order.pickedUp") })).toBeDisabled();
  await button(card, "partner.orders.readyOwn").click();
  await tap(road, P("courier.order.pickedUp"));
  await tap(road, P("courier.order.delivered"));
  await tap(road, P("courier.order.confirm"));
  await sees(road, P("courier.order.doneTitle"));

  const app = await phone(customer, `/order/${o.id}`);
  await sees(app, P("order.rateTitle"));

  // The cash goes to the venue, not to Shaeen Adolt.
  await board.goto("/partner/couriers");
  await expect(board.getByRole("main")).toContainText(usd(o.total));
  await button(board, "partner.couriers.accept").click();
  await button(dialog(board), "partner.couriers.accept").click();
  await expect(board.getByRole("main")).toContainText(W("partner.couriers.noCash"));
  await tap(road, P("courier.order.toWork"));
  await tap(road, P("courier.tabs.cash"));
  await sees(road, P("courier.cash.empty"));
});

test("The owner adds a dish on the web, the cashier stops it on the phone: customers see both", async ({ phone, web }) => {
  const v = await venue("platform");
  const cashier = await staff(v, "cashier");
  const office = await web(v.owner.token, "/partner/menu", v);
  await office.getByRole("button", { name: `+ ${W("partner.menu.addItem")}` }).click();
  const form = dialog(office);
  // The name is required in Russian, the language others fall back to.
  await form.getByRole("button", { name: "Русский" }).click();
  await form.getByLabel(new RegExp(`^${W("partner.menu.name")}`)).fill("QA LAGMAN");
  await form.getByLabel(new RegExp(`^${W("partner.menu.price")}`)).fill("9.75");
  await button(form, "app.save").click();
  await expect(form).toHaveCount(0);
  await expect(office.getByRole("main")).toContainText("QA LAGMAN");

  const customer = await phone(null, `/store/${v.slug}`);
  await sees(customer, "QA LAGMAN");
  await sees(customer, usd(975));

  const kitchen = await phone(cashier, "/partner/menu");
  await kitchen.getByRole("switch", { name: "QA LAGMAN" }).click();
  await sees(kitchen, P("partner.menu.outOfStock"));
  await customer.reload();
  await sees(customer, P("common.outOfStock"));
});

test("The owner invites a cashier, who accepts, takes orders but cannot change the menu, the hours or the staff", async ({ phone, web }) => {
  const v = await venue("platform");
  const hired = await person("QA HIRED");
  const office = await web(v.owner.token, "/partner/staff", v);
  await office.getByLabel(W("partner.staff.phone")).fill(hired.phone);
  await office.getByLabel(W("partner.staff.name"), { exact: true }).fill(hired.name);
  await office.getByRole("combobox", { name: W("partner.staff.role"), exact: true }).selectOption("cashier");
  await button(office, "partner.staff.add").click();
  // They have an account: it stays as it is until they say yes.
  await expect(office.getByRole("listitem").filter({ hasText: hired.phone })).toContainText(W("partner.staff.waiting"));
  const app = await phone(hired, "/profile");
  await sees(app, P("invites.title").replace("{{store}}", v.name));
  await tap(app, P("invites.accept"));
  await expect(app).toHaveURL(/\/partner/);
  await office.reload();
  await expect(office.getByRole("listitem").filter({ hasText: hired.name })).toBeVisible();
  await expect(office.getByText(W("partner.staff.waiting"))).toHaveCount(0);

  const theirs = await web(hired.token, "/partner", v);
  await expect(theirs.getByRole("link", { name: W("partner.nav.orders") })).toBeVisible();
  await expect(theirs.getByRole("link", { name: W("partner.nav.reports") })).toHaveCount(0);
  await theirs.goto("/partner/menu");
  await expect(theirs.getByRole("main")).toContainText("QA PLOV");
  await expect(theirs.getByRole("button", { name: W("partner.menu.addCategory") })).toHaveCount(0);
  await theirs.goto("/partner/hours");
  await expect(theirs.getByText(W("partner.readOnly"))).toBeVisible();
  await theirs.goto("/partner/staff");
  await expect(theirs.getByText(W("partner.staff.onlyOwner"))).toBeVisible();
  await expect(theirs.getByRole("button", { name: W("partner.staff.add") })).toHaveCount(0);
});

test("Someone invited to a venue accepts when signing in to the web panel; anyone else has no access there", async ({ web }) => {
  const v = await venue("platform");
  // Somebody's account that has not asked for a code in the last minute.
  const invited = { phone: `+998${newNumber()}` };
  const a = await admin();
  const { userId } = await call<{ userId: string }>(`/admin/stores/${v.id}/staff`, a, { phone: invited.phone, name: "QA INVITED" });
  await call(`/admin/stores/${v.id}/staff/${userId}`, a, undefined, "DELETE");
  const signIn = async (phone: string) => {
    const page = await web(null, "/login");
    await page.locator("input[type=tel]").fill(phone);
    await button(page, "login.getCode").click();
    await page.getByLabel(W("login.code")).fill("1234");
    await button(page, "login.signIn").click();
    return page;
  };
  await expect((await signIn(`+998${newNumber()}`)).getByText(W("login.notAdmin"))).toBeVisible();
  await call(`/partner/stores/${v.id}/staff`, v.owner.token, { phone: invited.phone, role: "manager" });
  const page = await signIn(invited.phone);
  await expect(page.getByText(W("invites.title").replace("{{store}}", v.name))).toBeVisible();
  await button(page, "invites.accept").click();
  await expect(page).toHaveURL(/\/partner/);
  await expect(page.getByRole("link", { name: W("partner.nav.orders") })).toBeVisible();
});

test("Closing the venue stops orders at once; customers see it is closed", async ({ phone, web }) => {
  const v = await venue("platform");
  const customer = await person("QA LATE");
  const board = await web(v.owner.token, "/partner", v);
  await board.getByRole("switch", { name: W("partner.store.open") }).click();
  await expect(board.getByText(W("partner.store.closedHint"))).toBeVisible();
  const app = await phone(customer, `/store/${v.slug}`);
  await sees(app, P("home.closed"));
  await expect(order(customer, v)).rejects.toThrow("store_closed");
});

test("A customer who never collects: the venue closes the pickup order and it counts against their cash", async ({ phone, web }) => {
  const v = await venue("platform");
  const customer = await person("QA NOSHOW");
  const o = await order(customer, v, { fulfillment: "pickup", address: undefined });
  for (const step of ["accept", "ready"]) await call(`/partner/orders/${o.id}/${step}`, v.owner.token, {});
  const board = await web(v.owner.token, "/partner", v);
  const card = board.getByRole("article").filter({ hasText: customer.name });
  board.once("dialog", (d) => void d.accept());
  await button(card, "partner.orders.noShow").click();
  await expect(card).toHaveCount(0);
  const app = await phone(customer, `/order/${o.id}`);
  await sees(app, P("order.failedPickup"));
  const quote = await call<{ cash: { reason: string } }>("/orders/quote", customer.token, { storeId: v.id, items: [{ menuItemId: v.dishes[0]!.id, quantity: 1 }], fulfillment: "pickup" });
  expect(quote.cash.reason).toBe("no_show");
  await expect(seen(app, P("order.rate"), true)).toHaveCount(0);
});
