# @zarify/web

Next.js web app. One app with a section per role, like the mobile app:

- `/admin`: platform operators (overview, orders, couriers, venues, promo codes).
- `/partner`: venue owners and managers (planned).

All pages are client components that call the API from the browser, so the API needs CORS (enabled).

## Run locally

Start the API first (see `apps/api/README.md`), then:

```bash
cp .env.example .env.local   # NEXT_PUBLIC_API_URL, default http://localhost:3000/v1
pnpm --filter @zarify/web dev  # http://localhost:3001
```

Sign in as the demo admin `+998111111111` with the development code `1234`.

## Languages

Russian, English, Uzbek and Farsi in `src/i18n/` (Uzbek and Farsi are drafts for native review).
Farsi sets `dir="rtl"` on `<html>`; styles use logical CSS properties (`margin-inline-start`,
`inset-inline-end`…) so the layout mirrors without extra rules. Numbers, money and dates go
through `Intl` (Persian digits in Farsi).
