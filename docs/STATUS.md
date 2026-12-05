# Status

Updated 2026-12-05. See [PLAN.md](PLAN.md) for the full plan.

## Done

**Foundation**
- Monorepo (pnpm + Turborepo), CI on GitHub Actions (Postgres service, typecheck, tests).
- `packages/shared`: order state machine, pricing and delivery fee, cash rules (change, courier cash limit), settlement ledger, currencies (RUB, USD, UZS, AFN), 4 languages, theme.
- `packages/app-kit`: shared React Native components, theme, API client, storage.

**API (NestJS + Prisma + PostgreSQL)**
- Phone sign-in with SMS code (test code in development; no real SMS provider yet).
- Catalog: cities, venues with ETA and delivery fee, menus, promo codes, saved addresses; search in any of the 4 languages.
- Orders: quote and create (cash; card returns "not available yet"), full status flow for delivery and pickup, cancel rules, rating.
- Couriers: online/offline, location, offers, accept, arrived, picked up, delivered, failed; cash limit; cash summary; earnings.
- Venue staff: orders by tab, summary, open/closed, stop-list, accept/reject/ready/hand over/cancel, assign own courier, accept cash from own couriers, balance with Zarify.
- Admin: confirm cash from platform couriers (no admin UI yet).
- Settlement ledger written on delivery for all cash cases (platform courier, own courier, pickup).
- Demo data from the prototype in Russian, English, Uzbek and Farsi; demo accounts.
- 10 end-to-end API tests, 22 unit tests.

**Mobile app (one Expo app for all roles; iOS, Android, web)**
- Opens the section for the user's role; couriers and venue staff can switch to ordering food and back.
- Customer: home, search, venue menu, cart, checkout (cash, change, tip, promo, delivery or pickup, time slot), sign-in, address, order tracking, cancel, rating, repeat, orders, profile.
- Courier: online switch, offers, active order (venue → customer, call, route, cash and change, delivered or problem), cash to hand in, earnings, profile.
- Partner: orders by tab with alert, accept/reject, assign own courier, ready, hand over, cancel; stop-list; own couriers and cash; today's figures and settlement; switch venue.
- Russian, Farsi (right-to-left, no restart), Uzbek, English.

## Left

**Next**
- Partner web (Next.js): menu editing (items, prices, photos, categories), opening hours, staff, own couriers, reports and payouts.
- Admin web (Next.js): venues and partners, couriers (sign-up approval, cash limits, cash hand-ins), cities and tariffs, all orders and manual reassign, promo codes, finance and settlement.

**Server**
- Realtime updates over WebSocket (screens poll every 5 s now).
- Push notifications (new order for venues, offers for couriers, status for customers).
- Automatic courier dispatch (offer to the nearest courier with a countdown, then the next); now couriers pick from a list.
- Opening hours check at checkout (hours are stored, not enforced); scheduled orders released on time.
- Real SMS provider; rate limits per IP.
- Card payments (provider not chosen).
- Courier sign-up and approval flow; courier pay rules (now a fixed amount per delivery).
- Chat (customer ↔ courier, support).

**Mobile**
- OpenStreetMap map: address picker with reverse geocoding, courier on the map, routes (MapLibre; needs a tile provider and self-hosted geocoding).
- Background location for couriers; offer countdown and "skip".
- Sound for new venue orders.
- Favourites, support/FAQ screens.
- Testing on real iOS/Android devices and EAS builds (only the web build was tested here).

**Content and launch**
- Native-speaker review of Uzbek and Farsi texts.
- Real venues, menus and photos; production hosting, monitoring, backups; store listings.

**Open questions**
- SMS provider; card payment provider.
- Which cities and currencies at launch.
- How far ahead customers can schedule orders.
