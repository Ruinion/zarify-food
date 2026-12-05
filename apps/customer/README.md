# Zarify Food — customer app

Expo (React Native) app for customers: browse restaurants and shops, build a cart, check out with cash, and track the order. Runs on iOS, Android and web.

Languages: Russian, Farsi (right-to-left), Uzbek and English. Currencies come from the city (RUB, USD, UZS, AFN).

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
pnpm --filter @zarify/customer start
```

The dev sign-in code is `1234` (`OTP_DEV_CODE` in the API).

If Expo's online services can't be reached, prefix Expo commands with `EXPO_OFFLINE=1`. To add a native package, use `npx expo install <package>` so its version matches the SDK.

## Checks

```bash
pnpm --filter @zarify/customer typecheck
```

```bash
pnpm --filter @zarify/customer export:web
```

## Layout

- `src/app/`: screens (expo-router). Tabs: home, search, cart, orders, profile. Also store, checkout, login, address and order tracking.
- `src/i18n/`: translations. `ru.ts` defines the keys; the `uz` and `fa` texts are drafts that need review by native speakers.
- `src/lib/`: API client, state (settings, auth, cart), helpers.
- `src/ui/`: theme hooks and shared components.

Right-to-left: Farsi sets `direction: rtl` on the root view, so switching languages needs no restart. Use `start`/`end` rather than `left`/`right` in styles.

## Not done yet

- Map picker for the address (OpenStreetMap / MapLibre). For now: typed address, current location, and demo landmarks.
- Live order updates over WebSocket (the tracking screen polls every 5 seconds) and push notifications.
- Card payments (cash only).
- Menu texts in languages other than Russian (the seed data has Russian only).
