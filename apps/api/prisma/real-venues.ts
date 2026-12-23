/**
 * Real restaurants, cafes, fast-food places and grocery shops in our cities (real-venues/real-venues.json, from OpenStreetMap,
 * refreshed by .github/workflows/real-venues.yml), and the prototype's demo venues hidden from customers.
 * deploy/server/deploy.sh runs it on every deploy while REAL_VENUES is on.
 *
 * OpenStreetMap has names, addresses, pins, cuisines, hours and phones, but no menus, photos or prices: each place
 * gets a sample menu that fits its cuisine (shops a sample grocery range), and a free Unsplash photo of its kind unless the map links a Wikimedia Commons one, until the venue signs up and sends its own.
 * These places have not signed up with Shaeen Adolt, so customers see only two of them per city (SHOWCASE), for test
 * orders; the others are hidden until they sign up.
 *
 * Safe to run again: a place whose slug exists is left alone (an admin's edits stay, and a place an admin approved or
 * that has staff is not hidden), and a city is switched on
 * only in the run that first fills it. Data © OpenStreetMap contributors, ODbL 1.0.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import { normalizeHours, WEEKDAYS, type Interval, type Weekday } from "@zarify/shared";
import { addMenu, MONEY, price } from "./demo-data";
import data from "./seed-data.json";
import { cuisine, items, itemTexts } from "./seed";
import osm from "./real-venues/real-venues.json";

type Place = (typeof osm.cities)[keyof typeof osm.cities][number] & { brand?: string; street?: string; housenumber?: string; openingHours?: string; phone?: string; website?: string; photo?: string; amenity?: string; shop?: string };

/** A sample menu (seed-data.json item ids) and price level per kind of place. */
const KINDS = {
  uzbek: { menu: ["plov", "lagman", "shurpa", "mastava", "sh_lamb", "sh_beef", "lyulya", "somsa", "manti", "non", "achik", "chakchak", "gtea", "compote"], level: 2 },
  afghan: { menu: ["toyoshi", "sh_lamb", "lyulya", "tandir", "manti", "shurpa", "achik", "navat", "dates", "gtea", "ayran"], level: 2 },
  grill: { menu: ["sh_lamb", "sh_beef", "lyulya", "tandir", "steak", "chicken", "achik", "eggplant", "non", "gtea", "ayran"], level: 3 },
  pizza: { menu: ["pizza_m", "pizza_b", "pasta", "caesar", "greek", "fries", "lemonade", "latte"], level: 2 },
  fastfood: { menu: ["burger", "dburger", "lavash", "fries", "caesar", "lemonade", "compote"], level: 1 },
  cafe: { menu: ["latte", "cappu", "croissant", "pancakes", "napoleon", "chakchak", "caesar", "btea", "lemonade"], level: 2 },
  georgian: { menu: ["khach", "khinkali", "sh_lamb", "chicken", "greek", "eggplant", "napoleon", "lemonade", "btea"], level: 3 },
  supermarket: { menu: ["p_non", "p_ban", "p_app", "p_tom", "p_cuc", "p_egg", "p_milk", "p_butter", "p_rice", "p_oil", "p_spag", "p_coke", "p_water", "p_juice", "p_tea", "p_coffee", "p_nutella", "p_alpen", "p_snick", "p_lays"], level: 2 },
  grocery: { menu: ["p_non", "p_egg", "p_milk", "p_butter", "p_rice", "p_oil", "p_coke", "p_water", "p_juice", "p_tea", "p_alpen", "p_snick", "p_lays"], level: 1 },
  greengrocer: { menu: ["p_ban", "p_app", "p_tom", "p_cuc", "p_non", "p_water", "p_juice"], level: 1 },
  european: { menu: ["caesar", "greek", "pasta", "steak", "chicken", "napoleon", "pancakes", "latte", "lemonade", "btea"], level: 3 },
} as const;
type Kind = keyof typeof KINDS;

