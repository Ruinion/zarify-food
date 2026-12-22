/**
 * Development seed: the Samarkand demo catalog from the prototype (docs/prototype/Shaeen AdoltFood.html),
 * plus demo accounts matching the prototype's demo logins. Not for production.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { DEFAULT_TARIFF, LOCALES, normalizeHours, type Locale } from "@zarify/shared";
import data from "./seed-data.json";
import i18n from "./seed-i18n.json";

export type Venue = (typeof data.venues)[number];
type Item = { name: string; description: string; weightLabel: string; unit: string; price: number; category: string; tag: string; emoji: string; imageUrl: string };
export const items = data.items as Record<string, Item>;

export const DEMO = {
  admin: "+998111111111",
  courier: "+998222222222",
  partner: "+998333333333",
  partnerStore: "platan",
  ownCourier: "+998444444444",
  ownCourierStore: "kyzyl",
};

type Other = Exclude<Locale, "ru">;
type L = Partial<Record<Other, string>>;
type Text = { ru: string } & L;
const OTHER = LOCALES.filter((l): l is Other => l !== "ru");

/** Russian source text plus its translations from seed-i18n.json. */
export function text(ru: string, tr: L | undefined): Text {
  return { ru, ...tr };
}

/** Translate a cuisine such as "Узбекская · Европейская" part by part. */
export function cuisine(ru: string): Text {
  const parts = ru.split(" · ");
  const dict = i18n.cuisineParts as Record<string, L>;
  const out: Text = { ru };
  for (const l of OTHER) out[l] = parts.map((p) => dict[p]?.[l] ?? p).join(" · ");
  return out;
}

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const faDigits = (s: string) => s.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]!).replace(/(\S),(\S)/g, "$1٫$2");

/** Translate a portion label such as "450 г", "1,5 л" or "за 1 кг". */
export function portion(ru: string): Text | undefined {
  if (!ru) return undefined;
  const m = /^(за )?([\d,]+) (.+)$/.exec(ru);
  const unit = m && (i18n.units as Record<string, L>)[m[3]!];
  if (!m || !unit) return { ru };
  const [, per, n] = m;
  const en = n!.replace(",", ".");
  return {
    ru,
    en: per ? `per ${en} ${unit.en}` : `${en} ${unit.en}`,
    uz: per ? `${n} ${unit.uz} uchun` : `${n} ${unit.uz}`,
    fa: faDigits(per ? `هر ${n} ${unit.fa}` : `${n} ${unit.fa}`),
    tg: per ? `барои ${n} ${unit.tg}` : `${n} ${unit.tg}`,
    tr: per ? `${n} ${unit.tr} başına` : `${n} ${unit.tr}`,
  };
}

/** Place venues around the city centre at their prototype distance, at a fixed angle per venue. */
export function position(i: number, km: number, centre: { lat: number; lng: number } = data.city) {
  const angle = (i * 137.5 * Math.PI) / 180;
  const dLat = (km / 111.32) * Math.cos(angle);
  const dLng = (km / (111.32 * Math.cos((centre.lat * Math.PI) / 180))) * Math.sin(angle);
  return { lat: centre.lat + dLat, lng: centre.lng + dLng };
}

export const categoryName = (ru: string) => text(ru, (i18n.menuCategories as Record<string, L>)[ru]);
export const optionText = (ru: string) => text(ru, (i18n.options as Record<string, L>)[ru]);

/** Demo sizes and extras (seed-data.json `options`, by dish tag), on the venue's dishes that have none yet. All optional, so any dish can be ordered as it is. */
async function seedOptions(prisma: PrismaClient, storeId: string, priceMultiplier: number) {
  const byTag = data.options as Record<string, { name: string; min: number; max: number; options: { name: string; price: number }[] }[]>;
  const dishes = await prisma.menuItem.findMany({ where: { storeId, unit: "pcs", tag: { in: Object.keys(byTag) }, optionGroups: { none: {} } } });
  for (const dish of dishes) {
    for (const [sort, g] of byTag[dish.tag]!.entries()) {
      await prisma.menuOptionGroup.create({
        data: {
          itemId: dish.id, name: optionText(g.name), min: g.min, max: g.max, sort,
          options: { create: g.options.map((o, i) => ({ name: optionText(o.name), price: Math.round(o.price * priceMultiplier), sort: i })) },
        },
      });
    }
  }
}

export function itemTexts(id: string) {
  const it = items[id]!;
  const tr = (i18n.items as Record<string, { name: L; description?: L }>)[id];
  return {
    name: text(it.name, tr?.name),
    description: it.description ? text(it.description, tr?.description) : undefined,
    weightLabel: portion(it.weightLabel),
  };
}

/** Match a seeded store's categories and items by their Russian name and update their texts. */
async function refreshMenuTexts(prisma: PrismaClient, storeId: string) {
  for (const cat of await prisma.menuCategory.findMany({ where: { storeId } })) {
    const ru = (cat.name as Text).ru;
    await prisma.menuCategory.update({ where: { id: cat.id }, data: { name: categoryName(ru) } });
  }
  const byName = new Map(Object.keys(items).map((id) => [items[id]!.name, id]));
  for (const row of await prisma.menuItem.findMany({ where: { storeId } })) {
    const id = byName.get((row.name as Text).ru);
    if (id) await prisma.menuItem.update({ where: { id: row.id }, data: itemTexts(id) });
  }
}

