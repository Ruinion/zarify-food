# Zarify Food — Product & Engineering Plan

Food and grocery delivery platform: restaurants **and** shops, delivered by **platform couriers** or the **store's own couriers**.
Payments: **cash on delivery is primary**, **card is secondary** (provider not chosen yet — integration is behind an adapter).
Languages: **Russian, Farsi (RTL), English**.

> Status: draft v0.1. The UI prototype (`ZarifyFood.html`) is not yet in the repo — screens below will be aligned to it once added under `docs/prototype/`.

---

## 1. Products

| # | Product | Platform | Users |
|---|---------|----------|-------|
| 1 | **Customer app** | iOS + Android | People ordering food/groceries |
| 2 | **Courier app** | iOS + Android | Platform couriers and store-employed couriers |
| 3 | **Partner app** | iOS + Android | Restaurant/shop staff: accept orders, mark ready, toggle items/open status |
| 4 | **Partner web** | Web | Restaurant/shop owners/managers: menu, hours, staff, own couriers, reports, payouts |
| 5 | **Admin web** | Web | Platform operators: partners, couriers, zones, tariffs, orders, support, finance |
| 6 | **Backend API** | Cloud | Everything above |

## 2. Tech stack

- **Monorepo**: pnpm workspaces + Turborepo, TypeScript everywhere.
- **Mobile**: React Native with Expo (EAS Build/Update), Expo Router, TanStack Query, Zustand, `react-native-maps`, Expo Notifications, `expo-location` (background for couriers).
- **Web**: Next.js (App Router), Tailwind, shadcn/ui-style components, TanStack Table.
- **Backend**: NestJS (REST + WebSocket gateway), PostgreSQL + PostGIS, Prisma, Redis (cache, geo index of couriers, queues via BullMQ), S3-compatible storage for images.
- **Realtime**: Socket.IO for order status and courier location; FCM/APNs push via Expo.
- **i18n**: i18next with `ru`, `fa`, `en`; RTL via `I18nManager` (mobile) and `dir="rtl"` + logical CSS properties (web). Numbers/dates formatted with `Intl` (Persian digits optional per user setting).
- **Infra**: Docker, CI on GitHub Actions, staging + production environments, Sentry, OpenTelemetry logs.

```
apps/
  customer/        Expo app
  courier/         Expo app
  partner/         Expo app (restaurant/shop tablet + phone)
  partner-web/     Next.js
  admin-web/       Next.js
  api/             NestJS
packages/
  shared/          domain types, order state machine, money, validation (zod)
  api-client/      typed client generated from OpenAPI
  ui-mobile/       shared RN components + theme (RTL-aware)
  ui-web/          shared web components
  i18n/            translations ru/fa/en
  config/          eslint, tsconfig, prettier
```

## 3. Core domain

**Entities**: User, Customer, Address, Partner (type: `restaurant` | `shop`), Store (branch with location & hours), Menu → Category → Item → ModifierGroup → Modifier, Cart, Order, OrderItem, Payment, Courier, CourierShift, DeliveryZone, Tariff, Promo, Review, Payout, CashLedgerEntry, SupportTicket, AuditLog.

### Order lifecycle

```
created ──► accepted_by_store ──► preparing ──► ready_for_pickup ──► picked_up ──► delivered
   │               │                  │                │                 │
   └──► cancelled ◄┴──────────────────┴────────────────┘                 └──► failed_delivery
   (card only) awaiting_payment ──► created
   rejected_by_store (from created)
```

- Courier assignment runs in parallel from `accepted_by_store` (or at `preparing`, configurable per store by prep time).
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
- **Cash risk controls**: courier cash limit (stops new cash orders when reached), cash hand-in flow at hub/admin, daily reconciliation, customer cash-order limit for new/no-show users, OTP-confirmed phone required for cash.
- Money stored as integer minor units + currency code; never floats.

### Dispatch (platform couriers)

1. Candidate couriers: online, in zone, within radius of store (Redis GEO), under cash limit if cash order.
2. Score by distance/ETA, current load, rating; offer to best courier with 30 s timeout, then next.
3. Admin can manually assign/reassign. Batching (2 orders per trip) — Phase 2.

## 4. Features per app (MVP)

**Customer**: phone OTP login · address with map pin · store list by category (restaurants / shops) and search · store page, menu, modifiers · cart (single store) · checkout: delivery fee, cash with change / card · live order tracking with courier on map · order history, repeat order · ratings · push notifications · language switch ru/fa/en.

**Courier**: login (approved by admin or store) · go online/offline, shift · incoming offer with accept/decline · navigate to store → customer (deep link to maps) · status buttons (arrived, picked up, delivered) · cash collected confirmation, cash balance & hand-in · earnings history · background location.

**Partner app**: new-order alert (loud sound), accept/reject with prep time · order queue Kanban · mark ready · stop-list (item unavailable) · pause store · assign own courier.

**Partner web**: menu editor with photos & modifiers · opening hours · branches · staff & roles · own couriers · order history, reports, payouts and cash reconciliation.

**Admin web**: partner onboarding & approval · courier onboarding, documents, cash limits · delivery zones (polygon editor) & tariffs · live order monitor & map · manual dispatch · refunds/cancellations · promos · users & bans · finance: ledgers, payouts, cash hand-ins · roles & audit log.

## 5. Phases

| Phase | Scope | Est. |
|---|---|---|
| **0. Foundation** | Monorepo, CI, shared domain, design tokens from prototype, i18n+RTL, API skeleton, auth (OTP), DB schema | 2–3 wks |
| **1. Order loop (cash)** | Catalog, cart, checkout with cash, partner accept/ready, courier dispatch & delivery, tracking, push, admin basics | 6–8 wks |
| **2. Ops & money** | Partner web full, admin finance, cash ledger & limits, own-couriers mode, reports, ratings | 4–5 wks |
| **3. Card payments** | Provider integration, holds/capture/refund, payouts | 2–3 wks (after provider chosen) |
| **4. Launch** | Store submissions, load tests, security review, pilot city | 2–3 wks |
| Later | Promos engine, batching, scheduled orders, loyalty, chat, analytics |

## 6. Open questions

1. Launch country/city and currency (drives card provider, SMS provider, maps provider, legal).
2. Maps provider: Google vs. Mapbox vs. local (coverage in target city).
3. SMS/OTP provider.
4. Commission model: % of order, fixed fee, delivery fee split, courier pay formula.
5. Can one cart mix items from several stores? (Plan assumes **no**.)
6. Shops: do they need inventory/stock counts and weight-based items, or just availability toggles?
7. Own-courier stores: who holds their collected cash — store or platform?
8. Brand assets / final design (prototype → design system).
