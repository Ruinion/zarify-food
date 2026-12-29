import { admin, button, CITY, courier, dialog, expect, HOME, newNumber, order, P, person, type Person, sees, seen, staff, tap, test, unique, usd, venue, type Venue, W } from "../../support/journey";
import { call } from "../../support/api";

/**
 * Orders Shaeen Adolt delivers. One courier for the whole file: orders are offered to the best free courier in the
 * city, so a second one online would get this file's offers.
 */
test.describe.configure({ mode: "serial" });

let v: Venue;
let cashier: Person;
let rider: Person;

test.beforeAll(async () => {
  // Orders an interrupted run left waiting for a courier would be offered first.
  const { rows } = await call<{ rows: { id: string; status: string; fulfillment: string; courier: unknown }[] }>("/admin/orders?status=active&pageSize=100", await admin());
  for (const o of rows)
    if (o.fulfillment === "delivery" && !o.courier && (o.status === "cooking" || o.status === "ready")) await call(`/admin/orders/${o.id}/cancel`, await admin(), { reason: "QA" });
  v = await venue("platform");
  cashier = await staff(v, "cashier");
  rider = await courier();
});
test.afterAll(async () => {
  // Nobody of this run stays online for the next one.
  if (rider) await call(`/admin/couriers/${rider.id}`, await admin(), { status: "blocked" }, "PATCH");
});

test("An order from a guest's first visit to the rating: customer, cashier, courier and admin", async ({ phone, web }) => {
  test.setTimeout(180_000);

  // The customer, not signed in and with no address yet, finds the venue on the home screen.
  const customer = await phone(null, "/", { address: null });
  await tap(customer, P("home.chooseAddress"));
  // The pin counts once the map has been moved to the door.
  const map = (await customer.locator(".leaflet-container").boundingBox())!;
  const atRest = customer.waitForResponse((r) => r.url().includes("/geo/reverse"));
  await customer.mouse.move(map.x + 200, map.y + 60);
  await customer.mouse.down();
  await customer.mouse.move(map.x + 180, map.y + 90, { steps: 5 });
  await customer.mouse.up();
  // The map comes to rest and looks for its street; none is known here, so the customer types it.
  await atRest;
  await customer.getByRole("textbox").nth(1).fill("REGISTAN 5");
  await tap(customer, P("address.deliverHere"));
  await sees(customer, "REGISTAN 5");
  await tap(customer, v.name);

  // Two dishes; the plov twice.
  await tap(customer, `+ ${P("common.add")}`);
  await tap(customer, `+ ${P("common.add")}`);
  await customer.getByLabel("+", { exact: true }).filter({ visible: true }).first().click();
  await tap(customer, new RegExp(`·\\s*${v.name}`));
  await sees(customer, "QA PLOV");
  await sees(customer, usd(2 * 1200 + 550));
  await tap(customer, P("cart.next"));

  // Signing up in the middle of the order comes back to the checkout.
  await customer.getByTestId("phone").fill(newNumber());
  await tap(customer, P("login.getCode"));
  await customer.getByTestId("code").fill("1234");
  await sees(customer, P("login.nameTitle"));
  const name = unique("QA KLARA");
  await customer.getByPlaceholder(P("login.name")).fill(name);
  await tap(customer, P("login.continue"));
  await sees(customer, P("checkout.payment"));
  await tap(customer, P("checkout.leaveAtDoor"));
  await customer.getByPlaceholder(P("checkout.commentPh")).fill("NO ONION");
  await tap(customer, P("checkout.place"));
  await sees(customer, P("order.placed"));
  const orderId = customer.url().split("/").pop()!;

  // The cashier sees it on the board and accepts it.
  const board = await web(cashier.token, "/partner", v);
  const card = board.getByRole("article").filter({ hasText: name });
  await expect(card).toContainText("QA PLOV");
  await expect(card).toContainText("NO ONION");
  await button(card, "partner.orders.accept").click();
  await sees(customer, P("order.cooking"));

  // The courier goes online next to the venue and takes the offer.
  const road = await phone(rider, "/courier", { at: { lat: 39.65, lng: 66.965 } });
  await tap(road, P("courier.work.goOnline"));
  await tap(road, P("courier.work.accept"));
  await sees(road, P("courier.order.store"));
  await tap(road, P("courier.order.arrived"));
  await expect(card).toContainText(rider.name);
  await button(card, "partner.orders.ready").click();
  await tap(road, P("courier.order.pickedUp"));

  // On the way: the customer sees who brings it and writes to them.
  await sees(customer, P("order.picked_up"));
  await sees(customer, rider.name);
  await tap(customer, P("chat.writeCourier"));
  await customer.getByPlaceholder(P("chat.placeholder")).fill("GATE 2");
  await customer.getByRole("button", { name: P("chat.send") }).click();
  await sees(road, P("courier.order.leaveAtDoor"));
  await tap(road, P("chat.writeCustomer"));
  await sees(road, "GATE 2");
  await road.goBack();

  // A report about the chat goes to support.
  await customer.getByRole("button", { name: P("chat.report"), exact: true }).click();
  await tap(customer, P("chat.reportSend"));
  await sees(customer, P("chat.reportBody"));
  await customer.goBack();
  await customer.goBack();

  // Handed over: the total in cash.
  const o = await call<{ number: number; total: number; deliveryFee: number; serviceFee: number }>(`/orders/${orderId}`, (await login(customer)).token);
  await sees(road, usd(o.total));
  await tap(road, P("courier.order.delivered"));
  await tap(road, P("courier.order.confirm"));
  await sees(road, P("courier.order.doneTitle"));

  // The customer rates the food and the courier.
  await sees(customer, P("order.rateTitle"));
  await customer.getByRole("radio", { name: `${P("order.rateTitle")} 5/5` }).click();
  await customer.getByRole("radio", { name: `${P("order.rateCourier")} 4/5` }).click();
  await tap(customer, P("order.tags.tasty"));
  await tap(customer, P("order.send"));
  await sees(customer, P("order.yourRating"));

  // The order page of the admin shows the whole way, and the office takes the cash.
  const office = await web(await admin(), `/admin/orders/${orderId}`);
  await expect(office.getByRole("main")).toContainText(name);
  await expect(office.getByRole("main")).toContainText(W("status.delivered"));
  await office.goto("/admin/couriers");
  const row = office.getByRole("row").filter({ hasText: rider.name });
  await expect(row).toContainText(usd(o.total));
  await button(row, "couriers.handIn").click();
  await button(dialog(office), "couriers.handIn").click();
  await expect(row).not.toContainText(usd(o.total));

  // And the money adds up: the courier owes nothing, Shaeen Adolt owes the venue the dishes less its 15%.
  expect((await call<{ cashToHandIn: number }>("/courier/me", rider.token)).cashToHandIn).toBe(0);
  const dishes = 2 * 1200 + 550;
  const stores = await call<{ id: string; balance: Record<string, number> }[]>("/admin/stores", await admin());
  expect(stores.find((s) => s.id === v.id)!.balance.USD).toBe(dishes - Math.round(dishes * 0.15));
  await tap(road, P("courier.order.toWork"));
  await tap(road, P("courier.tabs.earnings"));
  await sees(road, v.name);
});

