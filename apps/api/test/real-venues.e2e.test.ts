import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import osm from "../prisma/real-venues/real-venues.json";
import { NOT_SIGNED_UP_NOTE, seedRealVenues, SHOWCASE } from "../prisma/real-venues";
import { login, setupApp } from "./helpers";

const CITY = "samarkand";
const slug = (id: string) => `${CITY}-osm-${id.replace("/", "-")}`;
const shown = Object.values(SHOWCASE[CITY]!).map(slug);

describe("places from the map", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  /** A place added by an earlier deploy, before most of them were hidden. */
  const place = async (id: string, verifiedAt = new Date()) => {
    const partner = await prisma.partner.create({ data: { name: id, type: "restaurant" } });
    return prisma.store.create({ data: { slug: slug(id), partnerId: partner.id, cityId: CITY, name: id, cuisine: {}, address: {}, lat: 39.6, lng: 66.9, verifiedAt } });
  };
  const status = async (id: string) => (await prisma.store.findUniqueOrThrow({ where: { slug: slug(id) } })).verification;

  beforeAll(async () => {
    ({ app, prisma } = await setupApp());
    await prisma.city.update({ where: { id: CITY }, data: { currency: "UZS" } });
  });
  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it("names a place to eat and a shop from the list in every city", () => {
    expect(Object.keys(SHOWCASE).sort()).toEqual(Object.keys(osm.cities).sort());
    for (const [city, pick] of Object.entries(SHOWCASE)) {
      const places = (osm.cities as unknown as Record<string, { osm: string; shop?: string; amenity?: string }[]>)[city]!;
      expect(places.find((p) => p.osm === pick.eat)?.amenity, city).toBeTruthy();
      expect(places.find((p) => p.osm === pick.shop)?.shop, city).toBeTruthy();
    }
  });

  it("shows customers two of them, with a photo and a description on every product, and hides the rest", async () => {
    await place("node/1");
    await place("node/2", new Date(Date.now() + 3600_000)); // approved by an admin after it was added
    const run = await place("node/3");
    const { user } = await login(app, "+998901112233");
    await prisma.storeStaff.create({ data: { userId: user.id, storeId: run.id, role: "owner" } });

    await seedRealVenues(prisma);
    expect(await status("node/1")).toBe("rejected");
    expect((await prisma.store.findUniqueOrThrow({ where: { slug: slug("node/1") } })).verificationNote).toBe(NOT_SIGNED_UP_NOTE);
    expect(await status("node/2")).toBe("approved");
    expect(await status("node/3")).toBe("approved");

    const stores = await prisma.store.findMany({ where: { slug: { startsWith: `${CITY}-osm-` }, verification: "approved" }, include: { items: true } });
    expect(stores.map((s) => s.slug).sort()).toEqual([...shown, slug("node/2"), slug("node/3")].sort());
    for (const s of stores.filter((s) => shown.includes(s.slug))) {
      expect(s.items.length).toBeGreaterThanOrEqual(14);
      for (const i of s.items) expect([i.imageUrl, (i.description as { fa?: string } | null)?.fa].every(Boolean), JSON.stringify(i.name)).toBe(true);
    }
    await request(app.getHttpServer()).get(`/v1/stores/${slug("node/1")}`).expect(404);
    await request(app.getHttpServer()).get(`/v1/stores/${shown[0]}`).expect(200);
  });

  it("fills in missing descriptions on a later run, adds nothing twice and keeps an admin's decisions", async () => {
    const shop = await prisma.store.findUniqueOrThrow({ where: { slug: shown[1] }, include: { items: true } });
    const [a, b] = shop.items;
    await prisma.$executeRaw`UPDATE "MenuItem" SET description = NULL WHERE id = ${a!.id}`;
    await prisma.menuItem.update({ where: { id: b!.id }, data: { description: { ru: "Своё" } } });
    await prisma.store.update({ where: { slug: shown[0] }, data: { verification: "rejected" } });
    const before = await prisma.store.count();

    await seedRealVenues(prisma);
    expect(await prisma.store.count()).toBe(before);
    expect((await prisma.menuItem.findUniqueOrThrow({ where: { id: a!.id } })).description).toEqual(a!.description);
    expect((await prisma.menuItem.findUniqueOrThrow({ where: { id: b!.id } })).description).toEqual({ ru: "Своё" });
    expect((await prisma.store.findUniqueOrThrow({ where: { slug: shown[0] } })).verification).toBe("rejected");
  });
});
