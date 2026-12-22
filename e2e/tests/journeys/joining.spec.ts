import { call, PHOTO } from "../../support/api";
import { admin, button, dialog, expect, newNumber, P, person, sees, tap, test, unique, W } from "../../support/journey";

const photo = { name: "photo.png", mimeType: "image/png", buffer: PHOTO };

test("Becoming a courier: apply, send documents, one is sent back, approved, online", async ({ phone, web }) => {
  test.setTimeout(150_000);
  const applicant = await person("QA APPLICANT");
  const app = await phone(applicant, "/profile", { at: { lat: 40.5, lng: 68 } });
  await tap(app, P("apply.entry"));
  await tap(app, P("courier.vehicles.bike"));
  await tap(app, P("apply.submit"));
  await tap(app, P("courier.docs.upload"));
  const send = async () => {
    const chooser = app.waitForEvent("filechooser");
    await app.getByText(P("courier.docs.choose"), { exact: true }).filter({ visible: true }).first().click();
    await (await chooser).setFiles(photo);
  };
  // A courier on a bicycle needs an ID and a selfie.
  await send();
  await expect(app.getByText(P("courier.docs.statuses.pending"), { exact: true }).filter({ visible: true })).toHaveCount(1);
  await app.getByText(P("courier.docs.choose"), { exact: true }).filter({ visible: true }).last().click({ trial: true });
  const chooser = app.waitForEvent("filechooser");
  await app.getByText(P("courier.docs.choose"), { exact: true }).filter({ visible: true }).last().click();
  await (await chooser).setFiles(photo);
  await expect(app.getByText(P("courier.docs.statuses.pending"), { exact: true }).filter({ visible: true })).toHaveCount(2);

  const office = await web(await admin(), `/admin/couriers/${applicant.id}`);
  const approve = office.getByRole("button", { name: W("couriers.approve"), exact: true }).first(); // the courier, above the documents
  const doc = (kind: string) => office.getByRole("listitem").filter({ hasText: W(`couriers.docs.kinds.${kind}`) });
  await expect(approve).toBeDisabled();
  await button(doc("selfie"), "couriers.docs.approve").click();
  await button(doc("id_card"), "couriers.docs.reject").click();
  await dialog(office).getByRole("textbox").fill("QA BLURRED");
  await button(dialog(office), "couriers.docs.reject").click();
  await expect(doc("id_card")).toContainText("QA BLURRED");
  await expect(approve).toBeDisabled();

  await app.reload();
  await sees(app, "QA BLURRED");
  await send();
  await expect(app.getByText("QA BLURRED")).toHaveCount(0);
  await office.reload();
  await doc("id_card").locator("input[type=date]").fill(new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10)).catch(() => undefined);
  await button(doc("id_card"), "couriers.docs.approve").click();
  await approve.click();
  await expect(office.getByRole("main")).toContainText(W("couriers.statuses.active"));

  await app.goto("/courier");
  await sees(app, P("courier.work.goOnline"));
  await call(`/admin/couriers/${applicant.id}`, await admin(), { status: "blocked" }, "PATCH");
});

