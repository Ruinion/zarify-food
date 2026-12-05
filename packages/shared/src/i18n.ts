export const LOCALES = ["ru", "fa", "uz", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";

export const LOCALE_NAMES: Record<Locale, string> = {
  ru: "Русский",
  fa: "فارسی",
  uz: "O'zbekcha",
  en: "English",
};

export function isRtl(locale: Locale): boolean {
  return locale === "fa";
}

/** Text stored per locale (menu names, descriptions, categories). Russian is required as fallback. */
export type LocalizedText = { ru: string } & Partial<Record<Exclude<Locale, "ru">, string>>;

export function localize(text: LocalizedText, locale: Locale): string {
  return text[locale] ?? text.ru;
}
