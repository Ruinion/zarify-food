import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import type { Currency, User } from "@prisma/client";
import { cityTariff, deliveryFee, discountedPrice, isOpenNow, normalizeHours, orderSlots, type Tariff } from "@zarify/shared";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { distanceKm, etaMinutes } from "../common/geo";
import { notFound, parse } from "../common/http";
import { publicCity, publicStore, roundRating } from "../common/public";
import { deliveryTariffAt, reaches } from "../common/zones";
import { PrismaService } from "../common/prisma.service";
import { MapProviders } from "../geo/providers";


const listQuery = z.object({
  city: z.string().default("samarkand"),
  type: z.enum(["restaurant", "shop"]).optional(),
  tag: z.string().optional(),
  q: z.string().trim().optional(),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  sort: z.enum(["rec", "rating", "time", "price"]).default("rec"),
  /** "true": only venues with free delivery; "false" is the same as leaving it out. */
  freeDelivery: z.enum(["true", "false"]).optional(),
});

const addressBody = z.object({
  label: z.string().max(30).default(""),
  street: z.string().trim().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  entrance: z.string().max(10).default(""),
  floor: z.string().max(10).default(""),
  flat: z.string().max(10).default(""),
  intercom: z.string().max(20).default(""),
  comment: z.string().max(300).default(""),
});

/** Shown as halal: the venue says so, and its certificate, if it has an end date, has not run out. */
const isHalal = (s: { halal: boolean; halalCertUntil: Date | null }) => s.halal && (!s.halalCertUntil || s.halalCertUntil > new Date());

/** A dish as customers see it: `price` (and its options') with the venue's discount; `oldPrice` without, when there is one. */
function withDiscount<O extends { price: number }, G extends { options: O[] }, I extends { price: number; optionGroups: G[] }>(item: I, percent: number, currency: Currency) {
  const now = (price: number) => discountedPrice(price, percent, currency);
  return { ...item, price: now(item.price), oldPrice: percent > 0 ? item.price : null, optionGroups: item.optionGroups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, price: now(o.price) })) })) };
}

