import type { Page } from "@playwright/test";
import { flatten, mayBeSame, SAME_EVERYWHERE, textProblems } from "@zarify/i18n-check";
import { LOCALE_NAMES, LOCALES, type Locale } from "@zarify/shared";
import data from "../../apps/api/prisma/seed-data.json";
import i18n from "../../apps/api/prisma/seed-i18n.json";
import m_ru from "../../apps/mobile/src/i18n/ru";
import c_ru from "../../apps/mobile/src/i18n/courier/ru";
import p_ru from "../../apps/mobile/src/i18n/partner/ru";
import w_ru from "../../apps/web/src/i18n/ru";
import m_fa from "../../apps/mobile/src/i18n/fa";
import c_fa from "../../apps/mobile/src/i18n/courier/fa";
import p_fa from "../../apps/mobile/src/i18n/partner/fa";
import w_fa from "../../apps/web/src/i18n/fa";
import m_uz from "../../apps/mobile/src/i18n/uz";
import c_uz from "../../apps/mobile/src/i18n/courier/uz";
import p_uz from "../../apps/mobile/src/i18n/partner/uz";
import w_uz from "../../apps/web/src/i18n/uz";
import m_tg from "../../apps/mobile/src/i18n/tg";
import c_tg from "../../apps/mobile/src/i18n/courier/tg";
import p_tg from "../../apps/mobile/src/i18n/partner/tg";
import w_tg from "../../apps/web/src/i18n/tg";
import m_tr from "../../apps/mobile/src/i18n/tr";
import c_tr from "../../apps/mobile/src/i18n/courier/tr";
import p_tr from "../../apps/mobile/src/i18n/partner/tr";
import w_tr from "../../apps/web/src/i18n/tr";
import m_en from "../../apps/mobile/src/i18n/en";
import c_en from "../../apps/mobile/src/i18n/courier/en";
import p_en from "../../apps/mobile/src/i18n/partner/en";
import w_en from "../../apps/web/src/i18n/en";

const DICTS: Record<Locale, { phone: object; web: object }> = {
  ru: { phone: { ...m_ru, courier: c_ru, partner: p_ru }, web: w_ru },
  fa: { phone: { ...m_fa, courier: c_fa, partner: p_fa }, web: w_fa },
  uz: { phone: { ...m_uz, courier: c_uz, partner: p_uz }, web: w_uz },
  tg: { phone: { ...m_tg, courier: c_tg, partner: p_tg }, web: w_tg },
  tr: { phone: { ...m_tr, courier: c_tr, partner: p_tr }, web: w_tr },
  en: { phone: { ...m_en, courier: c_en, partner: p_en }, web: w_en },
};

/** The text of `key` in an app's dictionary, without its placeholders (the longest piece between them). */
export function dictText(app: "phone" | "web", locale: Locale, key: string): string {
  const value = flatten(DICTS[locale][app]).get(key);
  if (value === undefined) throw new Error(`No text ${key} in the ${app} dictionary`);
  return value.split(/\{\{\s*\w+\s*\}\}/).map((s) => s.trim()).sort((a, b) => b.length - a.length)[0]!;
}

/** Strings of a JSON tree under the key `locale`, at any depth (seed-i18n.json). */
function under(node: unknown, locale: string, out: string[] = []): string[] {
  if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) {
      if (k === locale && typeof v === "string") out.push(v);
      else under(v, locale, out);
    }
  return out;
}

/** Identifiers shown as they are: venue slugs and city codes (in links, forms and tables). */
export const IDENTIFIERS = [...data.venues.map((v) => v.slug), data.city.id];

/** The logo sets "Adolt" of "Shaeen Adolt" in its own colour, as a separate text. */
const WORDMARK = ["Shaeen", "Adolt"];

/** Venue names: one name, in Latin letters, in every language. */
const VENUES = data.venues.map((v) => (i18n.storeNames as Record<string, string>)[v.slug] ?? v.name);

/** The demo catalog in one language: cities, venues, menus, promotions. */
function catalog(locale: Locale): string[] {
  if (locale !== "ru") return [...under(i18n, locale), data.city.name[locale]];
  const items = Object.values(data.items as Record<string, { name: string; description: string; weightLabel: string; category: string }>);
  return [
    data.city.name.ru,
    ...data.venues.flatMap((v) => [...v.cuisine.split(" · "), v.address, v.promoText ?? ""]),
    ...items.flatMap((i) => [i.name, i.description, i.weightLabel, i.category]),
    ...data.promos.map((p) => p.title),
  ].filter(Boolean);
}

/** Every text a person can see in one language: both apps' dictionaries and the catalog. */
const TEXTS = Object.fromEntries(
  LOCALES.map((l) => [l, [...flatten(DICTS[l].phone).values(), ...flatten(DICTS[l].web).values(), ...catalog(l), ...VENUES]]),
) as Record<Locale, string[]>;

/** Dictionary keys, as `t()` would print them when a text is missing. */
const KEYS = new Set([...flatten(DICTS.ru.phone).keys(), ...flatten(DICTS.ru.web).keys()]);

