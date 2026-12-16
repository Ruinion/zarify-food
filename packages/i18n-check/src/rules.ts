import type { Locale } from "@zarify/shared";

/** Letters of each script the app's languages are written in. */
export const CYRILLIC = /[Ѐ-ӿԀ-ԯ]/;
/** Arabic-script letters, marks and digits; currency signs such as ؋ (afghani) are shown in every language. */
export const ARABIC = /(?!\p{Sc})[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/u;
export const LETTER = /\p{L}/u;

/** Scripts a text in each language may not contain. Latin is allowed everywhere: brand names, "SMS", "Ctrl+Enter". */
const FOREIGN: Record<Locale, [RegExp, string][]> = {
  ru: [[ARABIC, "Arabic script"]],
  tg: [[ARABIC, "Arabic script"]],
  fa: [[CYRILLIC, "Cyrillic"]],
  uz: [[CYRILLIC, "Cyrillic"], [ARABIC, "Arabic script"]],
  tr: [[CYRILLIC, "Cyrillic"], [ARABIC, "Arabic script"]],
  en: [[CYRILLIC, "Cyrillic"], [ARABIC, "Arabic script"]],
};

/**
 * Letters that give away a text written in a neighbouring language: Russian letters Tajik does not use,
 * Turkish letters in Uzbek, Uzbek's o‘ and g‘ in Turkish, Arabic ي and ك where Persian writes ی and ک.
 */
const NEIGHBOUR: Partial<Record<Locale, [RegExp, string][]>> = {
  fa: [[/[\u064A\u0643]/, "Arabic ي/ك (Persian writes ی/ک)"]],
  tg: [[/[щыЩЫ]/, "Russian letters щ/ы (not Tajik)"]],
  uz: [[/[şğıİçöüŞĞÇÖÜ]/, "Turkish letters (not Uzbek)"]],
  tr: [[/[oOgG][‘ʻ']/, "Uzbek o‘/g‘ (not Turkish)"]],
};

/** `{{name}}` placeholders, sorted. */
export function placeholders(s: string): string[] {
  return [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]!).sort();
}

/** The text without placeholders, markup-free. */
const words = (s: string) => s.replace(/\{\{\s*\w+\s*\}\}/g, " ");

/** Problems with one text in one language: an empty value, letters of a foreign script. */
export function textProblems(locale: Locale, value: string): string[] {
  if (!value.trim()) return ["empty"];
  const text = words(value);
  const out: string[] = [];
  for (const [re, what] of FOREIGN[locale]) if (re.test(text)) out.push(`contains ${what}`);
  for (const [re, what] of NEIGHBOUR[locale] ?? []) if (re.test(text)) out.push(`contains ${what}`);
  return out;
}

/**
 * Texts that read the same in every language, so a copy is not an untranslated text: brand and product
 * names, technical terms and formats.
 */
export const SAME_EVERYWHERE = new Set<string>([
  "Shaeen Adolt",
  "Shaeen Adolt",
  "SMS",
  "OpenStreetMap",
  "Yandex",
  "Telegram",
  "WhatsApp",
  "Viber",
  "RCS",
  "Zalo",
  "Click",
  "Payme",
  "Uzcard",
  "Humo",
  "Visa",
  "ID",
  "Email",
  "E-mail",
  "Ctrl+Enter",
  "Google",
  "Apple",
  "Expo",
  "SHAEEN10",
  "Registan",
]);

/**
 * Words a language borrowed and writes just like Russian (Tajik) or English (Uzbek, Turkish), so the same
 * text there is a translation. Add to it only words a speaker of the language would write that way.
 */
export const LOANWORDS: Partial<Record<Locale, string[]>> = {
  tg: ["Телефон", "Промокод", "Промокод SHAEEN10", "Промокод JUMA15", "Домофон", "домофон {{v}}", "Мопед / скутер", "Комиссия, %", "Меню", "Категория", "Эмодзи"],
  uz: ["Shashlik", "Somsa", "Limit", "limit {{amount}}", "Stop-list", "admin", "Emoji"],
  tr: ["Pizza", "Limit", "limit {{amount}}", "Emoji"],
};

/** Whether `value` in another language may be the very same text as `source` (no letters, or a name). */
export function mayBeSame(value: string, locale?: Locale): boolean {
  if (locale && LOANWORDS[locale]?.includes(value)) return true;
  const text = words(value).trim();
  if (!LETTER.test(text)) return true; // "—", "{{n}}", "24/7", "№{{n}}"
  if (SAME_EVERYWHERE.has(text)) return true;
  // Amounts in units: "кг", "/kg", "280 g", "1,5 l".
  const units = text.replace(/[\d\s.,/%−–-]+/g, " ").trim().split(" ");
  return units.every((u) => UNITS.has(u));
}

/** Units written alike in languages that share a script: Russian and Tajik, Uzbek, Turkish and English. */
export const UNITS = new Set<string>(["кг", "км", "г", "л", "мл", "kg", "km", "g", "l", "ml"]);

/** Flatten a dictionary to `path → text`, arrays included (`weekdays.0`). */
export function flatten(obj: unknown, prefix = "", out = new Map<string, string>()): Map<string, string> {
  if (typeof obj === "string") out.set(prefix, obj);
  else if (Array.isArray(obj)) obj.forEach((v, i) => flatten(v, prefix ? `${prefix}.${i}` : String(i), out));
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  else out.set(prefix, String(obj));
  return out;
}

/**
 * Every problem with a set of dictionaries, one per language, against the Russian source: missing or extra
 * keys, empty texts, placeholders that differ, foreign scripts, and texts copied from Russian (or, in a
 * language written in Latin letters, from English) instead of translated. `copies: false` skips the last
 * check, for names such as dishes and shops, which languages often share ("Manti", "Супермаркет").
 */
export function dictProblems(dicts: Record<Locale, unknown>, opts: { copies?: boolean } = {}): string[] {
  const flat = Object.fromEntries(Object.entries(dicts).map(([l, d]) => [l, flatten(d)])) as Record<Locale, Map<string, string>>;
  const ru = flat.ru;
  const out: string[] = [];
  for (const locale of Object.keys(flat) as Locale[]) {
    const dict = flat[locale];
    for (const key of ru.keys()) if (!dict.has(key)) out.push(`${locale}: missing ${key}`);
    for (const [key, value] of dict) {
      const source = ru.get(key);
      if (source === undefined) {
        out.push(`${locale}: extra key ${key}`);
        continue;
      }
      for (const p of textProblems(locale, value)) out.push(`${locale}: ${key} ${p}: ${JSON.stringify(value)}`);
      if (placeholders(value).join() !== placeholders(source).join()) out.push(`${locale}: ${key} has placeholders {${placeholders(value)}}, Russian has {${placeholders(source)}}`);
      // A Russian text in Latin letters is a name ("Coca-Cola"), the same in every language.
      if (locale === "ru" || opts.copies === false || !CYRILLIC.test(source) || mayBeSame(value, locale)) continue;
      if (value === source) out.push(`${locale}: ${key} is the Russian text, untranslated: ${JSON.stringify(value)}`);
      else if (locale !== "en" && value === flat.en?.get(key))
        out.push(`${locale}: ${key} is the English text, untranslated: ${JSON.stringify(value)}`);
    }
  }
  return out;
}
