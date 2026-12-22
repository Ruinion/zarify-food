# @zarify/api

NestJS + Prisma + PostgreSQL backend for all Shaeen Adolt apps. Business rules (order flow, pricing,
cash settlement) live in `@zarify/shared` and are enforced here.

## Run locally

Needs PostgreSQL 16.

```bash
cp .env.example .env          # edit DATABASE_URL if needed
pnpm -F @zarify/shared build
pnpm -F @zarify/api db:deploy # apply migrations
pnpm -F @zarify/api db:seed   # Samarkand demo catalog from the prototype + demo accounts
pnpm -F @zarify/api dev       # http://localhost:3000/v1
```

The demo catalog is in all six languages (Russian, Farsi, Uzbek, Tajik, Turkish, English): `prisma/seed-data.json` holds the Russian source and `prisma/seed-i18n.json` the translations (all but English are drafts for native speakers to review). Venue names stay as they are, in Latin letters. Running the seed again refreshes the texts of stores that are already in the database.

Sign in: `POST /v1/auth/otp/request {phone, locale?, platform?}` then `POST /v1/auth/otp/verify {phone, code}`.
In development the code is `OTP_DEV_CODE` (1234); see [Sign-in codes](#sign-in-codes) for production. Demo accounts from the seed:

| Phone | Role |
|---|---|
| +998111111111 | admin |
| +998222222222 | platform courier |
| +998333333333 | staff of `platan` (platform delivery) and `kyzyl` (own couriers) |
| +998444444444 | `kyzyl`'s own courier |
| any other | customer |

## Tests

End-to-end tests run against a separate database (`TEST_DATABASE_URL`, default `zarify_test`), which
they migrate and truncate. They refuse to run against a database whose name doesn't end in `_test`.

```bash
pnpm -F @zarify/api test
```

## Endpoints (v1)

| Area | Endpoints |
|---|---|
| Auth | `POST auth/otp/request`, `POST auth/otp/verify`, `GET/PATCH me` (name, `locale`: `ru`/`fa`/`uz`/`tg`/`tr`/`en`), `POST/DELETE me/push-token {token, platform}`, `GET/POST/DELETE me/courier-application` (customers apply as Shaeen Adolt couriers: `{name, vehicle: foot\|bike\|scooter\|car}`; admins approve with `PATCH admin/couriers/:userId {status: "active"}`) |
| Catalog | `GET cities`, `GET stores?city&type&tag&q&sort&lat&lng`, `GET stores/:idOrSlug` (approved venues only), `GET promos`, `GET/POST/DELETE me/addresses`, `GET me/favorites`, `PUT/DELETE me/favorites/:storeId`, `GET me/favorites/items` (saved dishes with their venue), `PUT/DELETE me/favorites/items/:itemId` |
| Maps | `GET geo/reverse?lat&lng&lang` (the address at a point: `{street, label, lat, lng}`), `GET geo/search?q&city&lang` (addresses near the city), open to everyone, 30 a minute per IP. The city's map provider answers (`reverse` without `city` uses the nearest active city): **osm** asks a Nominatim server (`NOMINATIM_URL`, default the public one; `GEOCODER_URL` is still read) at most once a second (`NOMINATIM_MIN_GAP_MS`, counted across all servers with Redis; a lookup that would wait over `NOMINATIM_MAX_WAIT_MS`, default 10 s, answers `geocoder_unavailable`), cached for a week (in Redis too, so every server reuses it; the same lookups at once ask once); **yandex** asks the Yandex Geocoder (`YANDEX_GEOCODER_KEY`; Persian is answered in English), cached for an hour. `GET cities` gives each city's `mapProvider` and `map {provider, tiles {url, attribution, maxZoom}, yandex? {apiKey}}`: what the apps draw with (`yandex` only when `YANDEX_MAPS_JS_KEY` is set; tiles from `OSM_TILE_URL` are always there as the fallback). Map code for both apps is in `packages/maps` |
| Customer orders | `POST orders/quote`, `POST orders`, `GET orders`, `GET orders/:id`, `POST orders/:id/cancel`, `POST orders/:id/rating`, `POST orders/:id/call` (masked call, see below). The quote's `cash` says what the customer may pay in cash (see "Cash orders" below). Each item is `{menuItemId, quantity, options?: [optionId…]}`: the options' prices add to the dish's (`options_required`, `options_invalid`, `option_unavailable`), and the order keeps a copy of them |
| Partner | `GET partner/stores`, `GET partner/stores/:id/summary` (tab counters, today, rating, balance), `GET partner/stores/:id/menu`, `GET partner/stores/:id/orders?tab=new\|work\|ready\|done\|scheduled` (pre-orders not yet released), `POST partner/stores/:id/open`, `PATCH partner/stores/:id/items/:itemId` (stop-list), `POST partner/orders/:id/accept\|reject\|ready\|handover\|cancel\|assign\|no-show` (`no-show`: a ready pickup order the customer never came for), `GET partner/stores/:id/couriers`, `POST partner/stores/:id/couriers/:courierId/hand-in`, `GET partner/stores/:id/balance` |
| Partner web (owners/managers) | `GET partner/stores/:id/profile` (incl. your role), `PUT partner/stores/:id/hours`, `POST partner/stores/:id/categories`, `PATCH/DELETE partner/stores/:id/categories/:catId`, `POST partner/stores/:id/items`, `PUT/DELETE partner/stores/:id/items/:itemId`, `PUT partner/stores/:id/items/:itemId/options` (sizes and extras, all at once: `{groups: [{id?, name, min, max, options: [{id?, name, price, available}]}]}`; ids sent back are kept, the rest removed), `GET/POST partner/stores/:id/staff`, `PATCH/DELETE partner/stores/:id/staff/:userId` (owner only), `GET partner/stores/:id/report?from&to`, `GET partner/stores/:id/ledger`, `POST partner/stores/:id/uploads` (multipart `file`: JPEG/PNG/WebP up to 10 MB → `{url}`), `GET files/:name` |
| Courier | `GET courier/me` (incl. `documents {missing, rejected, pending}` and live `bonuses` for Shaeen Adolt couriers), `POST courier/online`, `POST courier/location`, `GET courier/offers` (Shaeen Adolt couriers: the one order offered to them, with `offerExpiresAt` and the `bonus` it pays now; venue couriers: the venue's list), `POST courier/orders/:id/accept\|decline\|arrived\|pickup\|deliver\|fail` (`fail`: `{reason, code?}`, `code` one of `noAnswer`, `wrongAddress`, `refused`, `other`), `GET courier/cash`, `GET courier/earnings` (pay, bonus, tip per delivery), `GET courier/documents` (what the vehicle needs, what is missing, each photo with a 15-minute link), `POST courier/documents/:kind` (multipart `file`; `id_card`, `selfie`, `driver_license`, `vehicle_registration`), `GET courier/payouts` (`{balance, available, account, payouts, requests}`; `available` is the balance less open requests), `PUT courier/payout-account` (`{kind: "bank", holder, bank, account, bankCode?}` or `{kind: "phone", holder, bank, phone}`; Shaeen Adolt couriers only), `POST courier/payout-requests {currency, amount}` (one open request per currency, at most `available`), `POST courier/payout-requests/:id/cancel` (while it still waits) |
| Venue sign-up | `POST partner/applications {type: restaurant\|shop, name, cityId, ownerName?}` (any signed-in customer or venue staff: creates the partner, a hidden closed venue in `draft` and makes the caller its owner; a second call answers the application in progress), `GET partner/stores/:id/application` (details, legal details, documents with 15-minute links, what is required, how full each section is, the admin's checks, the menu, the history), `PATCH partner/stores/:id/application {info?, legal?}` (owner; while `draft`, `pending` or `changes`: a change makes that section unchecked again), `POST partner/stores/:id/application/documents/:kind` (multipart `file`, `expiresAt` for `sanitary` and `halal`; kinds `registration`, `tax_certificate`, `owner_id`, `sanitary`, `halal`, `lease` (optional), `photo_facade`, `photo_hall`, `photo_kitchen`), `POST partner/stores/:id/application/submit` (needs every section filled in, `application_incomplete`, and nothing left sent back, `application_has_rejected`). Admins: `GET admin/applications?status`, `GET admin/applications/:storeId`, `POST admin/applications/:storeId/documents/:kind/review` (`{status: "approved", expiresAt?}` or `{status: "rejected", reason}`), `POST admin/applications/:storeId/sections/:section/review` (`info`, `legal`, `menu`: `{status: "ok"}` or `{status: "bad", reason}`), `POST admin/applications/:storeId/decision` (`{decision: "approve"}` once everything is checked and fine, `{decision: "changes", note?}` once something is marked wrong, `{decision: "reject", reason}`); the owners get a push. Until approved a venue is not listed, cannot be opened, favourited or ordered from, and cannot switch on orders (`store_not_verified`); menu changes make its menu unchecked again. Venues created by admins are approved from the start. Approved venues: `POST partner/stores/:id/documents/:kind/renew` (owner; documents, not photos; multipart `file`, `expiresAt` required for `sanitary` and `halal`): a newer copy waits for a check (`renewal` on the document) while the approved one stays in effect, so the venue stays live; a document it never sent is checked like a new one. Admins check copies with `POST admin/applications/:storeId/documents/:kind/renewal` (`{status: "approved", expiresAt?}` replaces the old one and, for halal, the venue's certificate date; `{status: "rejected", reason}` keeps it and pushes the owners) and late documents with the usual review. Approved documents expired or expiring within 30 days are `due` on the application and `documentsDue` on `GET partner/stores/:id/summary`; owners get one push per expiry date (hourly check). The admin list shows approved venues with something to check, counted in the menu with the applications. Rules in `packages/shared/src/venue.ts` |
| Couriers (admin) | `GET admin/couriers/:userId` (documents, balance, payouts, cash, last deliveries), `POST admin/couriers/:userId/documents/:kind` (upload for the courier), `POST admin/couriers/:userId/documents/:kind/review` (`{status: "approved", expiresAt?}` or `{status: "rejected", reason}`), `POST admin/couriers/:userId/payouts` (`{currency, amount, method: cash\|transfer, note}`; at most what is owed), `POST admin/couriers/:id/hand-in {amount, payout?}` (`payout`: earnings paid out of the cash handed in). Payout requests: `GET admin/payout-requests?view=requested\|sending\|done&currency=`, `POST admin/payout-requests/export {ids}` (waiting requests of one currency become `sending` in a new bank file; returns `{batchId, currency, count, total, csv}`), `GET admin/payout-batches/:batchId` (the file again), `POST admin/payout-batches/:batchId/paid` (`{paid, failed: [{id, code}]}`), `POST admin/payout-requests/:id/paid`, `POST admin/payout-requests/:id/fail {reason}`. A Shaeen Adolt courier is approved only once every document their vehicle needs is approved and not expired (`courier_documents_missing`) |
| Bonuses | `GET/POST admin/cities/:cityId/bonuses` (`{kind: "peak", amount, weekdays: [0-6], fromMin, toMin}`, every week in city time, past midnight when `toMin <= fromMin`; or `{kind: "weather", amount, hours \| null}`, from now, and the city's couriers get a push), `PATCH admin/bonuses/:id` (`amount`, `active`, hours, `end: true`), `DELETE admin/bonuses/:id`. Running bonuses add up; the sum is fixed on the order when a Shaeen Adolt courier takes it and paid with the delivery |
| Routes | `GET geo/route?from=lat,lng&to=lat,lng&vehicle` (signed in): `{road: true, points: [[lat, lng]…], distanceKm, minutes}` from OSRM, or `{road: false, points: [from, to]}` when there is no router or no road. Delivery orders keep their venue → address road in `route`, for every map. Delivery is priced by that road's length (`distanceKm`, `distanceByRoad: true` on the quote and the order), and by a straight line when routing is off (`ROUTING=off` or `PRICE_BY_ROAD=off`) or the router does not answer; the courier's pay follows the same distance |
| Chat | `GET/POST orders/:id/chat` (customer and courier of the order; admins answer as support; writable while a courier is assigned and the order is in progress), `GET/POST me/support`, `POST chat/uploads` (a photo: multipart `file`, answers `{name, url}`; send `{body?, image: name}`), `GET me/chats/unread`, `GET admin/support`, `GET/POST admin/support/:threadId` (threads carry `assignee`; replying to an unassigned thread takes it), `PATCH admin/support/:threadId` (`{assigneeId}`: an admin's id or `null`), saved replies `GET/POST admin/support/replies` (`{title, body}`) and `DELETE admin/support/replies/:id` |
| Delivery zones | `GET/POST admin/cities/:id/zones` (`{name, polygon: [{lat,lng}…] (3+), tariff: Tariff \| null, active, sort}`), `PATCH/DELETE admin/zones/:id`. A city with an active zone delivers only inside its zones: `orders/quote` and `orders` answer `out_of_delivery_zone` elsewhere; `stores?lat&lng` and `stores/:id?lat&lng` give `delivers` and the zone's tariff |
| Admin | `GET admin/map?city` (live map: online couriers with position and current order number, venues, delivery orders in progress), `GET admin/summary`, `GET admin/orders?status\|active&storeId&q&page`, `GET admin/orders/:id`, `POST admin/orders/:id/cancel`, `POST admin/orders/:id/assign` (courier or `null`), `GET/POST admin/couriers`, `PATCH admin/couriers/:userId` (incl. `cityId`: where a Shaeen Adolt courier works; venue couriers take their venue's city), `GET admin/couriers/:id/cash`, `POST admin/couriers/:id/hand-in`, `GET admin/stores`, `PATCH admin/stores/:id`, `GET/POST admin/stores/:id/staff`, `DELETE admin/stores/:id/staff/:userId`, `POST admin/stores/:id/settlements` (`to_store`/`from_store`), `GET admin/stores/:id/ledger`, `GET/POST admin/promos`, `PATCH admin/promos/:code`, `PATCH admin/users/:id` (role, blocked; not on yourself), `GET admin/users?q&role&blocked&page` (each with `noShows`), `POST admin/users/:id/cash-reset` (forgive their no-shows), `GET/POST admin/cities` (`currency`: `RUB`, `USD`, `UZS`, `AFN`, `TJS`, `TRY`; fixed once the city has orders), `PATCH admin/cities/:id` (incl. `mapProvider` `osm`/`yandex`; `GET admin/map-providers` says which have their keys set; `tariff {baseDeliveryFee, includedKm, perKmFee, freeDeliveryFrom, serviceFee}` in the city's currency, minor units; `courierBasePay, courierPerKm` = a Shaeen Adolt courier's pay, fixed on the order at delivery; `freeDeliveryFrom: 0` = never free by order size; `newCustomerCashMax`, `noShowsToBlockCash`: cash orders, below), `GET/POST admin/partners`, `PATCH admin/partners/:id`, `POST admin/stores` (new venue, closed; existing `partnerId` or new `partner`, optional `owner {phone, name}`), `PATCH admin/stores/:id/profile` (name, texts, location, photo, price level, discount, halal), `GET admin/audit?entityId&page` |

Errors are `{ code, ... }` with a stable `code` (e.g. `store_closed`, `below_minimum_order`,
`courier_cash_limit_reached`) that the apps translate into ru/fa/uz/tg/tr/en; validation errors carry a code too
(e.g. `phone_invalid`). `packages/i18n-check` fails the tests when a code in the API has no text in an app.

## Live updates

`ws://<host>/v1/live`: send `{"type":"auth","token":"<jwt>"}` first; the server answers `{"type":"ready"}`
and then sends `{"type":"changed","scope":"order|cash|location|store","id"?}` whenever something the user
can see changes (own orders, the venue's orders, offers for couriers, everything for admins). Events
carry no data: clients refetch. Bad tokens close with code 4003.

## Dispatch

Orders of venues that use Shaeen Adolt couriers are offered to one courier at a time: the best free online courier of
the order's city (couriers with no city get any city's orders) whose cash limit allows the order, starting when
the venue accepts. "Best" is the lowest score in minutes (`packages/shared/src/dispatch.ts`):

- **Travel time to the venue.** First estimated from the straight line, the courier's vehicle (`foot` 5 km/h,
  `bike` 14, `scooter` 22, `car` 25) and a 1.3 road detour, then, for the 50 nearest, asked from OSRM in one
  `/table` call per profile (walking, cycling, driving), so a courier across a river or a ring road is not taken
  for a near one. A position under 10 minutes old is needed; couriers without one come last, the better rated first.
- **Zones.** Admins can assign a Shaeen Adolt courier to one of their city's delivery zones (the admin couriers page).
  A courier outside the order's zones (the zone it is delivered to and any the venue is in) gets +5 min; one
  assigned to another zone +15 min, so their own zone's orders go to them first and other zones' to them last.
  Cities without zones skip this; deleting or switching off a zone takes it off its couriers.
- **Rating.** 2 min less per star the courier's customer rating is above 4.5 (more below it), taken as if the
  courier had 5 more ratings of 4.5, so a new courier's first few ratings move them little.
- **Skips.** Up to 10 min more by the share of offers the courier declined or let run out in the last 14 days,
  taken as if they had 10 more offers with 20% skipped. Admins see each courier's offers and skips.
- **Vehicle.** Couriers on foot get deliveries up to 3 km and bikes up to 8 km first; longer ones go to them only
  when nobody else is free.

`Courier.rating`/`ratingCount` are updated when a customer rates a delivery (`POST orders/:id/rating`). The offer lasts `OFFER_SECONDS` (40); on decline or timeout it goes to the next courier,
and couriers who already passed get it again after 2 minutes. A background tick every 5 s handles
timeouts and couriers coming online; `BACKGROUND_TICKS=off` turns this and the scheduled-order tick off (tests do).

## Courier payouts

Shaeen Adolt owes a courier their delivery pay, bonuses and card tips (the ledger), less payouts. Admins can pay in
cash at the hub, by a transfer they make themselves, or out of the cash the courier hands in. Couriers can also
ask for a transfer in the app:

1. The courier saves a payout account: a bank account (number or IBAN, and the bank's code where the country uses
   one: BIK, MFO, SWIFT) or a phone number a bank or wallet pays to. Spaces and dashes are dropped. Admins see it
   in full; card numbers are not taken.
2. They ask for up to `available` (the balance less what open requests hold), one open request per currency. The
   request keeps a copy of the account, so a later change does not redirect it. A waiting request can be withdrawn.
3. Admins (`/admin/payouts`) pick waiting requests of one currency and download a bank file: CSV with a byte order
   mark, columns `batch, request, courier_phone, holder, bank, bank_code, account, phone, currency, amount
   (major units, 2 decimals), purpose`; names that start like a spreadsheet formula get a leading `'`. The requests
   become `sending` and can no longer be withdrawn.
4. Once the bank has paid, the file (or single transfers) are marked paid: a `transfer` payout is recorded and the
   courier gets a push. A returned transfer is marked failed with a reason; the courier gets a push with it and
   can ask again.

While requests are open, other payouts are limited to what they do not hold, so money is never paid twice. No bank
is connected: a bank's or payout provider's API would take the file's rows at step 3 and report back at step 4.

## Sign-in codes

Codes are 4 digits and live 5 minutes; 5 wrong tries use one up, a new one can be asked for after a minute.
Where they go depends on the number (`src/auth/otp.ts`):

- **Every country but Russia: [Prelude](https://prelude.so)** (`OTP_PROVIDER`, `prelude` by default once
  `PRELUDE_API_KEY` is set). Prelude makes the code, sends it over Telegram, WhatsApp, Viber or SMS (it picks
  the channel per number and falls back to SMS on its own) and checks it; the API stores no code, only that one
  was sent, Prelude's verification id and the channel. `POST auth/otp/request` answers
  `{ resendAfterSec, channel }` and the apps say where the code went ("The code was sent to Telegram").
  The request passes Prelude's anti-fraud checks the client IP, user agent, platform, whether the number
  already has an account, and the app's language for the message text (`locale`).
  `OTP_PREFERRED_CHANNELS` (default `+93=whatsapp`) names the channel to try first by country code, sent as
  Prelude's `preferred_channel`; it still falls back to the others. Setting it all up: `docs/SIGN_IN_CODES.md`.
- **Russia (+7, except Kazakhstan's +7 6xx/7xx): off** (`OTP_PROVIDER_RU`): WhatsApp is blocked there and
  law 41-FZ keeps aggregators from sending codes through foreign messengers, so Russia needs its own SMS
  provider, not chosen yet. Until then Russian numbers get `503 otp_unavailable` in production, except those in
  `OTP_PRELUDE_PHONES` (the deploy puts `ADMIN_PHONE` there, so an admin with a Russian number can sign in).
- **Development: `log`.** With `OTP_DEV_CODE` set (never in production) every number gets that code and
  nothing is sent. Without it and without a Prelude key, codes are written to the API log. `log` is refused in
  production, except for the numbers in `OTP_LOG_PHONES` while there is no Prelude key yet: whoever runs the
  server reads their code in the API log to sign in as the first admin (or, with `OTP_FIXED_CODE`, always gets
  that code).

Numbers are normalized before anything else (`normalizePhone` in `@zarify/shared`): Persian and Arabic digits
are read, and the 0 that Afghans and Turks write before a number is dropped, so `+93 070 123 4567` and
`+93701234567` are one account.

Errors: `phone_invalid` (Prelude says the number can't get messages), `otp_blocked` (its anti-fraud
refused it), `rate_limited` (too many tries for the number), `otp_provider_error` (503: Prelude did not
answer; nothing counts, the user can try again at once), `otp_unavailable` (503: no provider for the country).

Prelude account settings: allow Telegram, WhatsApp, Viber and SMS for these countries; register the sender
name "ShaeenAdolt" where SMS needs it (Uzbekistan on Ucell, Turkey, Afghanistan on MTN; about 2–3 weeks each
with company documents); `PRELUDE_TEMPLATE_ID` picks a message template made in the dashboard (languages
Prelude has no text for get English).

Delivery: a code request sent through Prelude answers with a `requestId`, and `GET auth/otp/:requestId` gives
`{delivery: pending | delivered | undeliverable, channel}`: the sign-in screens ask every few seconds for two
minutes, show the channel Prelude ended up on (it moves from Telegram to SMS on its own) and tell the person when
the code could not be delivered. A code counts as delivered once any message reached the phone, and as
undeliverable only when its latest one did not. What is kept on the code (delivery, when it arrived, messages
sent, Prelude's outcome and cost) is read from Prelude's history API (`GET /v2/verification/phone/history/{id}`)
with our key, when:
- Prelude calls the webhook `POST webhooks/prelude?token=…`: set `PRELUDE_CALLBACK_URL` to
  `https://<api>/v1/webhooks/prelude?token=<PRELUDE_WEBHOOK_TOKEN>` and `PRELUDE_WEBHOOK_TOKEN` to a long random
  string (without it the webhook answers 404; a wrong token 403). Only the verification id (`vrf_…`) is taken from
  the event, whatever its shape, so a forged event can at most make the API look again;
- or, without webhooks, a sign-in screen asks and the last look is over 10 seconds old.
`GET admin/sign-in-codes?days=7` sums it up per channel (sent, delivered, undeliverable, still pending, signed
in) with the cost per currency, for the admin overview.

## Calls between customer, courier and venue

While a courier has a delivery order (cooking, ready, picked up), the customer and the courier can call each other
without seeing the other's number: `POST orders/:id/call` (customer or courier of that order) asks the provider
to ring the caller first and then connect them to the other person, both seeing only `CALLS_FROM`
(`src/calls/calls.service.ts`). The customer's order has `canCall`; the courier's active order has `canCall`
and no customer phone while calls are masked.

The venue's staff call the customer the same way, from placing until the order leaves (placed, cooking, ready;
delivery or pickup): `POST orders/:id/call` by a staff member rings them and connects them to the customer.
While calls are masked `GET partner/stores/:storeId/orders` gives the customer's name without the phone, and
each order (there and in `GET orders/:id`) has `canCall`.

- `CALLS=twilio` (default once `TWILIO_ACCOUNT_SID` is set): a Twilio call to the caller from `CALLS_FROM` whose
  TwiML dials the other person (15 minutes at most). Needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and a
  number that can call the countries served.
- `CALLS=log` (default in development): the call is only written to the API log. Refused in production.
- `CALLS=off` (default in production without Twilio): no masked calls; couriers and venues see the customer's
  number as before.

Each call is kept (`CallLog`: who called, when, the provider's call id) and shown on the admin order page.
A caller gets 3 calls per order per 5 minutes (`call_too_often`, lifted with `RATE_LIMITS=off`).
Errors: `call_not_available` (no courier yet, pickup order or order finished; for the venue, once the order has left), `call_failed` (503: the provider
did not take the call). The venue still sees the customer's number.

## Cash orders

Orders are paid in cash, so a customer who orders and then is not there costs the venue the food and the
courier the trip. Each city has two settings (`packages/shared/src/cash-rules.ts`):

- `newCustomerCashMax` (minor units; 0 = no limit, the default): the largest cash order for a customer who has
  received no order yet, or who has a no-show still counting.
- `noShowsToBlockCash` (default 2; 0 = never): after this many no-shows the customer can't order with cash.

A no-show is a delivery the courier closes as "no answer" or "refused" (`fail` with that `code`), or a ready
pickup order the venue closes with `no-show`. It counts for 180 days, until an admin forgives it
(`POST admin/users/:id/cash-reset`). `POST orders/quote` answers `cash: {blocked: false, limit, reason: "new" |
"no_show" | null}` or `{blocked: true, noShows}`; `POST orders` refuses with `cash_order_limit` (`limit`,
`reason`, `currency`) or `cash_blocked`. With card payments still to come, a customer whose cash is closed
can't order until support forgives them.

## Files

Pictures (menu photos, venue covers, chat photos) are public at `GET files/:name`; `FILES_PUBLIC_URL` can
point upload answers at a CDN in front of it. Courier documents are private: `GET files/private/:name?exp&sig`,
a link signed with `FILES_SIGNING_SECRET` (default `JWT_SECRET`) that works 15 minutes, given only to the
courier and admins. Files live on disk (`UPLOAD_DIR`) or, with `STORAGE=s3`, in an S3-compatible bucket
(`S3_BUCKET`, `S3_PREFIX`, `S3_ENDPOINT`, `S3_REGION`, `S3_FORCE_PATH_STYLE`, keys) shared by every server.

## More than one server

Set `REDIS_URL` (and `STORAGE=s3`) on every server. Redis then holds the rate-limit counters (fixed windows),
carries live updates so a client connected to any server hears about changes made on another, and holds the
dispatch lock so one server at a time offers orders, and shares address lookups: answers any server got
(for as long as the memory cache keeps them) and Nominatim's turns, booked by Redis's own clock so all servers
together keep to one request per `NOMINATIM_MIN_GAP_MS`. If Redis is down, each server falls back to its own
memory and keeps working.

## Rate limits

Per client IP, in Redis when `REDIS_URL` is set, else in memory: `POST auth/otp/request` 5 per 15 minutes, `POST auth/otp/verify` 20 per 15 minutes,
everything else 600 per minute; over the limit the API answers 429 `{ code: "rate_limited", retryAfterSec }`.
A phone number gets at most 10 codes a day (`otp_daily_limit`; not with the development code). Behind a proxy set `TRUST_PROXY` (number
of hops) so the real client IP is used; `RATE_LIMITS=off` turns them off (tests).

## Push notifications

The app registers its Expo push token with `POST me/push-token`; the API sends notifications through
Expo's push service (`EXPO_ACCESS_TOKEN` if the Expo account requires one) in the user's `locale` (texts in
`src/push/messages.ts`), with
`data.path` set to the app screen to open. Tokens of uninstalled apps are dropped. `PUSH=off` sends
nothing; tests use `PUSH=log`.

## Audit log

Every successful non-GET request an admin makes to `admin/*` is written to `AuditEntry`: who, when,
`METHOD /route/:param`, the record's id (from the URL, else the id of the record created) and the
request body. Reads and refused requests are not logged.

## Not done yet

A sign-in code provider for Russia. Public pictures, chat photos included, are open to anyone who has their (random,
128-bit) name; only courier documents use signed links.
