export const LOCALES = ["ru", "fa", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";

export function isRtl(locale: Locale): boolean {
  return locale === "fa";
}
