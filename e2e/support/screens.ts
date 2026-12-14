import { expect, type BrowserContext, type Page, test } from "@playwright/test";
import { LOCALES, type Locale } from "@zarify/shared";
import { API } from "./env";
import { fixtures, type Fixtures } from "./fixtures";
import { dictText, untranslated } from "./texts";

export interface Screen<Role extends string> {
  /** Shown in the report: one row per screen, one column per language. */
  name: string;
  role: Role;
  path: (f: Fixtures) => string;
  /** A dictionary key whose text the screen shows once it is ready. */
  shows: string;
  /** Steps after opening `path`, e.g. to open a form; `t` gives a text of the page's language. */
  act?: (page: Page, t: (key: string) => string, locale: Locale) => Promise<void>;
}

/** Keep the browser off the internet: pictures and map tiles from elsewhere are not needed to read a screen. */
export async function offline(context: BrowserContext) {
  await context.route((url) => url.hostname !== "localhost" && url.hostname !== "127.0.0.1", (route) => route.abort());
}

/**
 * One test per screen and language: open the screen as `role`, wait for it to show `shows`, then check that
 * no text on it is out of its language, and that it threw no error.
 */
export function screenTests<Role extends string>(app: "phone" | "web", screens: Screen<Role>[], signIn: (context: BrowserContext, role: Role, locale: Locale, f: Fixtures) => Promise<void>, failures: (locale: Locale) => string[]) {
  for (const locale of LOCALES)
    test.describe(locale, () => {
      for (const s of screens)
        test(`${s.name} [${locale}]`, async ({ page, context }) => {
          const f = fixtures();
          const t = (key: string) => dictText(app, locale, key);
          const errors: string[] = [];
          page.on("pageerror", (e) => errors.push(e.message));
          page.on("console", (m) => /i18next|missingKey/i.test(m.text()) && errors.push(m.text()));
          // A request the API rejects as malformed (e.g. a language it does not know) or fails on is a bug too.
          const answers: Promise<void>[] = [];
          page.on("response", (r) => {
            if (!r.url().startsWith(API)) return;
            const where = `${r.request().method()} ${r.url().slice(API.length)}`;
            if (r.status() >= 500) errors.push(`${r.status()} from ${where}`);
            else if (r.status() === 400)
              answers.push(
                r.json().then(
                  (b: { code?: string; issues?: unknown }) => void (b.code === "validation_error" && errors.push(`API rejected ${where}: ${JSON.stringify(b.issues)}`)),
                  () => undefined,
                ),
              );
          });
          await offline(context);
          await signIn(context, s.role, locale, f);
          await page.goto(s.path(f));
          await s.act?.(page, t, locale);
          await expect(page.getByText(t(s.shows)).filter({ visible: true }).first()).toBeVisible();
          await page.waitForLoadState("networkidle").catch(() => undefined);
          // A screen that failed to load would pass the checks with its error message alone.
          for (const message of failures(locale)) await expect(page.getByText(message, { exact: true }).filter({ visible: true })).toHaveCount(0);
          const data = [...f.people, f.address.street, ...f.cities.flatMap((c) => [c.id, c.timezone, c.name[locale]!])];
          expect(await untranslated(page, locale, data)).toEqual([]);
          await Promise.all(answers);
          expect(errors).toEqual([]);
        });
    });
}

/**
 * A phone number of its own for each language and purpose, so that the languages' sign-in tests do not share
 * a code (one code a minute per phone, five tries per code). `base` is the number without its last digit.
 */
export const phoneFor = (base: string, locale: Locale) => `${base}${LOCALES.indexOf(locale)}`;
