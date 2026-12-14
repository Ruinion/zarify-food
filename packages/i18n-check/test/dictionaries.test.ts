import { describe, expect, it } from "vitest";
import { CURRENCIES, type CurrencyCode, formatDate, formatMoney, intlTag, LOCALE_NAMES, LOCALES } from "@zarify/shared";
import { dictProblems, textProblems } from "../src/rules";
import { loadDicts, localeFiles } from "./helpers";

/** Every dictionary of the apps: one file per language in each folder. */
const FOLDERS = {
  "phone app": "apps/mobile/src/i18n",
  "phone app, courier": "apps/mobile/src/i18n/courier",
  "phone app, venue staff": "apps/mobile/src/i18n/partner",
  "web admin and venue panel": "apps/web/src/i18n",
  "web venue panel": "apps/web/src/i18n/partner",
};

describe("dictionaries", () => {
  it.each(Object.entries(FOLDERS))("%s has a file for every language and no other", (_, dir) => {
    expect(localeFiles(dir)).toEqual([...LOCALES].sort());
  });

  it.each(Object.entries(FOLDERS))("%s is translated in full", async (_, dir) => {
    expect(dictProblems(await loadDicts(dir))).toEqual([]);
  });
});

describe("languages", () => {
  it("are named in their own language and script", () => {
    for (const l of LOCALES) expect([l, textProblems(l, LOCALE_NAMES[l])]).toEqual([l, []]);
    expect(new Set(Object.values(LOCALE_NAMES)).size).toBe(LOCALES.length);
  });

  it("have dates and numbers formatted in the language", () => {
    const date = new Date(Date.UTC(2026, 11, 9, 16, 28));
    for (const l of LOCALES) {
      const tag = intlTag(l);
      expect(Intl.DateTimeFormat.supportedLocalesOf(tag)).toEqual([tag]);
      const day = formatDate(date, l, { time: false, utc: true });
      expect([l, day, textProblems(l, day)]).toEqual([l, day, []]);
      expect(day).toMatch(/\p{L}{3}/u);
    }
    expect(formatDate(date, "uz", { utc: true })).toBe("9-dekabr, 16:28");
    expect(formatDate(date, "tg", { utc: true })).toBe("9 декабр, 16:28");
    expect(formatDate(date, "tg", { date: false, utc: true })).toBe("16:28");
    expect(formatDate(date, "ru", { utc: true })).toBe("9 дек., 16:28");
    for (const l of ["uz", "tg"] as const) expect(new Intl.NumberFormat(intlTag(l)).format(1234.5)).toBe("1\u00a0234,5");
  });

  it("show money in the language", () => {
    for (const code of Object.keys(CURRENCIES) as CurrencyCode[])
      for (const l of LOCALES) {
        const text = formatMoney(123456789, code, l);
        expect([code, l, text, textProblems(l, text)]).toEqual([code, l, text, []]);
      }
  });
});
