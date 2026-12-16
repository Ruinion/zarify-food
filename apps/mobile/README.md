# Shaeen Adolt — mobile app

One Expo (React Native) app for every role. Runs on iOS, Android and web. After sign-in it opens the section for the user's role:

- **Customer** (`src/app/`, guests too): browse restaurants and shops, build a cart, check out with cash, track the order.
- **Courier** (`src/app/courier/`): go online, take orders, venue → customer steps, cash to collect and change, problem reports, cash to hand in, earnings.
- **Partner** (`src/app/partner/`, venue staff): open/closed switch, orders by tab (new, cooking or packing for shops, ready, history) with counters and a vibration and banner on new orders, accept or reject with reason, assign the venue's own courier, ready, hand over pickup orders, cancel with reason; stop-list; own couriers and cash they hand in; today's figures, rating and settlement with Shaeen Adolt; switch between venues.

Couriers and venue staff can switch to ordering food from their profile ("Order food for yourself") and back ("Courier mode" / "Venue mode").

Languages: Russian, Farsi (right-to-left), Uzbek, Tajik, Turkish and English. Currencies come from the city (RUB, USD, UZS, AFN, TJS, TRY); checkout offers tips and "change from" notes that fit the currency.

## Run

Start the API first (see `apps/api/README.md`). Then:

```bash
cp .env.example .env
```

Set `EXPO_PUBLIC_API_URL` in `.env`:

- iOS simulator and web: `http://localhost:3000/v1`
- Android emulator: `http://10.0.2.2:3000/v1`
- Physical phone: `http://<your computer's LAN IP>:3000/v1`

```bash
pnpm --filter @zarify/mobile start
```

The dev sign-in code is `1234` (`OTP_DEV_CODE` in the API). Demo courier: `+998 22 222 22 22` (platform courier) or `+998 44 444 44 44` (courier of Kyzyl Chaikhana). Demo venue staff: `+998 33 333 33 33` (Platan, and Kyzyl Chaikhana which delivers with its own courier).

If Expo's online services can't be reached, prefix Expo commands with `EXPO_OFFLINE=1`. To add a native package, use `npx expo install <package>` so its version matches the SDK.

## Checks

```bash
pnpm --filter @zarify/mobile typecheck
```

```bash
pnpm --filter @zarify/mobile export:web
```

## Layout

- `src/app/`: screens (expo-router). Customer tabs: home, search, cart, orders, profile; also store, checkout, login, address and order tracking.
- `src/app/courier/`: courier tabs (work, cash, earnings, profile) and the active order screen.
- `src/app/partner/`: venue tabs (orders, stop-list, couriers for own-delivery venues, venue).
- `src/i18n/`: translations. `ru.ts` defines the keys; each role section has its own folder (`courier/`, `partner/`), loaded under its key. The `uz` and `fa` texts are drafts that need review by native speakers.
- `src/lib/`: API client, state (settings, auth, cart), helpers.
- `src/ui/`: app components (store cards, cart parts, language and theme pickers). Generic components, theme and API client are in `packages/app-kit`.
- Icons: `Icon` from `packages/app-kit` (Phosphor, from `packages/icons`), in the theme's colour and mirrored in Farsi where they point somewhere. Lists (`Li`), buttons (`Btn`, `Chip`, `Opt`), hints and empty screens take an icon name.

Right-to-left: Farsi sets `direction: rtl` on the root view, so switching languages needs no restart. Use `start`/`end` rather than `left`/`right` in styles.

## Not done yet

- Map picker for the address (OpenStreetMap / MapLibre). For now: typed address, current location, and demo landmarks.
- Live order updates over WebSocket (screens poll every 5 seconds) and push notifications.
- Partner: new-order alert is a vibration and banner while the app is open (no sound or push yet); no menu editing or stats charts (planned for partner web).
- Courier: location is shared only while the app is open (no background location yet); offers have no countdown or skip yet.
- Card payments (cash only).
- Menu texts in languages other than Russian (the seed data has Russian only).
