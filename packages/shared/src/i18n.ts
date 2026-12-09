/** UI languages. Russian is the source text and the fallback. */
export const LOCALES = ["ru", "fa", "uz", "tg", "tr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";

export const LOCALE_NAMES: Record<Locale, string> = {
  ru: "Русский",
  fa: "فارسی",
  uz: "O'zbekcha",
  tg: "Тоҷикӣ",
  tr: "Türkçe",
  en: "English",
};

export function isRtl(locale: Locale): boolean {
  return locale === "fa";
}

/**
 * BCP 47 tag for Intl numbers, and for dates in the languages `formatDate` leaves to Intl.
 * Farsi gets Persian digits. Uzbek and Tajik write numbers the Russian way ("1 234,5"), and
 * browsers often lack their locale data and would print English "1,234.5", so they borrow Russian rules.
 */
export function intlTag(locale: Locale): string {
  return locale === "fa" ? "fa-IR" : locale === "uz" || locale === "tg" ? "ru" : locale;
}

/** Text stored per locale (menu names, descriptions, categories). Russian is required as fallback. */
export type LocalizedText = { ru: string } & Partial<Record<Exclude<Locale, "ru">, string>>;

export function localize(text: LocalizedText, locale: Locale): string {
  return text[locale] || text.ru;
}

/**
 * Month names for languages whose month names browsers and phones often lack
 * (Chromium ships no Tajik data and prints "M12" for Uzbek short months).
 */
const MONTHS: Partial<Record<Locale, readonly string[]>> = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  tg: ["январ", "феврал", "март", "апрел", "май", "июн", "июл", "август", "сентябр", "октябр", "ноябр", "декабр"],
};

export type DateParts = {
  /** Show day and month. Default true. */
  date?: boolean;
  /** Show hours and minutes. Default true. */
  time?: boolean;
  /** Read the clock in UTC instead of the device's time zone. */
  utc?: boolean;
};

/** "9 дек., 16:28", "9-dekabr, 16:28", "9 декабр, 16:28", "۱۸ آذر، ۱۶:۲۸"; date or time alone with `parts`. */
export function formatDate(value: Date | string | number, locale: Locale, parts: DateParts = {}): string {
  const d = new Date(value);
  const { date = true, time = true, utc = false } = parts;
  const months = MONTHS[locale];
  if (!months) {
    return d.toLocaleString(intlTag(locale), {
      ...(date ? { day: "numeric", month: "short" } : {}),
      ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
      ...(utc ? { timeZone: "UTC" } : {}),
    });
  }
  const day = utc ? d.getUTCDate() : d.getDate();
  const month = months[utc ? d.getUTCMonth() : d.getMonth()];
  const pad = (n: number) => String(n).padStart(2, "0");
  const clock = `${pad(utc ? d.getUTCHours() : d.getHours())}:${pad(utc ? d.getUTCMinutes() : d.getMinutes())}`;
  const dayMonth = locale === "uz" ? `${day}-${month}` : `${day} ${month}`;
  return [date && dayMonth, time && clock].filter(Boolean).join(", ");
}
