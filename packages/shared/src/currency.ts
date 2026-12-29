import { intlTag, isRtl, type Locale } from "./i18n.js";

export interface CurrencyInfo {
  /** A sign shown in every language, or, for a currency without one, its short name in each UI language. */
  symbol: string | Readonly<Record<Locale, string>>;
  /** The sign goes before the amount ("$12.50", "₺125,00"); otherwise after it ("150 000 so'm"). */
  prefix?: boolean;
  /** Minor units per major unit, as a power of ten. */
  decimals: number;
  /** Fractions shown; amounts are still kept in minor units. */
  displayDecimals: number;
  /** Tips offered at checkout, in minor units. */
  tips: readonly number[];
  /** Notes a cash customer may pay with ("change from"), in minor units. */
  bills: readonly number[];
  /** Cash a courier may hold when neither they nor their city have a limit of their own, in minor units (about $100). */
  courierCashLimit: number;
}

/**
 * Supported currencies. Amounts are always integers in minor units (2 decimals for all);
 * `displayDecimals` controls formatting only — som and afghani are shown without fractions.
 */
export const CURRENCIES = {
  RUB: { symbol: "₽", decimals: 2, displayDecimals: 2, tips: [5000, 10000, 20000], bills: [100000, 200000, 500000], courierCashLimit: 1000000 },
  USD: { symbol: "$", prefix: true, decimals: 2, displayDecimals: 2, tips: [50, 100, 200], bills: [1000, 2000, 5000, 10000], courierCashLimit: 10000 },
  UZS: {
    symbol: { ru: "сум", fa: "سوم", uz: "so'm", tg: "сӯм", tr: "som", en: "so'm" },
    decimals: 2,
    displayDecimals: 0,
    tips: [500000, 1000000, 2000000],
    bills: [10000000, 20000000, 50000000],
    courierCashLimit: 120000000,
  },
  AFN: { symbol: "؋", decimals: 2, displayDecimals: 0, tips: [2000, 5000, 10000], bills: [50000, 100000], courierCashLimit: 700000 },
  /** Tajik somoni: 100 diram. */
  TJS: {
    symbol: { ru: "сомони", fa: "سامانی", uz: "somoniy", tg: "сомонӣ", tr: "somoni", en: "somoni" },
    decimals: 2,
    displayDecimals: 2,
    tips: [500, 1000, 2000],
    bills: [10000, 20000, 50000],
    courierCashLimit: 100000,
  },
  /** Turkish lira: 100 kuruş. */
  TRY: { symbol: "₺", prefix: true, decimals: 2, displayDecimals: 2, tips: [2000, 5000, 10000], bills: [20000, 50000, 100000], courierCashLimit: 400000 },
} as const satisfies Record<string, CurrencyInfo>;
export type CurrencyCode = keyof typeof CURRENCIES;

export function isCurrency(code: string): code is CurrencyCode {
  return code in CURRENCIES;
}

/** The currency's sign, or its name in `locale`. */
export function currencySymbol(currency: CurrencyCode, locale: Locale = "ru"): string {
  const { symbol }: CurrencyInfo = CURRENCIES[currency];
  return typeof symbol === "string" ? symbol : symbol[locale];
}

/**
 * The afghani sign is an Arabic-script letter: beside plain digits it turns a left-to-right line around ("؋ 20+" for
 * "+20 ؋"). Left-to-right marks around the amount keep its order; in Farsi the line runs that way anyway.
 */
const RTL_SCRIPT = /[\u0590-\u08ff]/;
const LRM = "\u200e";

/** Format minor units for display in a UI language, e.g. formatMoney(15000000, "UZS", "en") → "150,000 so'm". */
export function formatMoney(minor: number, currency: CurrencyCode, locale: Locale = "ru"): string {
  const c: CurrencyInfo = CURRENCIES[currency];
  const num = new Intl.NumberFormat(intlTag(locale), {
    minimumFractionDigits: c.displayDecimals,
    maximumFractionDigits: c.displayDecimals,
  }).format(minor / 10 ** c.decimals);
  const symbol = currencySymbol(currency, locale);
  const text = c.prefix ? `${symbol}${num}` : `${num} ${symbol}`;
  return RTL_SCRIPT.test(symbol) && !isRtl(locale) ? `${LRM}${text}${LRM}` : text;
}
