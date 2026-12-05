/**
 * Supported currencies. Amounts are always integers in minor units (2 decimals for all four);
 * `displayDecimals` controls formatting only — som and afghani are shown without fractions.
 */
export const CURRENCIES = {
  RUB: { symbol: "₽", decimals: 2, displayDecimals: 2 },
  USD: { symbol: "$", decimals: 2, displayDecimals: 2 },
  UZS: { symbol: "so'm", decimals: 2, displayDecimals: 0 },
  AFN: { symbol: "؋", decimals: 2, displayDecimals: 0 },
} as const;
export type CurrencyCode = keyof typeof CURRENCIES;

export function isCurrency(code: string): code is CurrencyCode {
  return code in CURRENCIES;
}

/** Format minor units for display, e.g. formatMoney(15000000, "UZS", "en") → "150,000 so'm". */
export function formatMoney(minor: number, currency: CurrencyCode, locale = "ru"): string {
  const c = CURRENCIES[currency];
  const value = minor / 10 ** c.decimals;
  const num = new Intl.NumberFormat(locale, {
    minimumFractionDigits: c.displayDecimals,
    maximumFractionDigits: c.displayDecimals,
  }).format(value);
  return currency === "USD" ? `$${num}` : `${num} ${c.symbol}`;
}
