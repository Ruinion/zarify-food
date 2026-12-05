import { COLORS, formatMoney, RADIUS, THEMES, type CurrencyCode } from "@zarify/shared";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/state";

export function useTheme() {
  const name = useSettings((s) => s.theme);
  return { ...COLORS, ...THEMES[name], radius: RADIUS, name };
}
export type Theme = ReturnType<typeof useTheme>;

/** Money in the current UI language (Farsi gets Persian digits via Intl). */
export function useMoney() {
  const { locale } = useT();
  const intl = locale === "uz" ? "uz-Latn" : locale;
  return (minor: number, currency: CurrencyCode) => formatMoney(minor, currency, intl);
}