/** OpenStreetMap cuisine values: the kind of menu they get, and how the cuisine reads (Russian, see seed-i18n.json). */
const CUISINES: Record<string, { kind?: Kind; ru?: string }> = {
  uzbek: { kind: "uzbek", ru: "Узбекская" }, regional: { kind: "uzbek", ru: "Национальная" }, national: { kind: "uzbek", ru: "Национальная" },
  central_asian: { kind: "uzbek", ru: "Восточная кухня" }, plov: { kind: "uzbek", ru: "Плов" }, oriental: { kind: "uzbek", ru: "Восточная кухня" },
  afghan: { kind: "afghan", ru: "Афганская" }, persian: { kind: "afghan", ru: "Персидская" }, iranian: { kind: "afghan", ru: "Персидская" },
  pakistani: { kind: "afghan", ru: "Пакистанская" }, indian: { kind: "afghan", ru: "Индийская" }, middle_eastern: { kind: "afghan", ru: "Ближневосточная" },
  arab: { kind: "afghan", ru: "Ближневосточная" }, kebab: { kind: "grill", ru: "Кебаб" }, barbecue: { kind: "grill", ru: "Гриль" },
  grill: { kind: "grill", ru: "Гриль" }, steak_house: { kind: "grill", ru: "Стейки" }, shashlik: { kind: "grill", ru: "Шашлык" },
  turkish: { kind: "grill", ru: "Турецкая" }, pizza: { kind: "pizza", ru: "Пицца" }, italian: { kind: "pizza", ru: "Итальянская" },
  burger: { kind: "fastfood", ru: "Бургеры" }, chicken: { kind: "fastfood", ru: "Курица" }, fried_chicken: { kind: "fastfood", ru: "Курица" },
  sandwich: { kind: "fastfood", ru: "Фастфуд" }, shawarma: { kind: "fastfood", ru: "Лаваш" }, hot_dog: { kind: "fastfood", ru: "Фастфуд" },
  coffee_shop: { kind: "cafe", ru: "Кофе" }, coffee: { kind: "cafe", ru: "Кофе" }, cake: { kind: "cafe", ru: "Десерты" }, dessert: { kind: "cafe", ru: "Десерты" },
  ice_cream: { kind: "cafe", ru: "Десерты" }, bakery: { kind: "cafe", ru: "Пекарня" }, breakfast: { kind: "cafe", ru: "Завтраки" }, tea: { kind: "cafe", ru: "Чайхана" },
  georgian: { kind: "georgian", ru: "Грузинская" }, european: { kind: "european", ru: "Европейская" }, international: { kind: "european", ru: "Международная" },
  russian: { kind: "european", ru: "Русская" }, french: { kind: "european", ru: "Европейская" }, korean: { ru: "Корейская" }, chinese: { ru: "Китайская" },
  japanese: { ru: "Японская" }, sushi: { ru: "Суши" }, asian: { ru: "Азиатская" }, seafood: { ru: "Морепродукты" },
};
/** Free Unsplash photos (unsplash.com/license) per kind of place; a place gets one by its OpenStreetMap id. */
const PHOTOS: Record<Kind, string[]> = {
  uzbek: ["1512058564366-18510be2db19", "1563379091339-03b21ab4a4f8", "1631515243349-e0cb75fb8d3a", "1633945274405-b6c8069047b0", "1555939594-58d7cb561ad1", "1599487488170-d11ec9c172f0", "1603360946369-dc9bb6258143", "1504674900247-0877df9cc836", "1424847651672-bf20a4b0982b", "1466978913421-dad2ebd01d17", "1515669097368-22e68427d265", "1592861956120-e524fc739696", "1537047902294-62a40c20a6ae", "1550966871-3ed3cdb5ed0c"],
  afghan: ["1563379091339-03b21ab4a4f8", "1631515243349-e0cb75fb8d3a", "1633945274405-b6c8069047b0", "1512058564366-18510be2db19", "1555939594-58d7cb561ad1", "1599487488170-d11ec9c172f0", "1603360946369-dc9bb6258143", "1504674900247-0877df9cc836", "1424847651672-bf20a4b0982b", "1515669097368-22e68427d265", "1592861956120-e524fc739696", "1466978913421-dad2ebd01d17"],
  grill: ["1529193591184-b1d58069ecdd", "1544025162-d76694265947", "1555939594-58d7cb561ad1", "1599487488170-d11ec9c172f0", "1603360946369-dc9bb6258143", "1600891964092-4316c288032e", "1600565193348-f74bd3c7ccdf", "1517248135467-4c7edcad34c4", "1592861956120-e524fc739696"],
  pizza: ["1513104890138-7c749659a591", "1565299624946-b28f40a0ae38", "1574071318508-1cdbab80d002", "1551183053-bf91a1d81141", "1621996346565-e3dbc646d9a9", "1473093295043-cdd812d0e601"],
  fastfood: ["1550547660-d9450f859349", "1561758033-d89a9ad46330", "1568901346375-23c9450c58cd", "1571091718767-18b5b1457add", "1466978913421-dad2ebd01d17", "1600891964092-4316c288032e"],
  cafe: ["1442512595331-e89e73853f31", "1445116572660-236099ec97a0", "1495474472287-4d71bcdd2085", "1501339847302-ac426a4a7cbb", "1511920170033-f8396924c348", "1484723091739-30a097e8f929", "1488477181946-6428a0291777", "1497034825429-c343d7c6a68f", "1551024601-bec78aea704b", "1565958011703-44f9829ba187", "1567620905732-2d1ec7ab7445", "1509440159596-0249088772ff", "1525610553991-2bede1a236e2", "1544148103-0773bf10d330", "1554118811-1e0d58224f24"],
  georgian: ["1537047902294-62a40c20a6ae", "1550966871-3ed3cdb5ed0c", "1552566626-52f8b828add9", "1555396273-367ea4eb4db5", "1559339352-11d035aa65de", "1559925393-8be0ec4767c8", "1590846406792-0adc7f938f1d", "1517248135467-4c7edcad34c4", "1504674900247-0877df9cc836", "1555939594-58d7cb561ad1", "1559847844-5315695dadae"],
  european: ["1537047902294-62a40c20a6ae", "1550966871-3ed3cdb5ed0c", "1552566626-52f8b828add9", "1555396273-367ea4eb4db5", "1559339352-11d035aa65de", "1559925393-8be0ec4767c8", "1590846406792-0adc7f938f1d", "1517248135467-4c7edcad34c4", "1482049016688-2d3e1b311543", "1540189549336-e6e99c3679fe", "1546069901-ba9599a7e63c", "1559847844-5315695dadae", "1625944525533-473f1a3d54e7", "1504674900247-0877df9cc836"],
  supermarket: ["1506617420156-8e4536971650", "1534723452862-4c874018d66d", "1578916171728-46686eac8d58", "1601599561213-832382fd07ba", "1604719312566-8912e9227c6a", "1583258292688-d0213dc5a3a8", "1542838132-92c53300491e", "1516594798947-e65505dbb29d"],
  grocery: ["1543168256-418811576931", "1608686207856-001b95cf60ca", "1606787366850-de6330128bfc", "1506617420156-8e4536971650", "1601599561213-832382fd07ba", "1604719312566-8912e9227c6a", "1534723452862-4c874018d66d"],
  greengrocer: ["1488459716781-31db52582fe9", "1550989460-0adf9ea622e2", "1567306226416-28f0efdc88ce", "1590779033100-9f60a05a013d", "1610348725531-843dff563e2c", "1498837167922-ddd27525d352", "1542838132-92c53300491e", "1583258292688-d0213dc5a3a8", "1516594798947-e65505dbb29d"],
};

