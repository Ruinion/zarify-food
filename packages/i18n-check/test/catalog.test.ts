import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "@zarify/shared";
import data from "../../../apps/api/prisma/seed-data.json";
import i18n from "../../../apps/api/prisma/seed-i18n.json";
import { portion } from "../../../apps/api/prisma/seed";
import { ARABIC, CYRILLIC, dictProblems } from "../src/rules";

type L = Partial<Record<Locale, string>>;
const text = (ru: string, tr: L | undefined): L => ({ ...tr, ru });
const cuisine = (ru: string) => Object.fromEntries(LOCALES.map((l) => [l, ru.split(" · ").map((p) => (l === "ru" ? p : (i18n.cuisineParts as Record<string, L>)[p]?.[l])).join(" · ")]));

/** Every text of the demo catalog the seed writes, as `path → text in each language`. */
function catalog(): Record<string, L> {
  const out: Record<string, L> = { city: data.city.name };
  for (const v of data.venues) {
    out[`venues.${v.slug}.cuisine`] = cuisine(v.cuisine);
    out[`venues.${v.slug}.address`] = text(v.address, (i18n.addresses as Record<string, L>)[v.slug]);
    if (v.promoText) out[`venues.${v.slug}.promoText`] = text(v.promoText, (i18n.promoTexts as Record<string, L>)[v.promoText]);
  }
  for (const p of data.promos) out[`promos.${p.code}`] = text(p.title, (i18n.promos as Record<string, L>)[p.code]);
  const items = data.items as Record<string, { name: string; description: string; weightLabel: string; category: string }>;
  for (const [id, it] of Object.entries(items)) {
    const tr = (i18n.items as Record<string, { name: L; description?: L }>)[id];
    out[`items.${id}.name`] = text(it.name, tr?.name);
    if (it.description) out[`items.${id}.description`] = text(it.description, tr?.description);
    if (it.weightLabel) out[`items.${id}.weightLabel`] = portion(it.weightLabel) ?? {};
    out[`categories.${it.category}`] = text(it.category, (i18n.menuCategories as Record<string, L>)[it.category]);
  }
  for (const [tag, groups] of Object.entries(data.options)) {
    for (const g of groups) {
      out[`options.${tag}.${g.name}`] = text(g.name, (i18n.options as Record<string, L>)[g.name]);
      for (const o of g.options) out[`options.${tag}.${g.name}.${o.name}`] = text(o.name, (i18n.options as Record<string, L>)[o.name]);
    }
  }
  return out;
}

describe("demo catalog", () => {
  it("is translated in full", () => {
    // Dish and shop names are often the same in several languages ("Manti", "Супермаркет"), so copies pass.
    const texts = catalog();
    const dicts = Object.fromEntries(LOCALES.map((l) => [l, Object.fromEntries(Object.entries(texts).map(([k, t]) => [k, t[l] ?? ""]))])) as Record<Locale, unknown>;
    expect(dictProblems(dicts, { copies: false })).toEqual([]);
  });

  it("names venues in Latin letters, readable in every language", () => {
    const names = data.venues.map((v) => (i18n.storeNames as Record<string, string>)[v.slug] ?? v.name);
    expect(names.filter((n) => CYRILLIC.test(n) || ARABIC.test(n))).toEqual([]);
  });
});
