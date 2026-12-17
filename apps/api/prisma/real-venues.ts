/**
 * Real restaurants, cafes, fast-food places and grocery shops in our cities (real-venues/real-venues.json, from OpenStreetMap,
 * refreshed by .github/workflows/real-venues.yml), and the prototype's demo venues hidden from customers.
 * deploy/server/deploy.sh runs it on every deploy while REAL_VENUES is on.
 *
 * OpenStreetMap has names, addresses, pins, cuisines, hours and phones, but no menus, photos or prices: each place
 * gets a sample menu that fits its cuisine (shops a sample grocery range), and a stock photo unless the map links a Wikimedia Commons one, until the venue signs up and sends its own.
 * These places have not signed up with Shaeen Adolt, so they are for test orders only.
 *
 * Safe to run again: a place whose slug exists is left alone (an admin's edits stay), and a city is switched on
 * only in the run that first fills it. Data © OpenStreetMap contributors, ODbL 1.0.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { normalizeHours, WEEKDAYS, type Interval, type Weekday } from "@zarify/shared";
import { addMenu, MONEY, price } from "./demo-data";
import data from "./seed-data.json";
import { cuisine } from "./seed";
import osm from "./real-venues/real-venues.json";

type Place = (typeof osm.cities)[keyof typeof osm.cities][number] & { brand?: string; street?: string; housenumber?: string; openingHours?: string; phone?: string; website?: string; photo?: string; amenity?: string; shop?: string };

/** A sample menu (seed-data.json item ids) and photo per kind of place. */
const KINDS = {
  uzbek: { menu: ["plov", "lagman", "shurpa", "mastava", "sh_lamb", "sh_beef", "lyulya", "somsa", "manti", "non", "achik", "chakchak", "gtea", "compote"], photo: "karimbek", level: 2 },
  afghan: { menu: ["toyoshi", "sh_lamb", "lyulya", "tandir", "manti", "shurpa", "achik", "navat", "dates", "gtea", "ayran"], photo: "dastarkhan", level: 2 },
  grill: { menu: ["sh_lamb", "sh_beef", "lyulya", "tandir", "steak", "chicken", "achik", "eggplant", "non", "gtea", "ayran"], photo: "kupola", level: 3 },
  pizza: { menu: ["pizza_m", "pizza_b", "pasta", "caesar", "greek", "fries", "lemonade", "latte"], photo: "magistr", level: 2 },
  fastfood: { menu: ["burger", "dburger", "lavash", "fries", "caesar", "lemonade", "compote"], photo: "evos", level: 1 },
  cafe: { menu: ["latte", "cappu", "croissant", "pancakes", "napoleon", "chakchak", "caesar", "btea", "lemonade"], photo: "norgis", level: 2 },
  georgian: { menu: ["khach", "khinkali", "sh_lamb", "chicken", "greek", "eggplant", "napoleon", "lemonade", "btea"], photo: "sogdiana", level: 3 },
  supermarket: { menu: ["p_non", "p_ban", "p_app", "p_tom", "p_cuc", "p_egg", "p_milk", "p_butter", "p_rice", "p_oil", "p_spag", "p_coke", "p_water", "p_juice", "p_tea", "p_coffee", "p_nutella", "p_alpen", "p_snick", "p_lays"], photo: "korzinka", level: 2 },
  grocery: { menu: ["p_non", "p_egg", "p_milk", "p_butter", "p_rice", "p_oil", "p_coke", "p_water", "p_juice", "p_tea", "p_alpen", "p_snick", "p_lays"], photo: "havas", level: 1 },
  greengrocer: { menu: ["p_ban", "p_app", "p_tom", "p_cuc", "p_non", "p_water", "p_juice"], photo: "makro", level: 1 },
  european: { menu: ["caesar", "greek", "pasta", "steak", "chicken", "napoleon", "pancakes", "latte", "lemonade", "btea"], photo: "platan", level: 3 },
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
  const photos = Object.fromEntries((data.venues as { slug: string; imageUrl: string }[]).map((v) => [v.slug, v.imageUrl]));
  const cities = await prisma.city.findMany({ orderBy: { id: "asc" } });
  for (const city of cities) {
    const places = ((osm.cities as Record<string, Place[]>)[city.id] ?? []) as Place[];
    const m = MONEY[city.currency];
    if (!places.length || !m) {
      console.log(`${city.id}: no real venues${m ? "" : ` (${city.currency} has no sample prices)`}`);
      continue;
    }
    let added = 0;
    for (const p of places) {
      const slug = `${city.id}-osm-${p.osm.replace("/", "-")}`;
      if (SKIP.test(p.name)) {
        await prisma.store.updateMany({ where: { slug, verification: "approved" }, data: { verification: "rejected", verificationNote: SKIPPED_NOTE } });
        continue;
      }
      if (await prisma.store.findUnique({ where: { slug } })) continue;
      const { kind, label, shop } = describe(p, city.currency);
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
          lat: p.lat, lng: p.lng, imageUrl: p.photo ?? photos[k.photo] ?? "", priceLevel: k.level,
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
    console.log(`${city.id}: ${added} real venues added, ${hidden.count} demo venues hidden`);
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedRealVenues(prisma)
    .then(() => console.log("Real venues ready"))
    .finally(() => prisma.$disconnect());
}