const letters = (s: string) => s.replace(/[^\p{L}]/gu, "").length;
/** Pieces of a text that stand as they are on screen: split at placeholders and separators. */
const fragments = (s: string) =>
  s
    .split(/\{\{\s*\w+\s*\}\}|\n|·|\||[«»"“”()]/)
    .map((f) => f.replace(/^[\s.,:;!?…—–\-•/+%№]+|[\s.,:;!?…—–\-•/+%№]+$/g, ""))
    .filter((f) => letters(f) >= 4);

/** Texts of other languages that this language never uses: seeing one on a page means a text was not translated. */
const FOREIGN = Object.fromEntries(
  LOCALES.map((l) => {
    const own = TEXTS[l].join("\n");
    const names = new Set<string>(Object.values(LOCALE_NAMES));
    const foreign = new Set<string>();
    for (const other of LOCALES)
      if (other !== l) for (const f of TEXTS[other].flatMap(fragments)) if (!own.includes(f) && !mayBeSame(f) && !names.has(f)) foreign.add(f);
    return [l, [...foreign]];
  }),
) as Record<Locale, string[]>;

/** Latin words of a language written in another script (brand names, "SMS"): any other Latin word there is a leak. */
const LATIN_WORD = /[A-Za-z][A-Za-z'’-]{2,}/g;
const LATIN_VOCABULARY = Object.fromEntries(LOCALES.map((l) => [l, new Set(TEXTS[l].flatMap((t) => t.match(LATIN_WORD) ?? []))])) as Record<Locale, Set<string>>;
/** Latin words every page may show: map credits (Leaflet, the OpenStreetMap licence notice). */
const MAP_CREDITS = new Set(["Leaflet", "OpenStreetMap", "contributors"]);

const patterns = new Map<string, RegExp>();
/** `word` as a whole word (not inside a longer one). */
const wordPattern = (word: string) => {
  let re = patterns.get(word);
  if (!re) patterns.set(word, (re = new RegExp(`(?<!\\p{L})${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "gu")));
  return re;
};

const isLetter = (c: string | undefined) => !!c && /\p{L}/u.test(c);
function containsWord(text: string, word: string): boolean {
  for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) if (!isLetter(text[i - 1]) && !isLetter(text[i + word.length])) return true;
  return false;
}

/** Text on a page, as a person or a screen reader gets it: text, placeholders, tooltips, labels, the title. */
async function pageText(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const skip = "script,style,noscript,template";
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && !n.parentElement.closest(skip) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = (n.textContent ?? "").replace(/\s+/g, " ").trim();
      if (t) out.push(t);
    }
    for (const a of ["placeholder", "title", "aria-label", "alt", "aria-placeholder", "aria-description"])
      for (const el of document.querySelectorAll(`[${a}]`)) {
        const v = el.getAttribute(a)?.trim();
        if (v) out.push(v);
      }
    out.push(document.title);
    return { texts: out, lang: document.documentElement.lang, dir: document.documentElement.dir };
  });
}

/**
 * Everything on the page that is not in its language: dictionary keys shown instead of texts, unfilled
 * placeholders, letters of another script or of a neighbouring language, texts of another language's
 * dictionary or catalog, and (in Russian, Tajik and Farsi) Latin words the language does not use.
 * `data` lists texts that are the same in every language: people's names, typed by people.
 */
export async function untranslated(page: Page, locale: Locale, data: string[]): Promise<string[]> {
  const { texts, lang, dir } = await pageText(page);
  const problems = new Set<string>();
  if (lang !== locale) problems.add(`<html lang="${lang}">, expected "${locale}"`);
  if (dir !== (locale === "fa" ? "rtl" : "ltr")) problems.add(`<html dir="${dir}"> in ${locale}`);
  const ignored = [...Object.values(LOCALE_NAMES), ...SAME_EVERYWHERE, ...WORDMARK, ...VENUES, ...data].sort((a, b) => b.length - a.length);
  for (const raw of texts) {
    // Record ids (cuid), email addresses and identifiers such as "platan" are not words.
    let text = raw.replace(/\b[a-z0-9]{20,}\b/g, " ").replace(/\S+@\S+\.\w+/g, " ");
    for (const word of [...ignored, ...IDENTIFIERS]) text = text.replace(wordPattern(word), " ");
    for (const token of text.split(/\s+/)) {
      const bare = token.replace(/^[^\w]+|[^\w]+$/g, "");
      if (KEYS.has(bare)) problems.add(`dictionary key instead of text: ${JSON.stringify(raw)}`);
    }
    if (/\{\{|\}\}/.test(text)) problems.add(`unfilled placeholder: ${JSON.stringify(raw)}`);
    for (const p of textProblems(locale, text)) if (p !== "empty") problems.add(`${p}: ${JSON.stringify(raw)}`);
    if (locale === "ru" && /[ҲҳҶҷҚқҒғӮӯӢӣ]/.test(text)) problems.add(`contains Tajik letters: ${JSON.stringify(raw)}`);
    for (const f of FOREIGN[locale]) if (containsWord(text, f)) problems.add(`text of another language ${JSON.stringify(f)}: ${JSON.stringify(raw)}`);
    if (locale === "ru" || locale === "tg" || locale === "fa")
      for (const w of text.match(LATIN_WORD) ?? [])
        if (!LATIN_VOCABULARY[locale].has(w) && !MAP_CREDITS.has(w) && w !== w.toUpperCase()) problems.add(`Latin word ${JSON.stringify(w)}: ${JSON.stringify(raw)}`);
  }
  return [...problems];
}