/** The account signed in on this phone. */
async function login(page: import("@playwright/test").Page) {
  return { token: (await page.evaluate(() => localStorage.getItem("token")))! };
}

test("Nobody opens the door: the courier closes the order, everyone sees it was not delivered", async ({ phone, web }) => {
  const customer = await person("QA ABSENT");
  const o = await order(customer, v);
  await call(`/partner/orders/${o.id}/accept`, cashier.token, {});
  await call(`/courier/online`, rider.token, { online: true });
  await call(`/courier/location`, rider.token, { lat: 39.65, lng: 66.965 });

  const road = await phone(rider, "/courier", { at: { lat: 39.65, lng: 66.965 } });
  await tap(road, P("courier.work.accept"));
  await sees(road, P("courier.order.store"));
  await call(`/partner/orders/${o.id}/ready`, cashier.token, {});
  await tap(road, P("courier.order.pickedUp"));
  await tap(road, P("courier.order.problem"));
  await tap(road, P("courier.order.reasons.noAnswer"));
  await sees(road, P("courier.order.failedText"));

  const their = await phone(customer, `/order/${o.id}`);
  await sees(their, P("order.failed_delivery"));
  const office = await web(await admin(), `/admin/orders/${o.id}`);
  await expect(office.getByRole("main")).toContainText(W("status.failed_delivery"));
  // Nothing was collected, so the courier has nothing to hand in.
  expect((await call<{ cashToHandIn: number }>("/courier/me", rider.token)).cashToHandIn).toBe(0);
});

test("Admin finds an order by its number, gives it to a courier by hand, then cancels it with a reason", async ({ phone, web }) => {
  const customer = await person("QA CALLER");
  const o = await order(customer, v);
  // Not offered to anyone by itself: the courier is offline until the order is cooking.
  await call(`/courier/online`, rider.token, { online: false });
  await call(`/partner/orders/${o.id}/accept`, cashier.token, {});

  const office = await web(await admin(), "/admin/orders");
  await office.getByRole("searchbox").fill(String(o.number));
  await office.waitForURL((u) => u.searchParams.get("q") === String(o.number)); // a click before that is lost: UI-13
  await office.getByRole("row").filter({ hasText: customer.name }).getByRole("link").first().click();
  await button(office, "orders.assign").click();
  await dialog(office).getByRole("listitem").filter({ hasText: rider.name }).getByRole("button").click();
  await expect(dialog(office)).toHaveCount(0);
  await expect(office.getByRole("main")).toContainText(rider.name);

  const road = await phone(rider, "/courier", { at: { lat: 39.65, lng: 66.965 } });
  await sees(road, P("courier.work.activeOrder"));

  await button(office, "orders.cancel").click();
  await dialog(office).getByRole("textbox").fill("QA REASON");
  await button(dialog(office), "orders.cancel").click();
  await expect(office.getByRole("main")).toContainText("QA REASON");
  const their = await phone(customer, `/order/${o.id}`);
  await sees(their, P("order.cancelled"));
  await expect.poll(async () => (await call<{ activeOrder: unknown }>("/courier/me", rider.token)).activeOrder).toBeNull();
});