/** The same place always gets the same photo, and neighbours in the list get different ones. */
function photoFor(osmId: string, kind: Kind) {
  const pool = PHOTOS[kind];
  let h = 0;
  for (const ch of osmId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `https://images.unsplash.com/photo-${pool[h % pool.length]}?w=600&q=70&auto=format&fit=crop`;
}

const AMENITY: Record<string, { kind: Kind; ru: string }> = {
  restaurant: { kind: "european", ru: "Ресторан" },
  cafe: { kind: "cafe", ru: "Кафе" },
  fast_food: { kind: "fastfood", ru: "Фастфуд" },
};

/** The prototype's venues (demo-data.ts) are hidden from customers by this note; clear it with the status to bring one back. */
/** Places this app doesn't list: beer and alcohol (halal), hardware stores tagged as shops. Kept in step with fetch.mjs. */
const SKIP = /beer|пиво|пивн|алкогол|alcohol|строител|хозяйствен/i;
const SKIPPED_NOTE = "Hidden: not a place this app lists (alcohol or non-food)";

export const HIDDEN_NOTE = "Demo venue, hidden: real venues replaced it";

/**
 * The places customers see in each city until venues sign up: a place to eat and a shop, picked at random among those
 * with the longest menus (every product has a photo and a description). Ids from real-venues.json.
 */
export const SHOWCASE: Record<string, { eat: string; shop: string }> = {
  tashkent: { eat: "node/3906140367", shop: "node/5742129122" }, // The Lagman, KidsPlate EcoBozor
  samarkand: { eat: "node/3833100623", shop: "node/6547005986" }, // Registan, Yuksalish
  bukhara: { eat: "way/312224398", shop: "node/5019875522" }, // Olmos, Самира магазин
  kabul: { eat: "node/8664638133", shop: "node/8573554153" }, // کافه لذیذ, Khalis Super Store
  herat: { eat: "node/6557842520", shop: "node/14067847601" }, // رستورانت هزار و یک شب, فهیم سوپر مارکت
  "mazar-i-sharif": { eat: "node/2914581902", shop: "node/12329201844" }, // رستوران جاده ابریشم, Mazar
};
export const NOT_SIGNED_UP_NOTE = "Hidden: this place has not signed up with Shaeen Adolt";

const slugOf = (cityId: string, osmId: string) => `${cityId}-osm-${osmId.replace("/", "-")}`;

/** Hide the city's map places outside SHOWCASE, except ones an admin approved by hand or that someone runs. */
async function hideOthers(prisma: PrismaClient, cityId: string, shown: string[]): Promise<number> {
  const rest = await prisma.store.findMany({
    where: { cityId, slug: { startsWith: `${cityId}-osm-`, notIn: shown }, verification: "approved", staff: { none: {} } },
    select: { id: true, createdAt: true, verifiedAt: true },
  });
  // This script approves a place as it adds it; an admin's approval comes later.
  const ids = rest.filter((s) => !s.verifiedAt || s.verifiedAt.getTime() - s.createdAt.getTime() < 60_000).map((s) => s.id);
  await prisma.store.updateMany({ where: { id: { in: ids } }, data: { verification: "rejected", verificationNote: NOT_SIGNED_UP_NOTE } });
  return ids.length;
}

/** Give products without a description the sample menu's (matched by the Russian name); a venue's own text stays. */
async function fillDescriptions(prisma: PrismaClient, slugs: string[]) {
  const byName = new Map(Object.keys(items).map((id) => [items[id]!.name, id]));
  for (const row of await prisma.menuItem.findMany({ where: { store: { slug: { in: slugs } }, description: { equals: Prisma.DbNull } }, select: { id: true, name: true } })) {
    const id = byName.get((row.name as { ru?: string }).ru ?? "");
    const description = id && itemTexts(id).description;
    if (description) await prisma.menuItem.update({ where: { id: row.id }, data: { description } });
  }
}

const SHOPS: Record<string, { kind: Kind; ru: string }> = {
  supermarket: { kind: "supermarket", ru: "Супермаркет" },
  convenience: { kind: "grocery", ru: "Магазин у дома" },
  grocery: { kind: "grocery", ru: "Продукты" },
  greengrocer: { kind: "greengrocer", ru: "Овощи и фрукты" },
};

function describe(p: Place, currency: string): { kind: Kind; label: string; shop: boolean } {
  const shop = p.shop ? SHOPS[p.shop] : undefined;
  if (shop) return { kind: shop.kind, label: shop.ru, shop: true };
  const parts = p.cuisine.map((c) => CUISINES[c]).filter((c) => c !== undefined);
  const local: Kind = currency === "AFN" ? "afghan" : "uzbek";
  let kind: Kind = parts.find((c) => c.kind)?.kind ?? AMENITY[p.amenity!]!.kind;
  // A restaurant with no cuisine, or one whose cuisine has no menu of its own, serves the local food.
  if (p.amenity === "restaurant" && !parts.some((c) => c.kind)) kind = local;
  if (kind === "uzbek" && currency === "AFN") kind = "afghan";
  const labels = [...new Set(parts.map((c) => c.ru).filter((s): s is string => !!s))].slice(0, 3);
  return { kind, label: labels.length ? labels.join(" · ") : AMENITY[p.amenity!]!.ru, shop: false };
}

const DAYS: Record<string, Weekday> = { Mo: "mon", Tu: "tue", We: "wed", Th: "thu", Fr: "fri", Sa: "sat", Su: "sun" };
const ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** The simple OpenStreetMap opening_hours forms ("24/7", "Mo-Fr 09:00-18:00; Sa,Su 10:00-23:00", "off"); anything else → null. */
export function parseOpeningHours(raw: string | undefined): Record<Weekday, Interval[]> | null {
  if (!raw) return null;
  const s = raw.trim();
  if (s === "24/7") return null; // null hours = always open
  const week = Object.fromEntries(WEEKDAYS.map((d) => [d, [] as Interval[]])) as Record<Weekday, Interval[]>;
  let any = false;
  for (const rule of s.split(";").map((r) => r.trim()).filter(Boolean)) {
    const m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?\s*)+)?\s*(.+)$/.exec(rule);
    if (!m) return null;
    const days = new Set<Weekday>();
    if (m[1]) {
      for (const part of m[1].split(",").map((p) => p.trim()).filter(Boolean)) {
        const [a, b] = part.split("-");
        if (!DAYS[a!] || (b && !DAYS[b])) return null;
        const from = ORDER.indexOf(DAYS[a!]!), to = b ? ORDER.indexOf(DAYS[b]!) : from;
        for (let i = from; ; i = (i + 1) % 7) {
          days.add(ORDER[i]!);
          if (i === to) break;
        }
      }
    } else ORDER.forEach((d) => days.add(d));
    const times = m[2]!.trim();
    let intervals: Interval[] = [];
    if (times !== "off" && times !== "closed") {
      for (const t of times.split(",").map((x) => x.trim())) {
        const tm = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\+?$/.exec(t);
        if (!tm) return null;
        const hhmm = (h: string, mm: string) => `${String(Number(h) % 24).padStart(2, "0")}:${mm}`;
        intervals.push([hhmm(tm[1]!, tm[2]!), hhmm(tm[3]!, tm[4]!)]);
      }
      // "00:00-24:00" and the like: the whole day.
      intervals = intervals.map(([a, b]) => (a === b ? ["00:00", "23:59"] : [a, b]));
    }
    for (const d of days) week[d] = intervals; // a later rule overrides an earlier one, as in OSM
    any = true;
  }
  return any ? week : null;
}

