/**
 * Demo catalog for trying production before real venues sign up: the prototype's 18 restaurants and shops
 * (seed-data.json) in every UZS and AFN city, a platform courier per city, and tariffs in the city's currency.
 * deploy/server/deploy.sh runs it on every deploy while DEMO_DATA is on.
 *
 * Safe to run again: a venue whose slug exists is left alone, and a city is switched on only in the run that
 * first fills it, so a city an admin switched off stays off. Tariffs are set only where the city has none.
 * Prices in seed-data.json are US cents; they are converted at a rough rate and rounded.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { normalizeHours, type Tariff } from "@zarify/shared";
import data from "./seed-data.json";
import { categoryName, cuisine, itemTexts, items, optionText, position, text, type Venue } from "./seed";
import i18n from "./seed-i18n.json";

export type Money = {
  /** Minor units per US cent, roughly. */
  rate: number;
  /** Round prices to this many minor units. */
  step: number;
  tariff: Tariff;
  cashLimit: number;
};

/** By currency; cities in other currencies are skipped. Amounts in minor units. */
export const MONEY: Record<string, Money> = {
  UZS: {
    rate: 8000, // about 12 000 so'm to the dollar, set lower so menus read like local prices
    step: 100_000, // 1 000 so'm
    tariff: {
      baseDeliveryFee: 1_000_000, includedKm: 1.5, perKmFee: 200_000, freeDeliveryFrom: 25_000_000,
      serviceFee: 300_000, courierBasePay: 1_500_000, courierPerKm: 150_000,
    },
    cashLimit: 100_000_000, // 1 000 000 so'm
  },
  AFN: {
    rate: 40,
    step: 500, // 5 ؋
    tariff: {
      baseDeliveryFee: 5_000, includedKm: 1.5, perKmFee: 1_000, freeDeliveryFrom: 150_000,
      serviceFee: 1_000, courierBasePay: 7_000, courierPerKm: 700,
    },
    cashLimit: 1_000_000, // 10 000 ؋
  },
};

/** A test courier in each city; they sign in with ADMIN_CODE (TEST_PHONES in the Deploy workflow). Tashkent's is in test-users.sql. */
export const DEMO_COURIERS: Record<string, string> = {
  samarkand: "+998000000004",
  bukhara: "+998000000005",
  kabul: "+998000000006",
  herat: "+998000000007",
  "mazar-i-sharif": "+998000000008",
};
/** The test venue owner (test-users.sql) also runs these Tashkent demo venues. */
const OWNER_PHONE = "+998000000003";
const OWNED = ["tashkent-platan", "tashkent-korzinka"];

export const price = (cents: number, m: Money) => (cents <= 0 ? 0 : Math.max(m.step, Math.round((cents * m.rate) / m.step) * m.step));

/** A venue's menu from seed-data.json items (ids), with the demo sizes and extras on dishes that have them. */
export async function addMenu(prisma: PrismaClient, storeId: string, menu: string[], multiplier: number, m: Money) {
  const cats: string[] = [];
  for (const id of menu) if (!cats.includes(items[id]!.category)) cats.push(items[id]!.category);
  for (const [ci, cat] of cats.entries()) {
    const category = await prisma.menuCategory.create({ data: { storeId, name: categoryName(cat), sort: ci } });
    await prisma.menuItem.createMany({
      data: menu
        .filter((id) => items[id]!.category === cat)
        .map((id, sort) => {
          const it = items[id]!;
          return {
            storeId, categoryId: category.id, ...itemTexts(id), unit: it.unit as "pcs" | "kg",
            price: price(it.price * multiplier, m), imageUrl: it.imageUrl, emoji: it.emoji, tag: it.tag, sort,
          };
        }),
    });
  }
  const byTag = data.options as Record<string, { name: string; min: number; max: number; options: { name: string; price: number }[] }[]>;
  const dishes = await prisma.menuItem.findMany({ where: { storeId, unit: "pcs", tag: { in: Object.keys(byTag) } } });
  for (const dish of dishes) {
    for (const [sort, g] of byTag[dish.tag]!.entries()) {
      await prisma.menuOptionGroup.create({
        data: {
          itemId: dish.id, name: optionText(g.name), min: g.min, max: g.max, sort,
          options: { create: g.options.map((o, oi) => ({ name: optionText(o.name), price: price(o.price * multiplier, m), sort: oi })) },
        },
      });
    }
  }
}

