# Status

Updated 2026-12-11. See [PLAN.md](PLAN.md) for the full plan.

## Done

**Foundation**
- Monorepo (pnpm + Turborepo), CI on GitHub Actions (Postgres service, typecheck, tests).
- `packages/shared`: order state machine, pricing and delivery fee, cash rules (change, courier cash limit), settlement ledger, currencies (RUB, USD, UZS, AFN, TJS, TRY; som and somoni named in each language, tips and "change from" notes per currency), 6 languages, dates with month names of their own for Uzbek and Tajik (browsers lack them), theme.
- `packages/app-kit`: shared React Native components, theme, API client, storage.
- `packages/icons`: one icon set for both apps, [Phosphor](https://phosphoricons.com) (MIT): tab bars (outline, filled when open), lists, buttons, hints, empty screens, food categories (with our own shashlik and somsa in the same style), map markers and the address pin, the web panel's menus. Arrows and chevrons mirror in Farsi. No emoji are left in the interface; a dish's own emoji, typed by the venue, still shows.

**API (NestJS + Prisma + PostgreSQL)**
- Phone sign-in with a code: every country but Russia through Prelude, which sends it over Telegram, WhatsApp, Viber or SMS (picking the channel and falling back to SMS) and checks it; the apps say where the code went. Russian numbers are refused in production until Russia has its own provider. Test code 1234 in development.
- Maps: a provider per city, chosen in the admin: OpenStreetMap (raster tiles and Nominatim, which can be self-hosted) or Yandex (JS API v3 and the Yandex Geocoder). Both apps draw maps through one engine (`packages/maps`) and fall back to OSM tiles when Yandex has no key or fails to load. Address lookup by point and by text goes through the API, with the city's provider (Nominatim: cached a week, one request a second; Yandex: cached an hour). Customers see their courier's position only while the order is under way and the position is under 10 minutes old; the rest of the courier's record stays private.
- Catalog: cities, venues with ETA and delivery fee, menus, promo codes, saved addresses; search in any of the 6 languages.
- Orders: quote and create (cash; card returns "not available yet"), full status flow for delivery and pickup, cancel rules, rating.
- Couriers: online/offline, location (in the background on phones with "always" access, until they go offline), offers, accept, arrived, picked up, delivered, failed; cash limit; cash summary; earnings.
- Courier documents: Zarify couriers photograph the documents their vehicle needs (ID and a selfie; licence for scooters; licence and registration for cars) in the app; admins approve them (with an expiry date) or send them back with a reason (the courier gets a push). A courier is approved only once all are approved and valid. The photos are private: signed links that work 15 minutes, for the courier and admins only.
- Courier pay: what Zarify owes each courier (delivery pay, bonuses and card tips in the ledger, less payouts), payouts in cash at the hub or by transfer, or kept from the cash they hand in; the courier sees the balance and payouts and gets a push. Couriers save payout details (a bank account or a phone number for a bank or wallet) and ask for transfers in the app; admins put waiting requests of one currency into a bank file (CSV for the bank's bulk payments), then mark them paid or failed with a reason; money in open requests cannot be paid out twice.
- Courier bonuses per city: peak hours every week (days and hours in city time) and bad weather (switched on for some hours or until switched off; the city's couriers get a push). Offers show the bonus; it is fixed when the courier takes the order and paid with the delivery.
- Road routes on the maps (OSRM): venue to customer on the customer's, courier's and admin's maps, and the courier's way to the venue or customer; straight lines when the router does not answer. Delivery is priced by the road route's length (and the courier paid by it), by a straight line when the router does not answer; the admin order page says which.
- Several API servers: uploads in an S3-compatible bucket, rate limits and live updates through Redis, one dispatcher at a time (Redis lock); each server falls back to its own memory if Redis is down.
- Venue staff: orders by tab, summary, open/closed, stop-list, accept/reject/ready/hand over/cancel, assign own courier, accept cash from own couriers, balance with Zarify.
- Admin: overview, order search, order details, cancel, assign or remove a courier; couriers (add, approve, block, cash limit, cash hand-in); venues (create a venue with its partner and owner, edit the venue card with photo upload, open/closed, delivery mode, minimum order, commission, staff, settlement payments and history); cities (add, edit, switch off; currency locked once a city has orders) with a delivery tariff per city (base price, included km, price per further km, free-delivery threshold, service fee, courier pay per delivery and per km) used by checkout and shown in the app; a Zarify courier's pay is fixed on the order when it is delivered and shown in their earnings; users (search, filter by role, block); promo codes; an audit log of every admin change.
- Settlement ledger written on delivery for all cash cases (platform courier, own courier, pickup).
- Demo data from the prototype in all 6 languages; demo accounts.
- Opening hours per weekday (with breaks and past-midnight intervals) enforced at checkout and in the venue list, in the venue's time zone.
- Partner web API: menu editing, hours, staff with roles (owner, manager, cashier), sales report, settlement history.
- Live updates over WebSocket (`/v1/live`): venues, customers, couriers and admins get a hint as soon as an order, cash or courier position changes, and screens refresh at once; polling stays as a slow fallback.
- Automatic dispatch for Zarify couriers: each order is offered to the best free online courier of the order's city who can carry its cash (the shortest travel time to the venue by road for their vehicle, preferring couriers inside the order's delivery zones, those an admin assigned to that zone, better-rated ones and those who skip fewer offers; long deliveries go to couriers on foot or bike only when nobody else is free), for 40 seconds; on skip or timeout it goes to the next one, and after 2 minutes round again. Venue couriers still pick from their venue's list.
- Push notifications through Expo: new orders for venue staff, offers and assignments for couriers, progress and cancellation for customers, in each user's language; tapping one opens the order.
- Scheduled orders wait in the venue's "Pre-orders" list and move to "New" (with a sound and a push) in time to cook and deliver: delivery estimate + 15 minutes before the chosen time, 30 minutes for pickup; venues can accept them earlier.
- Rate limits per IP (sign-in codes 5 per 15 minutes, code checks 20, everything else 600 a minute), shared by all servers through Redis, and at most 10 codes per phone a day.
- Menu add-ons: a dish sold by the piece can have groups of options, such as a size to pick or extras, each group with how many options the customer picks (at least, at most) and each option with an extra charge. Checkout checks the choice and adds the options' prices; the order keeps a copy of the options as chosen, so later menu changes leave it as it was. The demo menu has optional extras on plov and a sauce on shashlik.
- Venue sign-up: a restaurant or shop applies on the partner web (`/join`), fills in its details, cover and photos, documents (with expiry dates for the sanitary and halal certificates), legal and bank details and a menu of at least 3 items, and sends it; an admin checks each document and section, then approves it, sends it back with notes, or rejects it, and the owner gets a push. The venue stays hidden from customers until approved; every step is in the application's history. Venues created by admins go live as before. Once approved, owners send new copies of documents (a renewed certificate, a new ID) that are checked while the old ones stay in effect, so the venue stays live; documents expiring within 30 days or expired show on the partner web and app, and the owners get a push once per expiry date.
- Courier sign-up: customers apply in the app (name, vehicle), wait for review (and can withdraw), admins approve in the admin web and the courier gets a push.
- Chat: customer ↔ courier about an order (open while a courier is assigned, then read-only), and support chat for every user, answered from the admin web; live updates, pushes and unread counts.
- Favourite venues per user.
- Picture uploads for venues (JPEG, PNG, WebP up to 10 MB, type checked from the file itself; re-encoded on the server: turned upright, scaled to 1600 px at most, metadata such as GPS location removed), stored on the server's disk and served by the API.
- Calls between customer and courier without showing either number (Twilio rings the caller, then the other person, from one Zarify number), while a courier has the order; every call kept on the order; 3 calls per order per 5 minutes.
- Cash orders by the customer's record, per city: up to a limit for a new customer (no order received yet) or after a no-show (the courier could not reach them or they refused the order, or a pickup order was never collected), and closed after several no-shows; no-shows count 180 days or until an admin forgives them.
- 59 end-to-end API tests (two of them run two API servers on one database, Redis and a fake S3 bucket), 64 unit tests (54 shared, 4 API, 1 maps, 5 icons).

**Admin web (Next.js, `apps/web` → `/admin`)**
- Phone sign-in for admins; Russian, Farsi (right-to-left), Uzbek, Tajik, Turkish, English.
- Overview: today by currency, orders in progress, couriers online and awaiting review, open venues, cash held by Zarify couriers.
- Orders: filters by status and venue, search by number or customer, details with history, settlement and calls between customer and courier, cancel with reason, assign/change/remove courier.
- Couriers: add, edit, approve (once their documents are), block, customers' rating, offers skipped in 14 days, city (venue couriers take their venue's), delivery zone they work first, vehicle, cash limit in the city's currency, accept cash from Zarify couriers (and pay their earnings out of it); a page per courier with documents to approve or send back (or upload for them), what Zarify owes them, their payout details and open requests, payouts and recent deliveries with pay, bonus and tip.
- Courier payouts: requests waiting, in bank files and closed, by currency; pick requests and download a bank file; download it again, mark a whole file or single transfers paid, or failed with a reason.
- Venue applications: the ones waiting first (count in the menu), each with its photos and documents to accept or send back with a reason, its details, bank details and menu to mark fine or wrong, and approve, send back for changes or reject; approved venues with a new document to check are listed with them.
- Courier bonuses per city: peak hours (days, hours, amount, on/off) and bad weather (amount, for how long, end now).
- Venues: create (with a new or existing partner and an owner; the venue's point picked on the city's map, by dragging it or clicking the entrance, or typed as coordinates), venue card with photo, open/closed, delivery mode, minimum order, commission, staff, balance with Zarify, record payments, settlement history.
- Cities: add, edit, switch off; delivery tariff and courier pay per city; cash limit for new customers and after a no-show, and how many no-shows close cash.
- Delivery zones per city, drawn on the map: once a city has an active zone, only addresses inside a zone get deliveries (pickup still works; the app says so on the home screen); a zone can have its own tariff, else the city's; where zones overlap, the one higher in the list wins. Orders keep the tariff they were priced with, and the courier is paid by it.
- Live map per city: online couriers (free, on an order, no fresh position), venues, delivery orders in progress with their road from the venue (a dashed straight line when there is no route; red until a courier takes it); refreshes every 10 seconds.
- Partners: list with their venues, search, add, rename, change type and commission.
- Users: search by phone or name, filter by role, block; no-shows still limiting a customer's cash orders, and forgive them.
- Activity log: every change made by admins, with details.
- Promo codes: create, turn on/off.
- Support inbox: conversations with customers and couriers, unread counts, replies (text or photo) that reach the phone, saved reply templates inserted with one click; each conversation can be taken by an admin (whoever answers first takes it), handed over or released, and the inbox filters all / mine / unassigned.

**Partner web (Next.js, `apps/web` → `/partner`)**
- Same sign-in page; staff go to their venue, admins can open any venue. A link from it to `/join`, where a restaurant or shop signs up.
- A venue being checked opens on its application: what is left to fill in, uploads, the admin's notes, the history and the button to send it (the venue's point found by its address, then moved on the map or clicked where the entrance is); orders and the open switch come once it is approved. Approved venues keep a Documents page to send new copies, and a notice on every page when a document runs out.
- Live order board (new, preparing, ready), pre-orders with accept/reject, assign own courier, ready, hand over, "customer didn't come" for pickup orders, cancel, a call to the customer through Zarify (the venue does not see their number); new-order sound and count in the tab title; history.
- Menu: categories and items in 6 languages, price, weight, unit (piece or kg), photo (upload or link), emoji, order, stop-list; sizes and extras per dish (groups of options with how many to pick and an extra charge each, in 6 languages, with their own stop-list switch).
- Opening hours per day, several intervals, Friday prayer break, 24/7.
- Staff: add, change role, remove (owner only). Own couriers and their cash. Reports by day with commission and payout, best sellers, balance with Zarify and its entries.

