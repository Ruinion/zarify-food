# Shaeen Adolt — Product & Engineering Plan

Food and grocery delivery platform: restaurants **and** shops, delivered by **platform couriers** or the **store's own couriers**.
Payments: **cash on delivery is primary**, **card is secondary** (deferred — integration is behind an adapter).
Languages: **Russian, Farsi (RTL), Uzbek, Tajik, Turkish, English**. Currencies: **RUB, USD, UZS, AFN, TJS, TRY**. Maps: **OpenStreetMap**.
Launch market (from prototype): **Samarkand, Uzbekistan** — phone `+998`, halal-only venues, Islamic-geometric visual style.

> Status: draft v0.2 — aligned with the interactive prototype [`docs/prototype/ZarifyFood.html`](prototype/ZarifyFood.html) (open in a browser; demo logins: any number = customer, `22 222 22 22` = courier, `33 333 33 33` = partner, `55 555 55 55` = new partner going through document verification, `44 444 44 44` = moderator).

---

## 1. Products

| # | Product | Platform | Users |
|---|---------|----------|-------|
| 1 | **Mobile app** (one app, a section per role) | iOS + Android | **Customer** section: people ordering food/groceries. **Courier** section: platform couriers and store-employed couriers. **Partner** section: restaurant/shop staff (accept orders, mark ready, toggle items/open status) |
| 2 | **Partner web** | Web | Restaurant/shop owners/managers: menu, hours, staff, own couriers, reports, payouts |
| 3 | **Admin web** | Web | Platform operators: partners, couriers, zones, tariffs, orders, support, finance |
| 4 | **Backend API** | Cloud | Everything above |

One mobile app serves every role (decided 2026-12-05). After sign-in the app opens the section for the user's role: customers get the customer screens (`/`), couriers `/courier`, partner staff `/partner`. Couriers and staff can switch to ordering food from their profile and back.

## 2. Tech stack

- **Monorepo**: pnpm workspaces + Turborepo, TypeScript everywhere.
- **Mobile**: React Native with Expo (EAS Build/Update), Expo Router, TanStack Query, Zustand, MapLibre React Native (OSM tiles), Expo Notifications, `expo-location` (background for couriers).
- **Web**: Next.js (App Router), Tailwind, shadcn/ui-style components, TanStack Table.
- **Backend**: NestJS (REST + WebSocket gateway), PostgreSQL + PostGIS, Prisma, Redis (cache, geo index of couriers, queues via BullMQ), S3-compatible storage for images.
- **Realtime**: Socket.IO for order status and courier location; FCM/APNs push via Expo.
- **i18n**: i18next with `ru`, `fa`, `uz`, `en`; RTL via `direction: rtl` on the root view, so switching language needs no restart (mobile) and `dir="rtl"` + logical CSS properties (web). Numbers/dates formatted with `Intl` (Persian digits optional per user setting).
- **Infra**: Docker, CI on GitHub Actions, staging + production environments, Sentry, OpenTelemetry logs.

```
apps/
  mobile/          Expo app: src/app/ (customer), src/app/courier/, src/app/partner/
  web/             Next.js: /admin (platform operators), /partner (venues)
  api/             NestJS
packages/
  shared/          domain types, order state machine, money, validation (zod)
  api-client/      typed client generated from OpenAPI
  app-kit/         shared RN components, theme, API client (RTL-aware)
  ui-web/          shared web components
  i18n/            translations ru/fa/uz/en
  config/          eslint, tsconfig, prettier
```

## 3. Core domain

**Entities**: User, Customer, Address, Partner (type: `restaurant` | `shop`), Store (branch with location & hours), Menu → Category → Item → ModifierGroup → Modifier, Cart, Order, OrderItem, Payment, Courier, CourierShift, DeliveryZone, Tariff, Promo, Review, Payout, CashLedgerEntry, SupportTicket, AuditLog.

### Order lifecycle (matches prototype)

```
delivery:  placed ──► cooking ──► ready ──► picked_up ──► delivered
pickup:    placed ──► cooking ──► ready ──────────────► delivered (store hands over)
card only: awaiting_payment ──► placed
placed ──► rejected (store) | cancelled (customer, free — only before cooking)
cooking/ready ──► cancelled (store/admin)      picked_up ──► failed_delivery
```

