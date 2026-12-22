import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseInterceptors } from "@nestjs/common";
import { Currency, Prisma } from "@prisma/client";
import { ACTIVE_STATUSES, cityTariff, DEFAULT_CASH_RULES, NO_SHOW_DAYS, type Tariff } from "@zarify/shared";
import { z } from "zod";
import { Auth } from "../auth/auth.guard";
import { bad, notFound, parse } from "../common/http";
import { clean, localized } from "../common/localized";
import { PrismaService } from "../common/prisma.service";
import { MapProviders } from "../geo/providers";
import { AuditInterceptor } from "./audit.interceptor";

const phone = z.string().regex(/^\+[1-9]\d{7,14}$/, "phone_invalid");
const timezone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "timezone_invalid");
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug_invalid").min(2).max(60);

const money = z.number().int().min(0).max(1_000_000_000);
/** Delivery prices in the city's currency, minor units. */
const tariff = z.object({
  baseDeliveryFee: money,
  includedKm: z.number().min(0).max(50),
  perKmFee: money,
  freeDeliveryFrom: money,
  serviceFee: money,
  courierBasePay: money,
  courierPerKm: money,
});

/** No defaults: a PATCH changes only what it sends. */
const zoneBody = z.object({
  name: localized,
  polygon: z.array(z.object({ lat, lng })).min(3).max(300),
  tariff: tariff.nullable(),
  active: z.boolean(),
  sort: z.number().int().min(0).max(1000),
});

const cityBody = z.object({
  id: slug,
  name: localized,
  currency: z.enum(Currency),
  timezone,
  phoneCode: z.string().regex(/^\+\d{1,4}$/),
  lat,
  lng,
  active: z.boolean(),
  tariff,
  mapProvider: z.enum(["osm", "yandex"]),
  newCustomerCashMax: money,
  noShowsToBlockCash: z.number().int().min(0).max(20),
  /** null: the usual limit of the currency. */
  courierCashLimit: money.min(1).nullable(),
  /** Where the city has no delivery zones: the farthest address from a venue. */
  maxDeliveryKm: z.number().int().min(1).max(200),
});

const partnerBody = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(["restaurant", "shop"]),
  commissionPercent: z.number().int().min(0).max(100),
});
const newPartner = partnerBody.extend({ commissionPercent: partnerBody.shape.commissionPercent.default(15) });

/** The venue's public profile, as admins edit it (no defaults: a PATCH changes only what it sends). */
const storeProfile = z.object({
  name: z.string().trim().min(1).max(120),
  cuisine: localized,
  address: localized,
  lat,
  lng,
  imageUrl: z.union([z.string().url(), z.literal("")]),
  priceLevel: z.number().int().min(1).max(4),
  minOrder: z.number().int().min(0),
  freeDelivery: z.boolean(),
  discountPercent: z.number().int().min(0).max(90),
  promoText: localized.nullable(),
  halal: z.boolean(),
  halalCertUntil: z.coerce.date().nullable(),
  deliveryMode: z.enum(["platform", "own"]),
});
const newStore = storeProfile.partial().required({ name: true, cuisine: true, address: true, lat: true, lng: true });

