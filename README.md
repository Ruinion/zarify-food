# Zarify Food

Food & grocery delivery platform: one mobile app (iOS/Android) with a section per role (customer, courier, partner), partner and admin web, NestJS API.

- `apps/api`: NestJS API (see its README for setup and demo accounts)
- `apps/mobile`: Expo app for all roles
- `apps/web`: Next.js web: `/admin` for Zarify operators, `/partner` for venues
- `packages/shared`: order rules, pricing, settlement, currencies, i18n helpers
- `packages/maps`: map engines behind one interface (Leaflet for OpenStreetMap tiles, Yandex Maps JS API v3), used by the admin web and the app
- `packages/app-kit`: shared React Native components, theme and API client

See [docs/PLAN.md](docs/PLAN.md).

```bash
pnpm install
pnpm test
```
