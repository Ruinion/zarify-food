import type { BrowserContext, Page } from "@playwright/test";
import type { Locale } from "@zarify/shared";
import { fixtures, type Fixtures } from "../support/fixtures";
import { phoneFor, type Screen, screenTests } from "../support/screens";
import { dictText } from "../support/texts";

/** Stand in for Prelude's delivery reports: the code request and the app's checks get these answers. */
async function codeNotDelivered(page: Page) {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.route("**/v1/auth/otp/request", (r) => r.fulfill({ json: { resendAfterSec: 60, channel: "telegram", requestId: "e2e-undelivered" }, headers: cors }));
  await page.route("**/v1/auth/otp/e2e-undelivered", (r) => r.fulfill({ json: { delivery: "undeliverable", channel: "sms" }, headers: cors }));
}

type Role = "guest" | "customer" | "courier" | "partner" | "venue";

/** Every screen of the phone app (apps/mobile/src/app), for the role that sees it. */
const SCREENS: Screen<Role>[] = [
  { name: "Sign in: phone", role: "guest", path: () => "/login", shows: "login.title" },
  {
    name: "Sign in: code",
    role: "guest",
    path: () => "/login",
    shows: "login.codeTitle",
    act: async (page, t, locale) => {
      await page.getByTestId("phone").fill(phoneFor("90123456", locale));
      await page.getByText(t("login.getCode"), { exact: true }).click();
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
      await page.getByTestId("phone").fill(phoneFor("90123455", locale));
      await page.getByText(t("login.getCode"), { exact: true }).click();
    },
  },
  {
    name: "Sign in: wrong code",
    role: "guest",
    path: () => "/login",
    shows: "errors.otp_invalid",
    act: async (page, t, locale) => {
      await page.getByTestId("phone").fill(phoneFor("90123457", locale));
      await page.getByText(t("login.getCode"), { exact: true }).click();
      await page.getByTestId("code").fill("0000");
    },
  },
  { name: "Home", role: "customer", path: () => "/", shows: "home.deliverTo" },
  { name: "Search", role: "customer", path: () => "/search", shows: "search.popular" },
  { name: "Cart", role: "customer", path: () => "/cart", shows: "cart.next" },
  { name: "Orders", role: "customer", path: () => "/orders", shows: "order.history" },
  { name: "Profile", role: "customer", path: () => "/profile", shows: "profile.logout" },
  { name: "Invitation to a venue's staff", role: "customer", path: () => "/profile", shows: "invites.accept" },
  {
    name: "Promo code",
    role: "customer",
    path: () => "/checkout",
    shows: "checkout.apply",
    act: async (page, t) => {
      await page.getByText(t("checkout.promo"), { exact: true }).click();
    },
  },
  { name: "Venue menu", role: "customer", path: (f) => `/store/${f.platanId}`, shows: "store.minOrder" },
  {
    name: "Dish with add-ons",
    role: "customer",
    path: (f) => `/store/${f.platanId}`,
    shows: "store.options.add",
    act: async (page, _t, locale) => {
      await page.getByText(fixtures().optionDish[locale]!, { exact: true }).first().click();
    },
  },
  // The customer missed a delivery: cash is limited, and the checkout says so.
  { name: "Checkout", role: "customer", path: () => "/checkout", shows: "checkout.cashLimitNoShow" },
  { name: "Delivery address", role: "customer", path: () => "/address", shows: "address.title" },
  {
    name: "Address search",
    role: "customer",
    path: () => "/address",
    shows: "address.noResults",
    act: async (page) => {
      await page.getByTestId("address-search").fill("Registan");
    },
  },
  {
    name: "Address: what is missing",
    role: "guest",
    path: () => "/address",
    shows: "address.needStreet",
    act: async (page, t) => {
      await page.getByRole("button", { name: t("address.deliverHere") }).click();
    },
  },
  {
    name: "Choosing a city",
    role: "guest",
    path: () => "/address",
    shows: "address.chooseCity",
    act: async (page, t) => {
      await page.getByText(t("address.city"), { exact: true }).click();
    },
  },
  { name: "Favourites", role: "customer", path: () => "/favorites", shows: "favorites.title" },
  {
    name: "Favourite dishes",
    role: "customer",
    path: () => "/favorites",
    shows: "favorites.dishesHint",
    act: async (page, t) => {
      await page.getByText(t("favorites.tabs.dishes"), { exact: true }).click();
    },
  },
  { name: "Order on its way", role: "customer", path: (f) => `/order/${f.activeOrderId}`, shows: "order.courier" },
  {
    name: "Calling the courier",
    role: "customer",
    path: (f) => `/order/${f.activeOrderId}`,
    shows: "order.calling",
    act: async (page, t) => {
      await page.getByText(t("order.callCourier"), { exact: true }).click();
    },
  },
  { name: "Delivered order", role: "customer", path: (f) => `/order/${f.deliveredOrderId}`, shows: "order.repeat" },
  { name: "Declined order", role: "customer", path: (f) => `/order/${f.declinedOrderId}`, shows: "order.why.noItems" },
  { name: "Chat with the courier", role: "customer", path: (f) => `/chat/${f.activeOrderId}`, shows: "chat.withCourier" },
  { name: "Support", role: "customer", path: () => "/support", shows: "support.title" },
  { name: "Support chat", role: "customer", path: () => "/support/chat", shows: "chat.support" },
  { name: "Become a courier", role: "customer", path: () => "/courier-apply", shows: "apply.title" },
  { name: "Courier: work", role: "courier", path: () => "/courier", shows: "courier.work.activeOrder" },
  { name: "Courier: cash", role: "courier", path: () => "/courier/cash", shows: "courier.cash.onHand" },
  { name: "Courier: earnings", role: "courier", path: () => "/courier/earnings", shows: "courier.earnings.deliveries" },
  { name: "Courier: payout details", role: "courier", path: () => "/courier/payout-account", shows: "courier.earnings.accountForm.lead" },
  { name: "Courier: profile", role: "courier", path: () => "/courier/profile", shows: "courier.profile.logout" },
  { name: "Courier: documents", role: "courier", path: () => "/courier/documents", shows: "courier.docs.privacy" },
  { name: "Courier: order", role: "courier", path: (f) => `/courier/order/${f.activeOrderId}`, shows: "courier.order.stepCustomer" },
  { name: "Courier: chat with the customer", role: "courier", path: (f) => `/chat/${f.activeOrderId}`, shows: "chat.withCustomer" },
  { name: "Venue staff: orders", role: "partner", path: () => "/partner", shows: "partner.tabs.orders" },
  {
    name: "Venue staff: calling a customer",
    role: "partner",
    path: () => "/partner",
    shows: "courier.order.calling",
    act: async (page, t) => {
      await page.getByText(t("partner.orders.tabs.ready"), { exact: true }).click();
      await page.getByLabel(t("courier.common.call"), { exact: true }).first().click();
    },
  },
  {
    name: "Venue staff: customer didn't come",
    role: "partner",
    path: () => "/partner",
    shows: "partner.orders.noShowText",
    act: async (page, t) => {
      await page.getByText(t("partner.orders.tabs.ready"), { exact: true }).click();
      await page.getByText(t("partner.orders.noShow"), { exact: true }).first().click();
    },
  },
  { name: "Venue staff: venue being checked", role: "venue", path: () => "/partner", shows: "partner.venue.state.pending" },
  { name: "Venue staff: stop-list", role: "partner", path: () => "/partner/menu", shows: "partner.menu.hint" },
  { name: "Venue staff: couriers", role: "partner", path: () => "/partner/couriers", shows: "partner.couriers.hint" },
  { name: "Venue staff: venue", role: "partner", path: () => "/partner/profile", shows: "partner.profile.today" },
];

/** The phone app keeps its session and settings in AsyncStorage, which is localStorage on the web. */
async function signIn(context: BrowserContext, role: Role, locale: Locale, f: Fixtures) {
  const token = role === "guest" ? null : f.tokens[role];
  const address = role === "customer" ? f.address : null;
  const cart = role === "customer" ? f.cart : null;
  await context.addInitScript(
    ({ token, locale, address, cart }) => {
      if (token) localStorage.setItem("token", token);
      localStorage.setItem("settings", JSON.stringify({ state: { locale, theme: "registan", city: "samarkand", address, customerMode: false, partnerStoreId: null }, version: 0 }));
      if (cart) localStorage.setItem("cart", JSON.stringify({ state: cart, version: 0 }));
    },
    { token, locale, address, cart },
  );
}

screenTests("phone", SCREENS, signIn, (l) => ["common.error", "errors.generic", "errors.network"].map((k) => dictText("phone", l, k)));