- "Cooking" means "assembling" for shops.
- Courier offer goes out once the store accepts (`cooking`); courier flow: accept → "I've arrived" → "Picked up" (when `ready`) → "Delivered · collected $X cash".
- **Delivery mode per store**: `platform` (dispatch to platform couriers) or `own` (store assigns its own courier from Partner app/web). Store can fall back to platform couriers if enabled.
- State machine lives in `packages/shared` and is enforced on the server; every transition is audit-logged with actor.

### Payments

| | Cash (primary) | Card (secondary) |
|---|---|---|
| When paid | On delivery to courier | Before store accepts (pre-auth/hold), captured on delivery |
| Change | Customer may enter "change from" amount | — |
| Cancel | Nothing to refund | Void hold / refund |
| Ledger | Courier owes cash to platform (or to store for own couriers) | Platform collects, pays out store |

- `PaymentProvider` interface: `createPayment`, `capture`, `void`, `refund`, `handleWebhook`. Start with a `FakeProvider` for dev; plug in the real acquirer once chosen (candidates depend on country — decide in Phase 0).
- **Cash risk controls**: courier cash limit (stops new cash orders when reached), cash hand-in flow (platform couriers → hub/admin; own couriers → store, confirmed by store), daily reconciliation, customer cash-order limit for new/no-show users, OTP-confirmed phone required for cash.
- Money stored as integer minor units + currency code; never floats.

### Pricing (prototype defaults, admin-configurable per zone)

- Delivery fee: $0.49 base incl. 1.5 km, +$0.30/km after; **free from $20** subtotal or if store has free delivery.
- Service fee $0.29 (delivery only). Store minimum order. Tips 0 / 0.5 / 1 / 2 — 100% to courier.
- Promo codes: percent with cap (`SHAEEN10` −10% max $5, `JUMA15` Friday −15% max $6) or free delivery (`DOSTAVKA`).
- Platform commission 15% of store revenue, weekly payouts to store bank account.
- Courier pay: $1.50 per delivery + tips; cash handed in at end of shift.
- Implemented in `packages/shared/src/pricing.ts`.

### Dispatch (platform couriers)

1. Candidate couriers: online, in zone, within radius of store (Redis GEO), under cash limit if cash order.
2. Score by distance/ETA, current load, rating; offer to best courier with 30 s timeout ("Skip" hides it for 60 s), then next.
3. Admin can manually assign/reassign. Batching (2 orders per trip) — Phase 2.

Built (`apps/api/src/orders/dispatch.service.ts`): nearest free online courier by straight-line distance, cash limit checked, 40 s offers, retried after 2 minutes; one server dispatches at a time (Redis lock); no zones or rating yet.

## 4. Features per app (MVP) — from prototype

**Customer section**
- Phone OTP login (+998), name; guest browsing allowed, login required at checkout.
- Home: address picker, search, **Restaurants / Shops** switch, promo banners (Iftar sets, first-order, Friday), category row (plov, shashlik, somsa, soups, burgers, pizza, bakery, desserts, coffee, iftar), filters (4.6+, fast, free delivery, deals, cheap) and sort (recommended, rating, time, price), "fast delivery" carousel, active-order card.
- Venue page: hero, rating/ETA/fee/min-order/halal stats, promo hint, sticky category tabs with scroll-spy, item grid with old/discounted price, stop-listed items greyed out.
- Item sheet: photo, description, weight, halal / no-alcohol badges, stepper; weight items in 0.5 kg steps; favourite dishes.
- Cart: **single venue** (switching venue asks to clear the cart), min-order check, "add $X for free delivery".
- Checkout: delivery / pickup, address with entrance/floor/flat/intercom, "leave at door", ASAP or hourly time slot, shops: if item missing → call / replace / remove, **payment: cash (main) / card**, promo code, tip, comment, price breakdown.
- Tracking: progress bar + timeline with times, ETA, courier card with masked call and chat, cancel (only before cooking, with reason), rate food + courier with tags, repeat order, support.
- Orders history, favourites (venues and dishes), saved addresses ("Home", "Work"), map with reverse geocoding, support FAQ + chat, language, theme.

**Courier section**: online/offline toggle · today earnings KPI · offer cards with 30 s countdown, accept / skip · active order: go to venue → "I've arrived" → wait → "Picked up" → navigate to customer → "Delivered, collected $X" · call customer / venue · earnings by day chart and history · profile (vehicle, status, shift, acceptance rate) · courier support chat · background location.