test("Joining as a venue: application on the web, checked and approved, open to customers", async ({ phone, web }) => {
  test.setTimeout(240_000);
  const name = unique("QA CAFE");
  const site = await web(null, "/join");
  await site.getByLabel(W("join.name"), { exact: true }).fill(name);
  await site.getByLabel(W("join.owner"), { exact: true }).fill("QA FOUNDER");
  await site.getByRole("combobox").filter({ has: site.locator("option[value=samarkand]") }).selectOption("samarkand");
  await button(site, "join.next").click();
  await site.locator("input[type=tel]").fill(`+998${newNumber()}`);
  await button(site, "login.getCode").click();
  await site.getByLabel(W("login.code")).fill("1234");
  await button(site, "join.start").click();
  await expect(site).toHaveURL(/\/partner\/application/);

  // The venue itself: cuisine and address, the point on the map, a phone and a cover picture.
  const section = (id: string) => site.locator("section, .card").filter({ has: site.locator(`#${id}`) }).last();
  const info = section("info");
  await info.getByRole("button", { name: "Русский" }).click();
  await info.getByLabel(new RegExp(`^${W("partner.application.cuisine")}`)).fill("QA");
  await info.getByLabel(new RegExp(`^${W("partner.application.address")}`)).fill("QA STREET 1");
  await info.locator(".leaflet-container").click({ position: { x: 150, y: 90 } });
  await expect(info).toContainText(W("partner.application.pointSet"));
  await info.locator("input[type=tel]").fill("+998901234567");
  await info.locator("input[type=file]").setInputFiles(photo);
  await expect(info.locator(".thumb")).toBeVisible();
  await button(info, "app.save").click();
  await expect(info.locator(".form-error")).toHaveCount(0);

  const legal = section("legal");
  await legal.getByRole("combobox").selectOption("llc");
  await legal.getByLabel(new RegExp(`^${W("venue.legal.name")}`)).fill("QA LLC");
  await legal.getByLabel(new RegExp(`^${W("venue.legal.taxId")}`)).fill("301234567");
  await legal.getByLabel(W("venue.legal.bank"), { exact: true }).fill("QA BANK");
  await legal.getByLabel(new RegExp(`^${W("venue.legal.bankCode").split("(")[0]!.trim()}`)).fill("01088");
  await legal.getByLabel(new RegExp(`^${W("venue.legal.account")}`)).fill("20208000905123456001");
  await button(legal, "app.save").click();

  // Every document and photo it asks for.
  for (const id of ["docs", "photos"]) {
    const files = section(id);
    for (const row of await files.getByRole("listitem").all()) {
      if ((await row.textContent())!.includes(W("venue.optional"))) continue;
      const until = row.locator("input[type=date]");
      if (await until.count()) await until.fill(new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10));
      await row.locator("input[type=file]").setInputFiles(photo);
      await expect(row).toContainText(W("venue.docStatus.pending"));
    }
  }
  await expect(button(site, "partner.application.send")).toBeDisabled();

  // Three dishes of the menu.
  await site.getByRole("link", { name: W("partner.application.openMenu") }).click();
  await button(site, "partner.menu.addCategory").click();
  await dialog(site).getByRole("button", { name: "Русский" }).click();
  await dialog(site).getByRole("textbox").first().fill("QA FOOD");
  await button(dialog(site), "app.save").click();
  for (const dish of ["QA ONE", "QA TWO", "QA THREE"]) {
    await site.getByRole("button", { name: `+ ${W("partner.menu.addItem")}` }).click();
    await dialog(site).getByRole("button", { name: "Русский" }).click();
    await dialog(site).getByLabel(new RegExp(`^${W("partner.menu.name")}`)).fill(dish);
    await dialog(site).getByLabel(new RegExp(`^${W("partner.menu.price")}`)).fill("5");
    await button(dialog(site), "app.save").click();
    await expect(dialog(site)).toHaveCount(0);
    await expect(site.getByRole("main")).toContainText(dish);
  }
  await site.goto("/partner/application");
  await button(site, "partner.application.send").click();
  await expect(site.getByRole("main")).toContainText(W("venue.status.pending"));

  // Not in the app yet.
  const customer = await phone(null);
  await sees(customer, P("home.allRestaurants"));
  await expect(customer.getByText(name)).toHaveCount(0);

  // The admin checks every item, then approves.
  const office = await web(await admin(), "/admin/applications");
  await office.getByRole("link", { name }).click();
  await expect(button(office, "applications.approve")).toBeDisabled();
  await expect(office.getByRole("main")).toContainText(W("applications.uncheckedN"));
  const ok = office.getByRole("button", { name: new RegExp(`^(${W("venue.ok")}|${W("venue.approve")})$`) }).and(office.locator(":enabled"));
  const summary = office.getByRole("main");
  for (let left = await ok.count(); left > 0; left--) {
    await expect(summary).toContainText(`${W("applications.uncheckedN")} ${left}`);
    await ok.first().click();
  }
  await expect(summary).toContainText(W("applications.allOk"));
  await button(office, "applications.approve").click();
  await expect(office.getByRole("main")).toContainText(W("venue.status.approved"));

  // The owner opens the venue, and customers find it.
  await site.goto("/partner");
  await site.getByRole("switch", { name: W("partner.store.open") }).click();
  await expect(site.getByText(W("partner.store.closedHint"))).toHaveCount(0);
  await customer.reload();
  await sees(customer, name);
});
