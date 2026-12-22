import { getLocales } from "expo-localization";
import i18next from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { DEFAULT_LOCALE, isRtl, LOCALES, type Locale, localize, type LocalizedText } from "@zarify/shared";
import en from "../i18n/en";
import fa from "../i18n/fa";
import ru from "../i18n/ru";
import tg from "../i18n/tg";
import tr from "../i18n/tr";
import uz from "../i18n/uz";
import courierEn from "../i18n/courier/en";
import courierFa from "../i18n/courier/fa";
import courierRu from "../i18n/courier/ru";
import courierTg from "../i18n/courier/tg";
import courierTr from "../i18n/courier/tr";
import courierUz from "../i18n/courier/uz";
import partnerEn from "../i18n/partner/en";
import partnerFa from "../i18n/partner/fa";
import partnerRu from "../i18n/partner/ru";
import partnerTg from "../i18n/partner/tg";
import partnerTr from "../i18n/partner/tr";
import partnerUz from "../i18n/partner/uz";

/** Every language's texts; each role's section is under its key (e.g. `courier.work.online`). */
export const DICTS = {
  ru: { ...ru, courier: courierRu, partner: partnerRu },
  fa: { ...fa, courier: courierFa, partner: partnerFa },
  uz: { ...uz, courier: courierUz, partner: partnerUz },
  tg: { ...tg, courier: courierTg, partner: partnerTg },
  tr: { ...tr, courier: courierTr, partner: partnerTr },
  en: { ...en, courier: courierEn, partner: partnerEn },
} satisfies Record<Locale, unknown>;

export function deviceLocale(): Locale {
  const code = getLocales()[0]?.languageCode ?? "";
  // Dari speakers often have "prs": Persian script, so Farsi.
  const mapped = code === "prs" ? "fa" : code;
  return (LOCALES as readonly string[]).includes(mapped) ? (mapped as Locale) : DEFAULT_LOCALE;
}

void i18next.use(initReactI18next).init({
  resources: Object.fromEntries(LOCALES.map((l) => [l, { translation: DICTS[l] }])),
  lng: DEFAULT_LOCALE,
  fallbackLng: "ru",
  interpolation: { escapeValue: false },
  returnNull: false,
});

export { i18next };

/** Translation hook plus helpers for API data (localized JSON) and layout direction. */
export function useT() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language as Locale) ?? DEFAULT_LOCALE;
  return {
    t,
    locale,
    rtl: isRtl(locale),
    /** Between the items of a list in one line: Farsi has its own comma. */
    sep: isRtl(locale) ? "، " : ", ",
    /** Text alignment for the start of a line. Set explicitly: "auto" follows each text's own script on web and the system language on phones. */
    start: (isRtl(locale) ? "right" : "left") as "right" | "left",
    /** Pick the current language from a `{ ru, fa?, uz?, tg?, tr?, en? }` value coming from the API. */
    tr: (v: LocalizedText | string | null | undefined) => (v == null ? "" : typeof v === "string" ? v : localize(v, locale)),
  };
}

/** A phone number or a code inside a sentence: keeps its own left-to-right order in Farsi ("+998…", not "998…+"). */
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** Translate an API error code, falling back to a generic message. */
export function errorText(t: (k: string) => string, code: string | undefined): string {
  if (!code) return t("errors.generic");
  const key = `errors.${code}`;
  const s = t(key);
  return s === key ? t("errors.generic") : s;
}