**Mobile app (one Expo app for all roles; iOS, Android, web)**
- Opens the section for the user's role; couriers and venue staff can switch to ordering food and back.
- Customer add-ons: a dish with sizes or extras opens its card, with a single choice or check boxes per group and the price as chosen; the same dish with other options is another cart line; options show in the cart, the order and repeat orders (dropping choices no longer on the menu).
- Customer: favourite venues (♡ on cards and venue page, list in the profile) and favourite dishes (♡ on a dish's card; a Dishes tab in favourites, each dish opening its card at its venue, marked when the venue is closed or the dish is out of stock), become a courier (application), home, search, venue menu, cart, checkout (cash, change, tip, promo, delivery or pickup, time slot; the cash limit for a new customer or after a no-show, or that cash is closed), sign-in, address on an OpenStreetMap map (drag the pin or tap where you are, the street fills in; search by street or place), order tracking with the venue, the address and the courier on a map, a call to the courier through Zarify, cancel, rating, repeat, orders, profile.
- Courier: documents to photograph and their review, online switch, running bonuses, offers (with a countdown and "skip" for offers made to them alone, and the bonus), active order (the road to the venue and on to the customer on a map, call through Zarify without seeing the number, route, cash and change, delivered or problem), cash to hand in, earnings with bonuses, what Zarify owes, payout details, payout requests (ask, withdraw while waiting, see why one failed) and payouts, profile (with the delivery zone an admin assigned them).
- Customer profile: "Add your venue" opens the sign-up page on the partner web (`EXPO_PUBLIC_WEB_URL`). Venue staff of a venue still being checked see where its application stands, with a link to it on the web.
- Partner: orders by tab with a chime, vibration and banner for new orders, accept/reject, assign own courier, ready, hand over, "customer didn't come" for pickup orders, cancel, a call to the customer through Zarify; stop-list; own couriers and cash; today's figures and settlement; switch venue.
- Chat with the courier or customer on an order; support screen with answers to common questions and a chat with support (all roles); photos from the camera or gallery in any chat (scaled to 1600 px and re-encoded as JPEG on the phone before upload), also from support on the web.
- Russian, Farsi (right-to-left, no restart), Uzbek, Tajik, Turkish, English.

**Languages**
- Russian (the source text and the fallback), Farsi (right-to-left, Persian digits), Uzbek (Latin), Tajik (Cyrillic), Turkish and English, everywhere: the phone app for all roles, the admin and venue web, push notifications, API error messages, address lookups (Yandex answers Tajik readers in Russian: it has no Tajik), the demo catalog, the app's name (iOS and Android) and its iOS permission prompts.
- Static checks (`packages/i18n-check`, 34 tests in `pnpm test`): every text in every language with the same placeholders; no letters of another script or of a neighbouring language (e.g. Uzbek o‘/g‘ in Turkish, Russian щ/ы in Tajik); no text left as a copy of the Russian or English; every API error code, push text and admin audit action translated; money in every currency shown in the language; the demo catalog complete; no hardcoded text in the apps' source; no emoji or symbol characters standing in for icons, in the code or the dictionaries, and no icon bundled that nothing uses.
- End-to-end translation coverage (`e2e/`, Playwright, also on CI): 77 screens (37 in the phone app for customers, couriers and venue staff, 40 in the web panel) × 6 languages = 462 checks, each opening the screen with real data and failing on any text out of its language or any request the API rejects; prints a coverage table.

## Left

**Server**
- Sign-in codes: a Prelude account (key, Telegram/WhatsApp/Viber/SMS allowed for the launch countries, message template in each language), the sender name "ZarifyFood" registered for SMS in Uzbekistan (Ucell), Turkey and Afghanistan (MTN), about 2–3 weeks each; Prelude's delivery webhooks are not handled. Russia: an SMS provider (a Russian SMS company needs a Russian legal entity).
- Masked calls: a Twilio account, its keys and a number that can call the launch countries (`CALLS_FROM`), or a local provider instead; until then production runs with calls off and couriers and venues see the number.
- Card payments (provider not chosen). Until then a customer whose cash is closed after no-shows can only order once support forgives them, and the demo cities have no cash limit for new customers (each city sets its own).
- Courier transfers go out through a bank file an admin uploads to the bank by hand: no bank or payout provider is connected. A geocoder cache and Nominatim's spacing shared between servers. Production needs its own OSRM server (the public demo allows light use only).

**Mobile**
- Maps: production needs a paid or own OSM tile server and Nominatim (the public ones allow light use only), and for Yandex a commercial licence: its free terms forbid real-time courier tracking and storing geocoder results. Check that the Yandex JS key's referrer restriction works in the phones' map web view. Yandex zone names on hover (like Leaflet's) and clicks that move a point were written from Yandex's documentation and not tried on a live Yandex map (no key here).
- Testing on real iOS/Android devices and EAS builds (only the web build was tested here; background location, camera and push need a device). Push notifications need `eas init` (an EAS project id in `app.json`) and, for Android, Firebase credentials in EAS.

**Content and launch**
- Native-speaker review of the Uzbek, Farsi, Tajik and Turkish texts and demo menus (written without one; the checks prove every text is there and in the right language, not that it reads well).
- Real venues, menus and photos; production hosting, monitoring, backups; store listings.

**Open questions**
- SMS provider for Russia, if Russia is in the launch; card payment provider.
- Which cities and currencies at launch.
- How far ahead customers can schedule orders.