export async function seed(prisma: PrismaClient) {
  const c = data.city;
  await prisma.city.upsert({
    where: { id: c.id },
    create: { ...c, currency: c.currency as "USD", tariff: { ...DEFAULT_TARIFF } },
    update: { ...c, currency: c.currency as "USD" },
  });

  for (const p of data.promos) {
    const row = { title: text(p.title, (i18n.promos as Record<string, L>)[p.code]), kind: p.kind, percent: p.percent, maxDiscount: p.maxDiscount, weekday: p.weekday, listed: true, firstOrder: p.code === "SHAEEN10" };
    await prisma.promo.upsert({ where: { code: p.code }, create: { code: p.code, ...row }, update: row });
  }

  for (const [i, v] of (data.venues as Venue[]).entries()) {
    const localized = {
      name: (i18n.storeNames as Record<string, string>)[v.slug] ?? v.name,
      cuisine: cuisine(v.cuisine),
      address: text(v.address, (i18n.addresses as Record<string, L>)[v.slug]),
      promoText: v.promoText ? text(v.promoText, (i18n.promoTexts as Record<string, L>)[v.promoText]) : undefined,
    };
    const existing = await prisma.store.findUnique({ where: { slug: v.slug } });
    if (existing) {
      // Already seeded: refresh the texts only, so older databases get the translations.
      await prisma.store.update({ where: { id: existing.id }, data: localized });
      await refreshMenuTexts(prisma, existing.id);
      await seedOptions(prisma, existing.id, v.priceMultiplier);
      continue;
    }
    const partner = await prisma.partner.create({ data: { name: localized.name, type: v.type as "restaurant" | "shop" } });
    const store = await prisma.store.create({
      data: {
        slug: v.slug, partnerId: partner.id, cityId: c.id, ...localized,
        ...position(i, v.distanceKm), imageUrl: v.imageUrl, rating: v.rating, ratingCount: v.ratingCount,
        priceLevel: v.priceLevel, minOrder: v.minOrder, freeDelivery: v.freeDelivery, discountPercent: v.discountPercent,
        deliveryMode: v.slug === DEMO.ownCourierStore ? "own" : "platform",
        hours: normalizeHours({ daily: [["08:00", "23:00"]], fri_break: ["12:30", "13:30"] }) as Prisma.InputJsonValue,
      },
    });
    const cats: string[] = [];
    for (const id of v.menu) if (!cats.includes(items[id]!.category)) cats.push(items[id]!.category);
    for (const [ci, cat] of cats.entries()) {
      const category = await prisma.menuCategory.create({ data: { storeId: store.id, name: categoryName(cat), sort: ci } });
      const rows: Prisma.MenuItemCreateManyInput[] = v.menu
        .filter((id) => items[id]!.category === cat)
        .map((id, sort) => {
          const it = items[id]!;
          return {
            storeId: store.id, categoryId: category.id, ...itemTexts(id),
            unit: it.unit as "pcs" | "kg", price: Math.round(it.price * v.priceMultiplier), imageUrl: it.imageUrl,
            emoji: it.emoji, tag: it.tag, sort,
          };
        });
      await prisma.menuItem.createMany({ data: rows });
    }
    await seedOptions(prisma, store.id, v.priceMultiplier);
  }

  const store = (slug: string) => prisma.store.findUniqueOrThrow({ where: { slug } });
  await prisma.user.upsert({ where: { phone: DEMO.admin }, create: { phone: DEMO.admin, name: "Admin", role: "admin" }, update: {} });
  const courier = await prisma.user.upsert({ where: { phone: DEMO.courier }, create: { phone: DEMO.courier, name: "Azamat", role: "courier" }, update: {} });
  await prisma.courier.upsert({ where: { userId: courier.id }, create: { userId: courier.id, status: "active", vehicle: "scooter", cityId: c.id }, update: {} });
  // Earlier seeds stored the vehicle as text, which the apps cannot translate.
  await prisma.courier.updateMany({ where: { userId: courier.id, vehicle: "Moped" }, data: { vehicle: "scooter" } });
  const own = await prisma.user.upsert({ where: { phone: DEMO.ownCourier }, create: { phone: DEMO.ownCourier, name: "Bobur", role: "courier" }, update: {} });
  const ownStore = await store(DEMO.ownCourierStore);
  await prisma.courier.upsert({ where: { userId: own.id }, create: { userId: own.id, kind: "store", storeId: ownStore.id, cityId: ownStore.cityId, status: "active" }, update: {} });
  const staff = await prisma.user.upsert({ where: { phone: DEMO.partner }, create: { phone: DEMO.partner, name: "Manager", role: "store_staff" }, update: {} });
  for (const slug of [DEMO.partnerStore, DEMO.ownCourierStore]) {
    const s = await store(slug);
    await prisma.storeStaff.upsert({ where: { userId_storeId: { userId: staff.id, storeId: s.id } }, create: { userId: staff.id, storeId: s.id, role: "owner" }, update: { role: "owner" } });
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seed(prisma)
    .then(() => console.log("Seeded"))
    .finally(() => prisma.$disconnect());
}