@Controller()
export class CatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly maps: MapProviders,
  ) {}

  @Get("cities")
  async cities() {
    const cities = await this.prisma.city.findMany({ where: { active: true } });
    // `map` says how the apps draw this city's maps (provider, tiles, keys).
    return cities.map((c) => ({ ...publicCity(c), tariff: cityTariff(c.tariff as Partial<Tariff> | null), map: this.maps.client(c.mapProvider) }));
  }

  @Get("stores")
  async stores(@Query() query: unknown) {
    const q = parse(listQuery, query);
    const city = await this.prisma.city.findUnique({ where: { id: q.city } });
    if (!city) throw notFound("city_not_found");
    const from = q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : city;
    const stores = await this.prisma.store.findMany({
      where: {
        cityId: city.id,
        verification: "approved",
        partner: q.type ? { type: q.type } : undefined,
        items: q.tag ? { some: { tag: q.tag } } : undefined,
        freeDelivery: q.freeDelivery === "true" || undefined,
        id: q.q ? { in: await this.search(q.q) } : undefined,
      },
      include: { partner: { select: { type: true } } },
    });
    // With the customer's point: their delivery zone's tariff, and whether anything delivers there at all.
    const zone = q.lat != null && q.lng != null ? await deliveryTariffAt(this.prisma, city, { lat: q.lat, lng: q.lng }) : { tariff: cityTariff(city.tariff as Partial<Tariff> | null), zoneId: null, maxKm: null };
    const tariff = zone?.tariff ?? cityTariff(city.tariff as Partial<Tariff> | null);
    const out = stores.map((s) => {
      const km = distanceKm(from, s);
      return {
        id: s.id, slug: s.slug, name: s.name, type: s.partner.type, cuisine: s.cuisine, address: s.address,
        imageUrl: s.imageUrl, rating: roundRating(s.rating), ratingCount: s.ratingCount, priceLevel: s.priceLevel,
        minOrder: s.minOrder, freeDelivery: s.freeDelivery, promoText: s.promoText, halal: isHalal(s), isOpen: s.isOpen && isOpenNow(normalizeHours(s.hours), city.timezone),
        currency: city.currency, distanceKm: km, etaMinutes: etaMinutes(km), deliveryFeeFrom: deliveryFee(0, km, s.freeDelivery, tariff), delivers: reaches(zone, km),
      };
    });
    const sorters = {
      rec: () => 0,
      rating: (a: (typeof out)[0], b: (typeof out)[0]) => b.rating - a.rating,
      time: (a: (typeof out)[0], b: (typeof out)[0]) => a.distanceKm - b.distanceKm,
      price: (a: (typeof out)[0], b: (typeof out)[0]) => a.priceLevel - b.priceLevel,
    };
    return out.sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || sorters[q.sort](a, b));
  }

  /** A venue with its menu. With `lat`/`lng` (the delivery address), `city.tariff` is that address's zone tariff and `delivers` says whether the address gets deliveries. */
  @Get("stores/:idOrSlug")
  async store(@Param("idOrSlug") idOrSlug: string, @Query() query: unknown) {
    const at = parse(z.object({ lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional() }), query);
    const store = await this.prisma.store.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }], verification: "approved" },
      include: {
        city: true,
        partner: { select: { type: true } },
        categories: { orderBy: { sort: "asc" }, include: { items: { orderBy: { sort: "asc" }, include: { optionGroups: { orderBy: { sort: "asc" }, include: { options: { orderBy: { sort: "asc" } } } } } } } },
      },
    });
    if (!store) throw notFound("store_not_found");
    const hours = normalizeHours(store.hours);
    const zone = at.lat != null && at.lng != null ? await deliveryTariffAt(this.prisma, store.city, { lat: at.lat, lng: at.lng }) : undefined;
    const city = { ...publicCity(store.city), tariff: zone?.tariff ?? cityTariff(store.city.tariff as Partial<Tariff> | null) };
    const categories = store.categories.map((c) => ({ ...c, items: c.items.map((i) => withDiscount(i, store.discountPercent, store.city.currency)) }));
    const delivers = zone === undefined || reaches(zone, distanceKm({ lat: at.lat!, lng: at.lng! }, store));
    return { ...publicStore(store), partner: store.partner, categories, halal: isHalal(store), city, hours, isOpen: store.isOpen && isOpenNow(hours, store.city.timezone), delivers };
  }

  /** The hours a customer can order for now, in the venue's time and within its opening hours. */
  @Get("stores/:idOrSlug/slots")
  async slots(@Param("idOrSlug") idOrSlug: string) {
    const store = await this.prisma.store.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }], verification: "approved" },
      select: { hours: true, city: { select: { timezone: true } } },
    });
    if (!store) throw notFound("store_not_found");
    return orderSlots(normalizeHours(store.hours), store.city.timezone);
  }

  /** Promo codes the app advertises. Those a customer can use now: GET orders/promos. */
  @Get("promos")
  promos() {
    return this.prisma.promo.findMany({ where: { active: true, listed: true }, orderBy: { code: "asc" } });
  }

  /** Saved venues: ids, newest first. The app shows them from the venue list it already has. */
  @Get("me/favorites")
  @Auth()
  async favorites(@CurrentUser() user: User) {
    const f = await this.prisma.favorite.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { storeId: true } });
    return f.map((x) => x.storeId);
  }

  @Put("me/favorites/:storeId")
  @Auth()
  async addFavorite(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    if (!(await this.prisma.store.count({ where: { id: storeId, verification: "approved" } }))) throw notFound("store_not_found");
    await this.prisma.favorite.upsert({ where: { userId_storeId: { userId: user.id, storeId } }, create: { userId: user.id, storeId }, update: {} });
    return { ok: true };
  }

  @Delete("me/favorites/:storeId")
  @Auth()
  async removeFavorite(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.prisma.favorite.deleteMany({ where: { userId: user.id, storeId } });
    return { ok: true };
  }

  /** Saved dishes of approved venues, newest first, each with its venue (open now or not) and its add-ons. */
  @Get("me/favorites/items")
  @Auth()
  async favoriteItems(@CurrentUser() user: User) {
    const rows = await this.prisma.favoriteItem.findMany({
      where: { userId: user.id, menuItem: { store: { verification: "approved" } } },
      orderBy: { createdAt: "desc" },
      include: {
        menuItem: {
          include: {
            optionGroups: { orderBy: { sort: "asc" }, include: { options: { orderBy: { sort: "asc" } } } },
            store: { select: { id: true, slug: true, name: true, isOpen: true, hours: true, halal: true, halalCertUntil: true, discountPercent: true, city: { select: { currency: true, timezone: true } } } },
          },
        },
      },
    });
    return rows.map(({ menuItem: { store, ...item } }) => ({
      ...withDiscount(item, store.discountPercent, store.city.currency),
      store: { id: store.id, slug: store.slug, name: store.name, halal: isHalal(store), currency: store.city.currency, isOpen: store.isOpen && isOpenNow(normalizeHours(store.hours), store.city.timezone) },
    }));
  }

  @Put("me/favorites/items/:itemId")
  @Auth()
  async addFavoriteItem(@CurrentUser() user: User, @Param("itemId") menuItemId: string) {
    if (!(await this.prisma.menuItem.count({ where: { id: menuItemId, store: { verification: "approved" } } }))) throw notFound("item_not_found");
    await this.prisma.favoriteItem.upsert({ where: { userId_menuItemId: { userId: user.id, menuItemId } }, create: { userId: user.id, menuItemId }, update: {} });
    return { ok: true };
  }

  @Delete("me/favorites/items/:itemId")
  @Auth()
  async removeFavoriteItem(@CurrentUser() user: User, @Param("itemId") menuItemId: string) {
    await this.prisma.favoriteItem.deleteMany({ where: { userId: user.id, menuItemId } });
    return { ok: true };
  }

  @Get("me/addresses")
  @Auth()
  addresses(@CurrentUser() user: User) {
    return this.prisma.address.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  }

  @Post("me/addresses")
  @Auth()
  addAddress(@CurrentUser() user: User, @Body() body: unknown) {
    return this.prisma.address.create({ data: { ...parse(addressBody, body), userId: user.id } });
  }

  @Delete("me/addresses/:id")
  @Auth()
  async deleteAddress(@CurrentUser() user: User, @Param("id") id: string) {
    const { count } = await this.prisma.address.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw notFound();
    return { ok: true };
  }

  /** Stores whose name, cuisine or any menu item name matches, in any language, ignoring case. */
  private async search(text: string): Promise<string[]> {
    const like = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT s.id FROM "Store" s
      WHERE s.name ILIKE ${like}
         OR EXISTS (SELECT 1 FROM jsonb_each_text(s.cuisine) c WHERE c.value ILIKE ${like})
         OR EXISTS (SELECT 1 FROM "MenuItem" i, jsonb_each_text(i.name) n WHERE i."storeId" = s.id AND n.value ILIKE ${like})`;
    return rows.map((r) => r.id);
  }
}
