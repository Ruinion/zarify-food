/**
 * Development seed: the Samarkand demo catalog from the prototype (docs/prototype/ZarifyFood.html),
 * plus demo accounts matching the prototype's demo logins. Not for production.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import data from "./seed-data.json";

type Venue = (typeof data.venues)[number];
type Item = { name: string; description: string; weightLabel: string; unit: string; price: number; category: string; tag: string; emoji: string; imageUrl: string };
const items = data.items as Record<string, Item>;

export const DEMO = {
  admin: "+998111111111",
  courier: "+998222222222",
  partner: "+998333333333",
  partnerStore: "platan",
  ownCourier: "+998444444444",
  ownCourierStore: "kyzyl",
};

/** Place venues around the city centre at their prototype distance, at a fixed angle per venue. */
function position(i: number, km: number) {
  const angle = (i * 137.5 * Math.PI) / 180;
  const dLat = (km / 111.32) * Math.cos(angle);
  const dLng = (km / (111.32 * Math.cos((data.city.lat * Math.PI) / 180))) * Math.sin(angle);
  return { lat: data.city.lat + dLat, lng: data.city.lng + dLng };
}

export async function seed(prisma: PrismaClient) {
  const c = data.city;
  await prisma.city.upsert({
    where: { id: c.id },
    create: { ...c, currency: c.currency as "USD" },
    update: { ...c, currency: c.currency as "USD" },
  });

  for (const p of data.promos) {
    const row = { title: { ru: p.title }, kind: p.kind, percent: p.percent, maxDiscount: p.maxDiscount, weekday: p.weekday };
    await prisma.promo.upsert({ where: { code: p.code }, create: { code: p.code, ...row }, update: row });
  }

  for (const [i, v] of (data.venues as Venue[]).entries()) {
    if (await prisma.store.findUnique({ where: { slug: v.slug } })) continue;
    const partner = await prisma.partner.create({ data: { name: v.name, type: v.type as "restaurant" | "shop" } });
    const store = await prisma.store.create({
      data: {
        slug: v.slug, partnerId: partner.id, cityId: c.id, name: v.name, cuisine: { ru: v.cuisine }, address: v.address,
        ...position(i, v.distanceKm), imageUrl: v.imageUrl, rating: v.rating, ratingCount: v.ratingCount,
        priceLevel: v.priceLevel, minOrder: v.minOrder, freeDelivery: v.freeDelivery, discountPercent: v.discountPercent,
        promoText: v.promoText ? { ru: v.promoText } : undefined,
        deliveryMode: v.slug === DEMO.ownCourierStore ? "own" : "platform",
        hours: { daily: [["08:00", "23:00"]], fri_break: ["12:30", "13:30"] },
      },
    });
    const cats: string[] = [];
    for (const id of v.menu) if (!cats.includes(items[id]!.category)) cats.push(items[id]!.category);
    for (const [ci, cat] of cats.entries()) {
      const category = await prisma.menuCategory.create({ data: { storeId: store.id, name: { ru: cat }, sort: ci } });
      const rows: Prisma.MenuItemCreateManyInput[] = v.menu
        .filter((id) => items[id]!.category === cat)
        .map((id, sort) => {
          const it = items[id]!;
          return {
            storeId: store.id, categoryId: category.id, name: { ru: it.name },
            description: it.description ? { ru: it.description } : undefined, weightLabel: it.weightLabel,
            unit: it.unit as "pcs" | "kg", price: Math.round(it.price * v.priceMultiplier), imageUrl: it.imageUrl,
            emoji: it.emoji, tag: it.tag, sort,
          };
        });
      await prisma.menuItem.createMany({ data: rows });
    }
  }

  const store = (slug: string) => prisma.store.findUniqueOrThrow({ where: { slug } });
  await prisma.user.upsert({ where: { phone: DEMO.admin }, create: { phone: DEMO.admin, name: "Admin", role: "admin" }, update: {} });
  const courier = await prisma.user.upsert({ where: { phone: DEMO.courier }, create: { phone: DEMO.courier, name: "Азамат", role: "courier" }, update: {} });
  await prisma.courier.upsert({ where: { userId: courier.id }, create: { userId: courier.id, status: "active", vehicle: "Мопед" }, update: {} });
  const own = await prisma.user.upsert({ where: { phone: DEMO.ownCourier }, create: { phone: DEMO.ownCourier, name: "Бобур", role: "courier" }, update: {} });
  const ownStore = await store(DEMO.ownCourierStore);
  await prisma.courier.upsert({ where: { userId: own.id }, create: { userId: own.id, kind: "store", storeId: ownStore.id, status: "active" }, update: {} });
  const staff = await prisma.user.upsert({ where: { phone: DEMO.partner }, create: { phone: DEMO.partner, name: "Менеджер", role: "store_staff" }, update: {} });
  for (const slug of [DEMO.partnerStore, DEMO.ownCourierStore]) {
    const s = await store(slug);
    await prisma.storeStaff.upsert({ where: { userId_storeId: { userId: staff.id, storeId: s.id } }, create: { userId: staff.id, storeId: s.id }, update: {} });
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seed(prisma)
    .then(() => console.log("Seeded"))
    .finally(() => prisma.$disconnect());
}
