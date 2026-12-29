import { expect, type BrowserContext, type Page } from "@playwright/test";
import type { Locale } from "@zarify/shared";
import type { Fixtures } from "../support/fixtures";
import { phoneFor, type Screen, screenTests } from "../support/screens";
import { dictText } from "../support/texts";

/** Stand in for Prelude's delivery reports: the code request and the app's checks get these answers. */
async function codeNotDelivered(page: Page) {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.route("**/v1/auth/otp/request", (r) => r.fulfill({ json: { resendAfterSec: 60, channel: "telegram", requestId: "e2e-undelivered" }, headers: cors }));
  await page.route("**/v1/auth/otp/e2e-undelivered", (r) => r.fulfill({ json: { delivery: "undeliverable", channel: "sms" }, headers: cors }));
}

type Role = "guest" | "admin" | "partner" | "venue";

/** Every page of the web admin and venue panel (apps/web/src/app), with its forms. */
const SCREENS: Screen<Role>[] = [
  { name: "Sign in: phone", role: "guest", path: () => "/login", shows: "login.title" },
  {
    name: "Sign in: code",
    role: "guest",
    path: () => "/login",
    shows: "login.code",
    act: async (page, t, locale) => {
      await page.locator('input[type="tel"]').fill(`+998${phoneFor("90123458", locale)}`);
      await page.getByRole("button", { name: t("login.getCode") }).click();
    },
  },
  {
    // Prelude reported that the code could not be delivered (its answers are stood in for here).
    name: "Sign in: code not delivered",
    role: "guest",
    path: () => "/login",
    shows: "login.undelivered",
    act: async (page, t, locale) => {
      await codeNotDelivered(page);
      await page.locator('input[type="tel"]').fill(`+998${phoneFor("90123459", locale)}`);
      await page.getByRole("button", { name: t("login.getCode") }).click();
    },
  },
  { name: "Support", role: "guest", path: () => "/support", shows: "legal.supportTitle" },
  { name: "Join: the venue", role: "guest", path: () => "/join", shows: "join.form" },
  {
    name: "Join: phone",
    role: "guest",
    path: () => "/join",
    shows: "join.phoneTitle",
    act: async (page, t) => {
      await page.getByLabel(t("join.name"), { exact: true }).fill("Bahor");
      await page.getByLabel(t("join.owner"), { exact: true }).fill("Dilshod");
      await page.getByRole("button", { name: t("join.next") }).click();
    },
  },
  { name: "Admin: summary", role: "admin", path: () => "/admin", shows: "nav.dashboard" },
  { name: "Admin: live map", role: "admin", path: () => "/admin/map", shows: "map.title" },
  { name: "Admin: orders", role: "admin", path: () => "/admin/orders", shows: "orders.title" },
  { name: "Admin: order", role: "admin", path: (f) => `/admin/orders/${f.activeOrderId}`, shows: "orders.calls" },
  { name: "Admin: couriers", role: "admin", path: () => "/admin/couriers", shows: "couriers.title" },
  { name: "Admin: courier applicant", role: "admin", path: (f) => `/admin/couriers/${f.applicantId}`, shows: "couriers.docs.validUntil" },
  { name: "Admin: courier pay", role: "admin", path: (f) => `/admin/couriers/${f.courierId}`, shows: "couriers.pay.hint" },
  { name: "Admin: payouts", role: "admin", path: () => "/admin/payouts", shows: "payouts.hint" },
  { name: "Admin: venue applications", role: "admin", path: () => "/admin/applications", shows: "applications.hint" },
  { name: "Admin: venue application", role: "admin", path: (f) => `/admin/applications/${f.venueAppId}`, shows: "venue.legal.taxId" },
  { name: "Admin: venues", role: "admin", path: () => "/admin/stores", shows: "stores.title" },
  { name: "Admin: new venue", role: "admin", path: () => "/admin/stores", shows: "stores.create", act: async (page, t) => page.getByRole("button", { name: t("stores.add") }).click() },
  {
    // Clicking the map moves the pin there, and the point fills in the coordinates.
    name: "Admin: venue point",
    role: "admin",
    path: () => "/admin/stores",
    shows: "stores.pointHint",
    act: async (page, t) => {
      await page.getByRole("button", { name: t("stores.add") }).click();
      const lat = page.getByLabel(t("cities.lat"), { exact: true });
      await expect(lat).toHaveValue("");
      await page.locator(".map-picker .osm-map").click({ position: { x: 120, y: 90 } });
      await expect(lat).not.toHaveValue("");
      await expect(page.locator(".point-picker p")).toBeVisible();
    },
  },
  { name: "Admin: venue", role: "admin", path: (f) => `/admin/stores/${f.platanId}`, shows: "stores.profile" },
  { name: "Admin: partners", role: "admin", path: () => "/admin/partners", shows: "partners.title" },
  { name: "Admin: promo codes", role: "admin", path: () => "/admin/promos", shows: "promos.title" },
  { name: "Admin: new promo code", role: "admin", path: () => "/admin/promos", shows: "promos.name", act: async (page, t) => page.getByRole("button", { name: t("promos.add") }).click() },
  { name: "Admin: support", role: "admin", path: () => "/admin/support", shows: "support.title" },
  { name: "Admin: support conversation", role: "admin", path: () => "/admin/support", shows: "support.send", act: async (page) => page.getByText("Laylo").first().click() },
  { name: "Admin: users", role: "admin", path: () => "/admin/users", shows: "users.forgive" },
  { name: "Admin: audit log", role: "admin", path: () => "/admin/audit", shows: "audit.title" },
  { name: "Admin: cities", role: "admin", path: () => "/admin/cities", shows: "cities.title" },
  {
    name: "Admin: city settings",
    role: "admin",
    path: () => "/admin/cities",
    shows: "cities.cashHint",
    act: async (page, t) => {
      await page.locator("tr", { hasText: "samarkand" }).getByRole("button", { name: t("app.edit"), exact: true }).click();
    },
  },
  { name: "Admin: delivery zones", role: "admin", path: () => "/admin/cities/samarkand/zones", shows: "zones.add" },
  { name: "Admin: courier bonuses", role: "admin", path: () => "/admin/cities/samarkand/bonuses", shows: "bonuses.addPeak" },
  { name: "Venue: application", role: "venue", path: () => "/partner/application", shows: "partner.application.docsHint" },
  { name: "Venue: orders", role: "partner", path: () => "/partner", shows: "partner.orders.noShow" },
  {
    // The venue does not see the customer's number: Shaeen Adolt rings the staff member and connects them.
    name: "Venue: calling a customer",
    role: "partner",
    path: () => "/partner",
    shows: "partner.orders.calling",
    act: async (page, t) => page.getByRole("button", { name: t("partner.orders.callCustomer") }).first().click(),
  },
  { name: "Venue: documents", role: "partner", path: () => "/partner/application", shows: "partner.application.renewHint" },
  { name: "Admin: venue documents", role: "admin", path: (f) => `/admin/applications/${f.platanId}`, shows: "venue.approve" },
  { name: "Venue: menu", role: "partner", path: () => "/partner/menu", shows: "partner.menu.addCategory" },
  {
    name: "Venue: dish add-ons",
    role: "partner",
    path: () => "/partner/menu",
    shows: "partner.menu.options.addGroup",
    act: async (page, t) => {
      // A demo dish that has add-ons: its row lists them.
      const row = page.locator(".menu-item", { hasText: t("partner.menu.options.title") }).first();
      await row.getByRole("button", { name: t("partner.menu.options.edit") }).click();
    },
  },
  { name: "Venue: opening hours", role: "partner", path: () => "/partner/hours", shows: "partner.hours.title" },
  { name: "Venue: staff", role: "partner", path: () => "/partner/staff", shows: "partner.staff.waiting" },
  { name: "Venue: couriers", role: "partner", path: () => "/partner/couriers", shows: "partner.couriers.hint" },
  { name: "Venue: reports", role: "partner", path: () => "/partner/reports", shows: "partner.reports.today" },
];

async function signIn(context: BrowserContext, role: Role, locale: Locale, f: Fixtures) {
  const token = role === "guest" ? null : f.tokens[role];
  await context.addInitScript(
    ({ token, locale }) => {
      localStorage.setItem("zarify-web-locale", locale);
      if (token) localStorage.setItem("zarify-web-token", token);
    },
    { token, locale },
  );
}

screenTests("web", SCREENS, signIn, (l) => ["errors.generic", "errors.network"].map((k) => dictText("web", l, k)));