const DEFAULT_HOURS = { daily: [["09:00", "23:00"]] };

export async function seedRealVenues(prisma: PrismaClient) {
  const stock = new Set((data.venues as { imageUrl: string }[]).map((v) => v.imageUrl));
  const cities = await prisma.city.findMany({ orderBy: { id: "asc" } });
  for (const city of cities) {
    const places = ((osm.cities as Record<string, Place[]>)[city.id] ?? []) as Place[];
    const m = MONEY[city.currency];
    if (!places.length || !m) {
      console.log(`${city.id}: no real venues${m ? "" : ` (${city.currency} has no sample prices)`}`);
      continue;
    }
    const pick = SHOWCASE[city.id];
    const shown = pick ? [slugOf(city.id, pick.eat), slugOf(city.id, pick.shop)] : [];
    let added = 0;
    for (const p of places) {
      const slug = slugOf(city.id, p.osm);
      if (SKIP.test(p.name)) {
        await prisma.store.updateMany({ where: { slug, verification: "approved" }, data: { verification: "rejected", verificationNote: SKIPPED_NOTE } });
        continue;
      }
      const { kind, label, shop } = describe(p, city.currency);
      const existing = await prisma.store.findUnique({ where: { slug }, select: { id: true, imageUrl: true } });
      if (existing) {
        // Places added with one shared stock photo per kind get their own, unless an admin or the venue changed it.
        if (stock.has(existing.imageUrl)) await prisma.store.update({ where: { id: existing.id }, data: { imageUrl: p.photo ?? photoFor(p.osm, kind) } });
        continue;
      }
      if (!shown.includes(slug)) continue;
      const k = KINDS[kind];
      const address = [p.street, p.housenumber].filter(Boolean).join(", ");
      const parsed = parseOpeningHours(p.openingHours);
      const hours = p.openingHours === "24/7" ? null : (parsed ?? normalizeHours(DEFAULT_HOURS));
      const partner = await prisma.partner.create({ data: { name: p.name, type: shop ? "shop" : "restaurant" } });
      const store = await prisma.store.create({
        data: {
          slug, partnerId: partner.id, cityId: city.id, name: p.name,
          cuisine: cuisine(label),
          address: address ? { ru: address } : { ru: "" },
          lat: p.lat, lng: p.lng, imageUrl: p.photo ?? photoFor(p.osm, kind), priceLevel: k.level,
          minOrder: price(500, m), phone: (p.phone ?? "").split(";")[0]!.trim(),
          verifiedAt: new Date(),
          hours: (hours ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
      await addMenu(prisma, store.id, [...k.menu], 1, m);
      added++;
    }
    if (added) await prisma.city.update({ where: { id: city.id }, data: { active: true } });

    // Hide the prototype's demo venues: customers see only approved venues.
    const demo = (data.venues as { slug: string }[]).map((v) => `${city.id}-${v.slug}`);
    const hidden = await prisma.store.updateMany({
      where: { slug: { in: demo }, verification: "approved" },
      data: { verification: "rejected", verificationNote: HIDDEN_NOTE },
    });
    const others = await hideOthers(prisma, city.id, shown);
    await fillDescriptions(prisma, shown);
    const visible = await prisma.store.findMany({
      where: { cityId: city.id, verification: "approved" }, orderBy: { slug: "asc" },
      select: { name: true, items: { select: { imageUrl: true, description: true } } },
    });
    console.log(`${city.id}: ${added} real venues added, ${hidden.count} demo venues and ${others} real venues hidden`);
    for (const s of visible) {
      console.log(`  customers see: ${s.name}, ${s.items.length} products, ${s.items.filter((i) => i.imageUrl).length} with a photo, ${s.items.filter((i) => i.description).length} with a description`);
    }
  }
}

/** Copies of the Unsplash photos in use, served by the web panel at /stock/<id>.jpg (apps/web/public/stock). */
const STOCK_DIR = join(__dirname, "../../web/public/stock");
const UNSPLASH = "https://images.unsplash.com/photo-";

/**
 * Point venue and dish photos at our own copies on the web domain: phones on networks that block
 * images.unsplash.com (seen on Russian mobile networks) still see them. Only Unsplash links we have a copy of change.
 */
export async function localizePhotos(prisma: PrismaClient, webUrl: string) {
  const base = webUrl.replace(/\/$/, "");
  const urls = [
    ...(await prisma.store.findMany({ where: { imageUrl: { startsWith: UNSPLASH } }, select: { imageUrl: true }, distinct: ["imageUrl"] })),
    ...(await prisma.menuItem.findMany({ where: { imageUrl: { startsWith: UNSPLASH } }, select: { imageUrl: true }, distinct: ["imageUrl"] })),
  ].map((r) => r.imageUrl);
  let changed = 0;
  for (const url of new Set(urls)) {
    const id = /^https:\/\/images\.unsplash\.com\/photo-([0-9a-f]+-[0-9a-f]+)/.exec(url)?.[1];
    if (!id || !existsSync(join(STOCK_DIR, `${id}.jpg`))) continue;
    const local = `${base}/stock/${id}.jpg`;
    changed += (await prisma.store.updateMany({ where: { imageUrl: url }, data: { imageUrl: local } })).count;
    changed += (await prisma.menuItem.updateMany({ where: { imageUrl: url }, data: { imageUrl: local } })).count;
  }
  console.log(`photos: ${changed} moved to ${base}/stock`);
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedRealVenues(prisma)
    .then(() => (process.env.WEB_URL ? localizePhotos(prisma, process.env.WEB_URL) : console.log("photos: WEB_URL not set, left on Unsplash")))
    .then(() => console.log("Real venues ready"))
    .finally(() => prisma.$disconnect());
}
