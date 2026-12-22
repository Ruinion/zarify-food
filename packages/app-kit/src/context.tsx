import { COLORS, formatMoney, intlTag, isRtl, type CurrencyCode, type Locale, RADIUS, THEMES, type ThemeName } from "@zarify/shared";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/** Texts the shared components show, in the app's language (the kit has no dictionary of its own). */
export type KitLabels = { close: string; back: string; retry: string; error: string; clear: string };
type KitValue = { theme: ThemeName; locale: Locale; labels: KitLabels };
const KitContext = createContext<KitValue>({ theme: "registan", locale: "ru", labels: { close: "Close", back: "Back", retry: "Retry", error: "Something went wrong", clear: "Clear" } });

/** Each app passes its current theme, language and the kit's texts; the shared components read them from here. */
export function KitProvider({ theme, locale, labels, children }: KitValue & { children: ReactNode }) {
  const value = useMemo(() => ({ theme, locale, labels }), [theme, locale, labels]);
  return <KitContext.Provider value={value}>{children}</KitContext.Provider>;
}

export function useKitLabels() {
  return useContext(KitContext).labels;
}

export function useTheme() {
  const { theme } = useContext(KitContext);
  return { ...COLORS, ...THEMES[theme], radius: RADIUS, name: theme };
}
export type Theme = ReturnType<typeof useTheme>;

/**
 * Layout direction. `start` is set explicitly because textAlign "auto" follows each text's own
 * script on web and the system language on phones, not the in-app language.
 */
export function useDir() {
  const { locale } = useContext(KitContext);
  const rtl = isRtl(locale);
  return { rtl, start: (rtl ? "right" : "left") as "right" | "left", locale };
}

/** Intl locale tag for dates and numbers (Uzbek in Latin script; Farsi gets Persian digits). */
export const intlLocale = intlTag;

/** Money in the current UI language. */
export function useMoney() {
  const { locale } = useContext(KitContext);
  return (minor: number, currency: CurrencyCode) => formatMoney(minor, currency, locale);
}

/** Plain numbers (ratings, counts) in the current UI language. */
export function useNum() {
  const { locale } = useContext(KitContext);
  const intl = intlLocale(locale);
  return (n: number, digits = 0) => n.toLocaleString(intl, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