async function addVenue(prisma: PrismaClient, city: { id: string; lat: number; lng: number }, v: Venue, i: number, m: Money) {
  const slug = `${city.id}-${v.slug}`;
  if (await prisma.store.findUnique({ where: { slug } })) return false;
  const name = (i18n.storeNames as Record<string, string>)[v.slug] ?? v.name;
  const partner = await prisma.partner.create({ data: { name, type: v.type as "restaurant" | "shop" } });
  const store = await prisma.store.create({
    data: {
      slug, partnerId: partner.id, cityId: city.id, name,
      cuisine: cuisine(v.cuisine),
      address: text(v.address, (i18n.addresses as Record<string, Record<string, string>>)[v.slug]),
      promoText: v.promoText ? text(v.promoText, (i18n.promoTexts as Record<string, Record<string, string>>)[v.promoText]) : undefined,
      ...position(i, v.distanceKm, city), imageUrl: v.imageUrl, rating: v.rating, ratingCount: v.ratingCount,
      priceLevel: v.priceLevel, minOrder: price(v.minOrder, m), freeDelivery: v.freeDelivery, discountPercent: v.discountPercent,
      verifiedAt: new Date(),
      hours: normalizeHours({ daily: [["08:00", "23:00"]], fri_break: ["12:30", "13:30"] }) as Prisma.InputJsonValue,
    },
  });
  await addMenu(prisma, store.id, v.menu, v.priceMultiplier, m);
  return true;
}

export async function seedDemo(prisma: PrismaClient) {
  const cities = await prisma.city.findMany({ orderBy: { id: "asc" } });
  for (const city of cities) {
    const m = MONEY[city.currency];
    if (!m) {
      console.log(`${city.id}: ${city.currency} has no demo prices, skipped`);
      continue;
    }
    if (city.tariff === null) await prisma.city.update({ where: { id: city.id }, data: { tariff: { ...m.tariff } } });

    let added = 0;
    for (const [i, v] of (data.venues as Venue[]).entries()) if (await addVenue(prisma, city, v, i, m)) added++;
    if (added) await prisma.city.update({ where: { id: city.id }, data: { active: true } });

    const phone = DEMO_COURIERS[city.id];
    if (phone) {
      const user = await prisma.user.upsert({
        where: { phone }, create: { phone, name: `Test Courier ${city.id}`, role: "courier" }, update: { role: "courier", blocked: false },
      });
      await prisma.courier.upsert({
        where: { userId: user.id },
        create: { userId: user.id, kind: "platform", cityId: city.id, status: "active", vehicle: "scooter", cashLimit: m.cashLimit },
        update: { status: "active" },
      });
    }
    // Couriers made with the schema's default cash limit (100 in minor units) can't carry a cash order here.
    await prisma.courier.updateMany({ where: { cityId: city.id, cashLimit: 10000 }, data: { cashLimit: m.cashLimit } });
    console.log(`${city.id}: ${added} venues added${added ? ", switched on" : ""}`);
  }

  // test-users.sql priced its dishes as whole som; prices are in minor units (tiyin).
  await prisma.menuItem.updateMany({ where: { storeId: "test-store", price: { lt: 100_000 } }, data: { price: { multiply: 100 } } });

  const owner = await prisma.user.findUnique({ where: { phone: OWNER_PHONE } });
  if (owner) {
    for (const s of await prisma.store.findMany({ where: { slug: { in: OWNED } } })) {
      await prisma.storeStaff.upsert({
        where: { userId_storeId: { userId: owner.id, storeId: s.id } }, create: { userId: owner.id, storeId: s.id, role: "owner" }, update: {},
      });
    }
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedDemo(prisma)
    .then(() => console.log("Demo data ready"))
    .finally(() => prisma.$disconnect());
}