/** Admin web: cities, partners and new venues, users, and the audit log. */
@Controller("admin")
@Auth("admin")
@UseInterceptors(AuditInterceptor)
export class AdminManageController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly maps: MapProviders,
  ) {}

  // ---------- cities ----------

  @Get("cities")
  async cities() {
    const cities = await this.prisma.city.findMany({ orderBy: { id: "asc" }, include: { _count: { select: { stores: true } } } });
    // Fields added to tariffs later get their defaults; a city without a tariff stays null.
    return cities.map((c) => ({ ...c, tariff: c.tariff ? cityTariff(c.tariff as Partial<Tariff>) : null, map: this.maps.client(c.mapProvider) }));
  }

  /** Which map providers can be chosen for a city, and whether their keys are set (a city on an unset one falls back to osm). */
  @Get("map-providers")
  mapProviders() {
    return (["osm", "yandex"] as const).map((id) => ({ id, ...this.maps.status(id) }));
  }

  @Post("cities")
  async addCity(@Body() body: unknown) {
    const b = parse(
      cityBody.extend({
        active: z.boolean().default(true),
        mapProvider: cityBody.shape.mapProvider.default("osm"),
        newCustomerCashMax: money.default(DEFAULT_CASH_RULES.newCustomerCashMax),
        noShowsToBlockCash: cityBody.shape.noShowsToBlockCash.default(DEFAULT_CASH_RULES.noShowsToBlockCash),
        courierCashLimit: cityBody.shape.courierCashLimit.default(null),
        maxDeliveryKm: cityBody.shape.maxDeliveryKm.default(15),
      }),
      body,
    );
    if (await this.prisma.city.count({ where: { id: b.id } })) throw bad("city_exists");
    return this.prisma.city.create({ data: { ...b, name: clean(b.name) } });
  }

  @Patch("cities/:id")
  async updateCity(@Param("id") id: string, @Body() body: unknown) {
    const b = parse(cityBody.omit({ id: true }).partial(), body);
    if (b.currency) {
      // Prices and ledgers are in the city's currency: it can't change once there are orders.
      const city = await this.prisma.city.findUnique({ where: { id } });
      if (city && city.currency !== b.currency && (await this.prisma.order.count({ where: { cityId: id } }))) throw bad("city_currency_locked");
    }
    return this.prisma.city.update({ where: { id }, data: { ...b, name: b.name ? clean(b.name) : undefined } });
  }

  // ---------- delivery zones ----------

  @Get("cities/:id/zones")
  async zones(@Param("id") cityId: string) {
    if (!(await this.prisma.city.count({ where: { id: cityId } }))) throw notFound("city_not_found");
    return this.prisma.deliveryZone.findMany({ where: { cityId }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  }

  @Post("cities/:id/zones")
  async addZone(@Param("id") cityId: string, @Body() body: unknown) {
    const b = parse(zoneBody.extend({ tariff: zoneBody.shape.tariff.default(null), active: zoneBody.shape.active.default(true), sort: zoneBody.shape.sort.optional() }), body);
    if (!(await this.prisma.city.count({ where: { id: cityId } }))) throw notFound("city_not_found");
    const last = await this.prisma.deliveryZone.aggregate({ where: { cityId }, _max: { sort: true } });
    return this.prisma.deliveryZone.create({
      data: { ...b, cityId, name: clean(b.name), sort: b.sort ?? (last._max.sort ?? -1) + 1, tariff: b.tariff ?? Prisma.DbNull },
    });
  }

  @Patch("zones/:id")
  async updateZone(@Param("id") id: string, @Body() body: unknown) {
    const b = parse(zoneBody.partial(), body);
    if (!(await this.prisma.deliveryZone.count({ where: { id } }))) throw notFound("zone_not_found");
    const { tariff: t, name, ...rest } = b;
    return this.prisma.deliveryZone.update({
      where: { id },
      data: { ...rest, ...(name ? { name: clean(name) } : {}), ...(t === undefined ? {} : { tariff: t ?? Prisma.DbNull }) },
    });
  }

  @Delete("zones/:id")
  @HttpCode(200)
  async removeZone(@Param("id") id: string) {
    const { count } = await this.prisma.deliveryZone.deleteMany({ where: { id } });
    if (!count) throw notFound("zone_not_found");
    return { ok: true };
  }

  // ---------- partners ----------

  @Get("partners")
  partners() {
    return this.prisma.partner.findMany({ orderBy: { name: "asc" }, include: { stores: { select: { id: true, name: true, slug: true } } } });
  }

  @Post("partners")
  addPartner(@Body() body: unknown) {
    return this.prisma.partner.create({ data: parse(newPartner, body) });
  }

  @Patch("partners/:id")
  updatePartner(@Param("id") id: string, @Body() body: unknown) {
    return this.prisma.partner.update({ where: { id }, data: parse(partnerBody.partial(), body) });
  }

  // ---------- venues ----------

  /** A new venue starts closed, with no menu; its owner (if given) can sign in to the partner web at once. */
  @Post("stores")
  async addStore(@Body() body: unknown) {
    const b = parse(
      newStore.extend({
        slug,
        cityId: z.string(),
        partnerId: z.string().optional(),
        partner: newPartner.optional(),
        owner: z.object({ phone, name: z.string().trim().min(1).max(60) }).optional(),
      }),
      body,
    );
    if (!b.partnerId && !b.partner) throw bad("partner_required");
    if (!(await this.prisma.city.count({ where: { id: b.cityId } }))) throw bad("city_not_found");
    if (await this.prisma.store.count({ where: { slug: b.slug } })) throw bad("slug_taken");
    if (b.owner) {
      const u = await this.prisma.user.findUnique({ where: { phone: b.owner.phone } });
      if (u && u.role !== "customer" && u.role !== "store_staff") throw bad("already_has_role", { role: u.role });
    }
    const { partnerId, partner, owner, cuisine, address, promoText, ...rest } = b;
    return this.prisma.$transaction(async (tx) => {
      const pid = partnerId ?? (await tx.partner.create({ data: partner! })).id;
      const store = await tx.store.create({
        data: { ...rest, partnerId: pid, cuisine: clean(cuisine), address: clean(address), promoText: promoText ? clean(promoText) : undefined, isOpen: false },
      });
      if (owner) {
        const u = await tx.user.upsert({ where: { phone: owner.phone }, create: { phone: owner.phone, name: owner.name, role: "store_staff" }, update: { role: "store_staff" } });
        await tx.storeStaff.create({ data: { userId: u.id, storeId: store.id, role: "owner" } });
      }
      return store;
    });
  }

  @Patch("stores/:id/profile")
  async updateStoreProfile(@Param("id") id: string, @Body() body: unknown) {
    const b = parse(storeProfile.partial().extend({ cityId: z.string().optional() }), body);
    const { cuisine, address, promoText, ...rest } = b;
    const data: Prisma.StoreUpdateInput = {
      ...rest,
      city: rest.cityId ? { connect: { id: rest.cityId } } : undefined,
      cuisine: cuisine ? clean(cuisine) : undefined,
      address: address ? clean(address) : undefined,
      promoText: promoText === undefined ? undefined : promoText ? clean(promoText) : Prisma.DbNull,
    };
    delete (data as { cityId?: string }).cityId;
    if (!(await this.prisma.store.count({ where: { id } }))) throw notFound("store_not_found");
    return this.prisma.store.update({ where: { id }, data });
  }

  // ---------- users ----------

  @Get("users")
  async users(@Query() query: unknown) {
    const q = parse(
      z.object({ q: z.string().trim().optional(), role: z.enum(["customer", "courier", "store_staff", "admin"]).optional(), blocked: z.enum(["true", "false"]).optional(), page: z.coerce.number().int().min(1).default(1) }),
      query,
    );
    const where: Prisma.UserWhereInput = {
      role: q.role,
      blocked: q.blocked ? q.blocked === "true" : undefined,
      ...(q.q ? { OR: [{ phone: { contains: q.q.replace(/\s/g, "") } }, { name: { contains: q.q, mode: "insensitive" } }] } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * 50,
        take: 50,
        select: { id: true, phone: true, name: true, role: true, blocked: true, locale: true, createdAt: true, cashResetAt: true, _count: { select: { orders: true } } },
      }),
    ]);
    // Missed deliveries still limiting each customer's cash orders.
    const recent = await this.prisma.order.findMany({
      where: { customerId: { in: rows.map((r) => r.id) }, noShowAt: { gt: new Date(Date.now() - NO_SHOW_DAYS * 86_400_000) } },
      select: { customerId: true, noShowAt: true },
    });
    return {
      total, page: q.page, pageSize: 50,
      rows: rows.map(({ cashResetAt, ...u }) => ({ ...u, noShows: recent.filter((o) => o.customerId === u.id && o.noShowAt! > (cashResetAt ?? new Date(0))).length })),
    };
  }

  /** Forgive a customer's missed deliveries: their cash orders are no longer limited by them. */
  @Post("users/:id/cash-reset")
  @HttpCode(200)
  async cashReset(@Param("id") id: string) {
    if (!(await this.prisma.user.count({ where: { id } }))) throw notFound("user_not_found");
    await this.prisma.user.update({ where: { id }, data: { cashResetAt: new Date() } });
    return { ok: true };
  }

  // ---------- audit ----------

  // ---------- live map ----------

  /** A city's map: online couriers with their last position, venues, and delivery orders in progress. */
  @Get("map")
  async map(@Query() query: unknown) {
    const q = parse(z.object({ city: z.string() }), query);
    const city = await this.prisma.city.findUnique({ where: { id: q.city }, select: { id: true, lat: true, lng: true } });
    if (!city) throw notFound("city_not_found");
    const [couriers, stores, orders] = await Promise.all([
      this.prisma.courier.findMany({
        where: { online: true, lat: { not: null }, lng: { not: null }, OR: [{ cityId: city.id }, { cityId: null, store: { cityId: city.id } }] },
        select: { userId: true, kind: true, lat: true, lng: true, locationAt: true, user: { select: { name: true, phone: true } }, store: { select: { name: true } } },
      }),
      this.prisma.store.findMany({ where: { cityId: city.id, verification: "approved" }, select: { id: true, name: true, lat: true, lng: true, isOpen: true } }),
      this.prisma.order.findMany({
        where: { cityId: city.id, fulfillment: "delivery", status: { in: [...ACTIVE_STATUSES] } },
        orderBy: { createdAt: "asc" },
        select: { id: true, number: true, status: true, address: true, route: true, storeId: true, courierId: true, createdAt: true },
      }),
    ]);
    const busy = new Map(orders.filter((o) => o.courierId).map((o) => [o.courierId!, o.number]));
    return {
      city,
      couriers: couriers.map((c) => ({ ...c, orderNumber: busy.get(c.userId) ?? null })),
      stores,
      orders: orders.map(({ address, ...o }) => {
        const a = address as { street?: string; lat?: number; lng?: number } | null;
        return { ...o, address: a && typeof a.lat === "number" && typeof a.lng === "number" ? { street: a.street ?? "", lat: a.lat, lng: a.lng } : null };
      }),
    };
  }

  @Get("audit")
  async audit(@Query() query: unknown) {
    const q = parse(z.object({ entityId: z.string().optional(), page: z.coerce.number().int().min(1).default(1) }), query);
    const where = q.entityId ? { entityId: q.entityId } : {};
    const [total, rows] = await Promise.all([
      this.prisma.auditEntry.count({ where }),
      this.prisma.auditEntry.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * 50, take: 50, include: { actor: { select: { name: true, phone: true } } } }),
    ]);
    return { total, page: q.page, pageSize: 50, rows };
  }
}
