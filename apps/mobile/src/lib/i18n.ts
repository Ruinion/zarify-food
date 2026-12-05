import { getLocales } from "expo-localization";
import i18next from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { DEFAULT_LOCALE, isRtl, LOCALES, type Locale, localize, type LocalizedText } from "@zarify/shared";
import en from "../i18n/en";
import fa from "../i18n/fa";
import ru from "../i18n/ru";
import uz from "../i18n/uz";
import courierEn from "../i18n/courier/en";
import courierFa from "../i18n/courier/fa";
import courierRu from "../i18n/courier/ru";
import courierUz from "../i18n/courier/uz";
import partnerEn from "../i18n/partner/en";
import partnerFa from "../i18n/partner/fa";
import partnerRu from "../i18n/partner/ru";
import partnerUz from "../i18n/partner/uz";

export function deviceLocale(): Locale {
  const code = getLocales()[0]?.languageCode ?? "";
  // Dari/Tajik speakers often have "prs"/"tg"; treat Persian-script variants as Farsi.
  const mapped = code === "prs" ? "fa" : code;
  return (LOCALES as readonly string[]).includes(mapped) ? (mapped as Locale) : DEFAULT_LOCALE;
}

void i18next.use(initReactI18next).init({
  // Each role's section has its own texts under its key (e.g. `courier.work.online`).
  resources: {
    ru: { translation: { ...ru, courier: courierRu, partner: partnerRu } },
    en: { translation: { ...en, courier: courierEn, partner: partnerEn } },
    uz: { translation: { ...uz, courier: courierUz, partner: partnerUz } },
    fa: { translation: { ...fa, courier: courierFa, partner: partnerFa } },
  },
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
    /** Text alignment for the start of a line. Set explicitly: "auto" follows each text's own script on web and the system language on phones. */
    start: (isRtl(locale) ? "right" : "left") as "right" | "left",
    /** Pick the current language from a `{ ru, fa?, uz?, en? }` value coming from the API. */
    tr: (v: LocalizedText | string | null | undefined) => (v == null ? "" : typeof v === "string" ? v : localize(v, locale)),
  };
}

/** Translate an API error code, falling back to a generic message. */
export function errorText(t: (k: string) => string, code: string | undefined): string {
  if (!code) return t("errors.generic");
  const key = `errors.${code}`;
  const s = t(key);
  return s === key ? t("errors.generic") : s;
}
