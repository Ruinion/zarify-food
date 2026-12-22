# End-to-end tests

Two suites in a real browser, run together by `test:e2e`: the translation coverage and, after it, the
[journeys](#journeys) of each role.

## Translation coverage

Opens every screen of the phone app (customer, courier, venue staff) and of the web panel (admin, venue) in
every language, in a real browser, and fails if any text on it is not in that language: a dictionary key
instead of text, an unfilled `{{placeholder}}`, letters of another script or of a neighbouring language,
text from another language's dictionary or demo menu, an English word on a Russian, Tajik or Farsi page,
a wrong `<html lang>` or `dir`, an error in the page, or a request the API rejects as malformed (such as a
language it does not accept).

```bash
pnpm --filter @zarify/e2e exec playwright install chromium   # once
pnpm --filter @zarify/e2e test:e2e
```

The run starts its own servers: the API on port 3100 (with its own database, `zarify_e2e` by default),
the web panel on 3101 and the phone app's web build on 3102. The phone server also stands in for map tiles
and address lookups, so the browser never leaves `localhost`. Building the web panel and the phone app takes
a few minutes; servers that are already listening are reused (except on CI), and `E2E_REUSE_BUILD=1` skips
the builds when their output is already in `e2e/.cache` and `apps/web/.next-e2e`.

- `DATABASE_URL` must name a database ending in `_e2e`; the API refuses any other. Migrations are applied,
  the demo catalog is seeded, and `tests/fixtures.setup.ts` adds orders, chats and a courier application
  through the API. Nothing is dropped, so runs can share the database; drop it yourself for a clean start.
- `E2E_API_PORT`, `E2E_WEB_PORT`, `E2E_PHONE_PORT` change the ports.

At the end the run prints a table of screens × languages and writes it to `e2e/.cache/translation-coverage.md`
(the HTML report is in `e2e/.cache/report`).

Adding a screen: add a line to `tests/phone.spec.ts` or `tests/web.spec.ts` with its path, the role that
opens it and a dictionary key whose text shows once it has loaded. Static checks that need no browser
(every key in every language, placeholders, API error codes, push texts, the demo catalog, hardcoded text in
the source) are in `packages/i18n-check` and run with `pnpm test`.

## Journeys

`tests/journeys` acts as people of every role do, through the real screens: a customer orders, the venue cooks, a
courier delivers and hands the cash in, an admin steps in; couriers and venues apply and are approved. Each test
makes its own people and venues, so they run side by side and again on the same database.

```bash
pnpm --filter @zarify/e2e exec playwright test --project=journeys --no-deps
```

`--no-deps` skips the translation checks. A page error or a 5xx answer during a journey fails it. Only
`delivery.spec.ts` may have a Shaeen Adolt courier online: orders go to the best free courier of the city.

`known-defects.spec.ts` holds the defects of [docs/QA-FINDINGS.md](../docs/QA-FINDINGS.md). Each states the correct behaviour.
An open one (`knownDefect`) passes while the defect is open and fails once it is fixed; `QA_STRICT=1` runs them as ordinary tests.
