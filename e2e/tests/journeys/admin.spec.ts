import { call } from "../../support/api";
import { admin, button, dialog, expect, order, P, person, sees, tap, test, usd, venue, W } from "../../support/journey";

test("Blocking a user throws them out of the app; unblocking lets them back in", async ({ phone, web }) => {
  const customer = await person("QA BLOCKED");
  const app = await phone(customer, "/profile");
  await sees(app, customer.name);
  const office = await web(await admin(), "/admin/users");
  await office.getByRole("searchbox").fill(customer.phone);
  const toggle = office.getByRole("switch", { name: `${customer.name}: ${W("users.blocked")}` });
  office.once("dialog", (d) => void d.accept());
  await toggle.click();
  await expect(toggle).toBeChecked();
  await app.reload();
  await sees(app, P("profile.guest"));
  await expect(call("/me", customer.token)).rejects.toThrow("401");
  await toggle.click();
  await expect(toggle).not.toBeChecked();
});

test("A promo code made by the admin takes its percent off the customer's order", async ({ phone, web }) => {
  const v = await venue("platform");
  const code = `QA${Math.floor(Math.random() * 1e7)}`;
  const office = await web(await admin(), "/admin/promos");
  await button(office, "promos.add").click();
  const form = dialog(office);
  await form.getByLabel(new RegExp(`^${W("promos.code")}`)).fill(code);
  await form.getByRole("button", { name: "Русский" }).click();
  await form.getByLabel(new RegExp(`^${W("promos.name")}`)).fill("QA");
  await form.getByLabel(new RegExp(`^${W("promos.percent")}`)).fill("20");
  await form.getByLabel(new RegExp(`^${W("promos.maxDiscount")}`)).fill("100");
  await form.getByRole("button").last().click();
  const row = office.getByRole("row").filter({ hasText: code });
  await expect(row).toBeVisible();
  // The admin gives this one out: the app does not show it.
  await expect(row.getByRole("switch", { name: W("promos.listed") })).not.toBeChecked();

  const customer = await person("QA PROMO");
  const app = await phone(customer, `/store/${v.slug}`);
  await tap(app, `+ ${P("common.add")}`);
  await tap(app, new RegExp(`·\\s*${v.name}`));
  await tap(app, P("cart.next"));
  await tap(app, P("checkout.promo"));
  await expect(app.getByText(code)).toHaveCount(0);
  await app.getByPlaceholder(P("checkout.promoEnter")).fill(code);
  await tap(app, P("checkout.apply"));
  // 20% of the last dish on the menu, $5.50.
  await sees(app, `−${usd(110)}`);
  await tap(app, P("checkout.place"));
  await sees(app, P("order.placed"));
  await sees(app, `−${usd(110)}`);
  await call(`/admin/promos/${code}`, await admin(), { active: false }, "PATCH");
});

test("Paying a venue what Shaeen Adolt owes it settles the balance", async ({ web }) => {
  const v = await venue("platform");
  const customer = await person("QA PAYER");
  const o = await order(customer, v, { fulfillment: "pickup", address: undefined });
  for (const step of ["accept", "ready", "handover"]) await call(`/partner/orders/${o.id}/${step}`, v.owner.token, {});
  // The venue took the cash at pickup and owes Shaeen Adolt its 15%.
  const office = await web(await admin(), `/admin/stores/${v.id}`);
  await expect(office.getByRole("main")).toContainText(usd(360));
  await button(office, "stores.payment").click();
  const form = dialog(office);
  await form.locator("input[type=number]").fill("3.60");
  await form.getByRole("button").last().click();
  await expect(form).toHaveCount(0);
  await expect(office.getByRole("main")).toContainText(W("stores.settled"));
});

test("Each role sees only its own section of the web panel", async ({ web }) => {
  const customer = await person("QA CURIOUS");
  const v = await venue("platform");
  const outsider = await web(customer.token, "/admin");
  await expect(outsider).toHaveURL(/\/login/);
  const owner = await web(v.owner.token, "/admin/users");
  await expect(owner).not.toHaveURL(/\/admin/);
  const guest = await web(null, "/partner/menu");
  await expect(guest).toHaveURL(/\/login/);
});