**Partner section**: open/closed toggle · order tabs New / Cooking / Ready / History with counters · loud alert for new orders · accept / reject · "Ready — call courier" · hand-over for pickup orders · courier status on ready orders · stop-list toggles per item · stats (revenue, orders, average check, rating, orders by hour, top items, commission & payout) · assign own courier (own-delivery stores).

**Partner web**: menu editor with photos, weights, units (pcs/kg), categories · opening hours incl. Friday prayer break (12:30–13:30) · halal certificate & expiry · branches · staff & roles · own couriers · order history, reports, payouts and cash reconciliation.

**Admin web**: partner onboarding & approval (halal certificate check) · courier onboarding, documents, cash limits · delivery zones (polygon editor) & tariffs · promo codes · live order monitor & map · manual dispatch · refunds/cancellations · users & bans · support chat inbox · finance: ledgers, payouts, cash hand-ins · roles & audit log.

**Visual identity**: 3 themes — Registan (default, `#147A99`), Emerald, Garnet — with an 8-point-star geometric pattern on headers; tokens in `packages/shared/src/theme.ts`.

## 5. Phases

| Phase | Scope | Est. |
|---|---|---|
| **0. Foundation** | Monorepo, CI, shared domain, design tokens from prototype, i18n+RTL, API skeleton, auth (OTP), DB schema | 2–3 wks |
| **1. Order loop (cash)** | Catalog, cart, checkout with cash, partner accept/ready, courier dispatch & delivery, tracking, push, admin basics | 6–8 wks |
| **2. Ops & money** | Partner web full, admin finance, cash ledger & limits, own-couriers mode, reports, ratings | 4–5 wks |
| **3. Card payments** (deferred) | Provider integration, holds/capture/refund, payouts | 2–3 wks once a provider is chosen |
| **4. Launch** | Store submissions, load tests, security review, pilot city | 2–3 wks |
| Later | Promos engine, batching, scheduled orders, loyalty, chat, analytics |

## 6. Decisions & open questions

Decided:
- From prototype: Samarkand launch · single-venue cart · weight items (kg) for shops · 15% commission · pricing above · halal-only catalog.
- **Languages**: Russian (default/fallback), Farsi (RTL), Uzbek (Latin), English. Menu and catalog text is stored per locale.
- **Currencies**: RUB, USD, UZS, AFN. Each city/zone has one currency; a store and its orders use the zone's currency; amounts are integer minor units, UZS and AFN display without fractions (`packages/shared/src/currency.ts`).
- **Card payments**: deferred. Cash only at launch; the `PaymentProvider` interface stays so a provider can be added later without schema changes.
- **Maps**: OpenStreetMap. Mobile: MapLibre React Native; web: Leaflet/MapLibre GL. For production, use a hosted OSM tile provider or self-hosted tiles, plus self-hosted geocoding (Nominatim/Photon) and routing (OSRM/Valhalla); the public `tile.openstreetmap.org` and Nominatim servers forbid heavy app traffic.
- **Sign-in codes** (2026-12-11): one provider, [Prelude](https://prelude.so), for every country but Russia. It sends the code over Telegram, WhatsApp, Viber or SMS and falls back to SMS by itself: SMS to Uzbekistan, Tajikistan and Afghanistan costs about $0.45 on international routes, a Telegram code about $0.01. Russia gets its own SMS provider (WhatsApp is blocked there, and law 41-FZ keeps aggregators from sending codes through foreign messengers).
- **Own-courier cash**: the cash counts on the courier's account; the courier hands it in to the store (store confirms in Partner app/web); then the platform and the store settle (store owes commission + service fee; store keeps the delivery fee). See `packages/shared/src/settlement.ts`.

Open:
1. Russia goes through Prelude like the rest since 2026-12-29 (`OTP_PROVIDER_RU`); whether law 41-FZ allows that is for a lawyer. A local Uzbek SMS company (e.g. Eskiz) could make Uzbek SMS cheaper once there is an Uzbek legal entity.
2. Scheduled orders: how far ahead (prototype: next 8 hours)?
3. Which cities beyond Samarkand, and in which order (drives currency and language defaults per zone)?
