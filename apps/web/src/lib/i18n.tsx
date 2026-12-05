"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALES, formatMoney, isRtl, localize, type CurrencyCode, type Locale, type LocalizedText } from "@zarify/shared";
import ru, { type Dict } from "@/i18n/ru";
import en from "@/i18n/en";
import uz from "@/i18n/uz";
import fa from "@/i18n/fa";
import { ApiError } from "./api";

const DICTS: Record<Locale, Dict> = { ru, en, uz, fa };
const KEY = "zarify-web-locale";

/** BCP 47 tag for Intl: Farsi gets Persian digits, Uzbek Latin script. */
export const intlLocale = (l: Locale) => (l === "fa" ? "fa-IR" : l === "uz" ? "uz-Latn" : l);

type Vars = Record<string, string | number>;

function lookup(dict: Dict, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), dict);
}

function makeT(locale: Locale) {
  const nf = new Intl.NumberFormat(intlLocale(locale));
  return (key: string, vars?: Vars): string => {
    const v = lookup(DICTS[locale], key) ?? lookup(ru, key);
    if (typeof v !== "string") return key;
    return vars ? v.replace(/\{\{(\w+)\}\}/g, (_, k) => (typeof vars[k] === "number" ? nf.format(vars[k] as number) : String(vars[k] ?? ""))) : v;
  };
}

interface I18n {
  locale: Locale;
  setLocale: (l: Locale) => void;
  dir: "rtl" | "ltr";
  t: ReturnType<typeof makeT>;
  dict: Dict;
  /** Minor units → "150 000 so'm" in the UI language. */
  money: (minor: number, currency: CurrencyCode) => string;
  num: (n: number) => string;
  date: (iso: string, withDate?: boolean) => string;
  loc: (text: LocalizedText | null | undefined) => string;
  /** Message for an error from the API (its `code`, or the first validation issue's). */
  error: (e: unknown) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  useEffect(() => {
    const saved = window.localStorage.getItem(KEY) as Locale | null;
    if (saved && LOCALES.includes(saved)) setLocaleState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtl(locale) ? "rtl" : "ltr";
    document.title = DICTS[locale].app.title;
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    window.localStorage.setItem(KEY, l);
    setLocaleState(l);
  }, []);

  const value = useMemo<I18n>(() => {
    const t = makeT(locale);
    const tag = intlLocale(locale);
    const nf = new Intl.NumberFormat(tag);
    const today = new Date().toDateString();
    return {
      locale,
      setLocale,
      dir: isRtl(locale) ? "rtl" : "ltr",
      t,
      dict: DICTS[locale],
      money: (minor, currency) => formatMoney(minor, currency, tag),
      num: (n) => nf.format(n),
      date: (iso, withDate) => {
        const d = new Date(iso);
        const sameDay = d.toDateString() === today;
        return d.toLocaleString(tag, sameDay && !withDate ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      },
      loc: (text) => (text ? localize(text, locale) : ""),
      error: (e) => {
        if (!(e instanceof ApiError)) return t("errors.generic");
        const issue = (e.body.issues as { message?: string }[] | undefined)?.[0]?.message;
        for (const code of [issue, e.code]) if (code && typeof lookup(DICTS[locale], `errors.${code}`) === "string") return t(`errors.${code}`);
        return t("errors.generic");
      },
    };
  }, [locale, setLocale]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
