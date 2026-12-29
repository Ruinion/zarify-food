# Shaeen Adolt

Food & grocery delivery platform: one mobile app (iOS/Android) with a section per role (customer, courier, partner), partner and admin web, NestJS API.

- `apps/api`: NestJS API (see its README for setup and demo accounts)
- `apps/mobile`: Expo app for all roles
- `apps/web`: Next.js web: `/admin` for Shaeen Adolt operators, `/partner` for venues
- `packages/shared`: order rules, pricing, settlement, currencies, i18n helpers
- `packages/maps`: map engines behind one interface (Leaflet for OpenStreetMap tiles, Yandex Maps JS API v3), used by the admin web and the app
- `packages/app-kit`: shared React Native components, theme and API client
- `packages/icons`: the apps' icons (Phosphor, MIT), for React Native, the web and map markers
- `packages/i18n-check`: static translation checks (run with `pnpm test`)
- `e2e`: every screen in every language, and the journeys of every role, in a real browser (see its README)
- `docs/QA-FINDINGS.md`: defects found by testing (none open now) and how each was fixed
- `docs/DESIGN-AUDIT.md`: design problems found on every screen, and what was changed

See [docs/PLAN.md](docs/PLAN.md). Production on Selectel: [docs/DEPLOY.md](docs/DEPLOY.md). Google Play: [docs/GOOGLE_PLAY.md](docs/GOOGLE_PLAY.md). App Store: [docs/APP_STORE.md](docs/APP_STORE.md).

The apps speak Russian, Farsi, Uzbek, Tajik, Turkish and English.

```bash
pnpm install
pnpm test
pnpm --filter @zarify/e2e test:e2e
```
