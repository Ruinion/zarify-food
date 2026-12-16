import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { Order } from "@prisma/client";
import { estimateMinutes, inPolygon, type LatLng, rankCouriers, vehicleSuits } from "@zarify/shared";
import { distanceKm } from "../common/geo";
import { profileFor, RouterService, type RouteProfile } from "../geo/router.service";
import { PrismaService } from "../common/prisma.service";
import { RedisService } from "../common/redis";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";
import { CashService } from "./cash.service";

/** Seconds a courier has to accept an offer before it goes to the next one. */
export const OFFER_SECONDS = Number(process.env.OFFER_SECONDS ?? 40);
/** A courier who let an order pass may get it again only after this long (when nobody else took it). */
const RETRY_SAME_COURIER_MS = 2 * 60_000;
/** Positions older than this count as unknown (ranked after couriers with a fresh position). */
const FRESH_LOCATION_MS = 10 * 60_000;
const BUSY = ["placed", "cooking", "ready", "picked_up"] as const;
/** How far back a courier's skipped offers count. */
const SKIP_WINDOW_MS = 14 * 86_400_000;
/** At most this many couriers per way of travelling are timed by road; the farther ones are estimated. */
const MAX_TABLE = 50;
const LOCK = "dispatch";
/** A server that dies holding the dispatch lock lets it go after this long. */
const LOCK_TTL_MS = 30_000;

/**
 * Automatic dispatch for orders delivered by Shaeen Adolt couriers: the order is offered to the best free courier
 * (online, not carrying an order, within their cash limit) for OFFER_SECONDS; if they skip it or time runs
 * out, it goes to the next one. A courier has at most one offer at a time. "Best" (packages/shared/src/dispatch.ts):
 * soonest at the venue (road time for their vehicle, else estimated), counting as later a courier outside the
 * order's delivery zones, one assigned to another zone or one who often lets offers pass, and a better-rated
 * courier as sooner; couriers on foot or by bike get long deliveries only when nobody else is free.
 * Venues' own couriers are not dispatched: the venue assigns them.
 * Offers are made under one lock shared by all API servers, so two servers never offer the same order
 * twice or give one courier two offers.
 */
@Injectable()
export class DispatchService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("Dispatch");
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cash: CashService,
    private readonly live: RealtimeService,
    private readonly push: PushService,
    private readonly redis: RedisService,
    private readonly router: RouterService,
  ) {}

  onModuleInit() {
    if (process.env.BACKGROUND_TICKS !== "off") this.timer = setInterval(() => void this.tick(), 5000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private needsCourier(o: Pick<Order, "fulfillment" | "deliveryMode" | "courierId" | "status">) {
    return o.fulfillment === "delivery" && o.deliveryMode === "platform" && !o.courierId && (o.status === "cooking" || o.status === "ready");
  }

  /** Expire old offers and make sure every order waiting for a courier has a live offer. Skipped while another tick runs. */
  async tick() {
    await this.redis.withLock(LOCK, LOCK_TTL_MS, () => this.tickLocked());
  }

  private async tickLocked() {
    try {
      const expired = await this.prisma.courierOffer.findMany({ where: { status: "offered", expiresAt: { lte: new Date() } }, select: { id: true, courierId: true } });
      if (expired.length) {
        await this.prisma.courierOffer.updateMany({ where: { id: { in: expired.map((e) => e.id) }, status: "offered" }, data: { status: "expired" } });
        this.live.publish(expired.map((e) => `courier:${e.courierId}`), { type: "changed", scope: "order" });
      }
      const waiting = await this.prisma.order.findMany({
        where: { fulfillment: "delivery", deliveryMode: "platform", courierId: null, status: { in: ["cooking", "ready"] } },
        select: { id: true },
        orderBy: { createdAt: "asc" },
        take: 100,
      });
      for (const o of waiting) await this.offerLocked(o.id);
    } catch (e) {
      this.log.error(e);
    }
  }

  /**
   * Offer this order to the best free courier, unless it already has a live offer or needs none.
   * If dispatch stays busy for a few seconds, the next tick makes the offer instead.
   */
  async offer(orderId: string) {
    return (await this.redis.whenLocked(LOCK, LOCK_TTL_MS, 3000, () => this.offerLocked(orderId)))?.value ?? null;
  }

  private async offerLocked(orderId: string) {
    const o = await this.prisma.order.findUnique({ where: { id: orderId }, include: { store: { select: { lat: true, lng: true, name: true } } } });
    if (!o) return null;
    if (!this.needsCourier(o)) {
      await this.cancelOffers(orderId);
      return null;
    }
    const now = new Date();
    if (await this.prisma.courierOffer.count({ where: { orderId, status: "offered", expiresAt: { gt: now } } })) return null;

    const [couriers, busy, offered, tried, zones, history] = await Promise.all([
      // Couriers of the order's city (and older accounts with no city).
      this.prisma.courier.findMany({ where: { kind: "platform", status: "active", online: true, user: { blocked: false }, OR: [{ cityId: o.cityId }, { cityId: null }] } }),
      this.prisma.order.findMany({ where: { courierId: { not: null }, status: { in: [...BUSY] } }, select: { courierId: true } }),
      this.prisma.courierOffer.findMany({ where: { status: "offered", expiresAt: { gt: now } }, select: { courierId: true } }),
      this.prisma.courierOffer.findMany({ where: { orderId, status: { in: ["declined", "expired"] } }, select: { courierId: true, createdAt: true } }),
      this.prisma.deliveryZone.findMany({ where: { cityId: o.cityId, active: true }, select: { id: true, polygon: true } }),
      this.prisma.courierOffer.groupBy({
        by: ["courierId", "status"],
        where: { createdAt: { gte: new Date(now.getTime() - SKIP_WINDOW_MS) }, status: { in: ["accepted", "declined", "expired"] } },
        _count: true,
      }),
    ]);
    // The order's zones: the one it is delivered to and any the venue is in. Without zones, location alone counts.
    const orderZones = zones.filter((z) => z.id === o.zoneId || inPolygon(o.store, z.polygon as LatLng[]));
    const near = orderZones.map((z) => z.polygon as LatLng[]);
    const live = new Set(zones.map((z) => z.id));
    const unavailable = new Set([...busy.map((b) => b.courierId), ...offered.map((x) => x.courierId)]);
    const lastTried = new Map<string, number>();
    for (const t of tried) lastTried.set(t.courierId, Math.max(lastTried.get(t.courierId) ?? 0, t.createdAt.getTime()));

    const free = couriers
      .filter((c) => !unavailable.has(c.userId))
      .map((c) => ({ c, triedAt: lastTried.get(c.userId), at: c.lat != null && c.lng != null && c.locationAt && now.getTime() - c.locationAt.getTime() < FRESH_LOCATION_MS ? { lat: c.lat!, lng: c.lng! } : null }))
      // Couriers who let this order pass get it again only after a pause, and after everyone else.
      .filter((x) => x.triedAt == null || now.getTime() - x.triedAt > RETRY_SAME_COURIER_MS);
    const minutes = await this.minutesToVenue(free.filter((x) => x.at).map((x) => ({ id: x.c.userId, at: x.at!, vehicle: x.c.vehicle })), o.store);
    const count = (id: string, ...st: string[]) => history.filter((h) => h.courierId === id && st.includes(h.status)).reduce((a, h) => a + h._count, 0);
    const candidates = free.map(({ c, triedAt, at }) => ({
      c,
      minutes: at ? (minutes.get(c.userId) ?? null) : null,
      inZone: at && near.length ? near.some((p) => inPolygon(at, p)) : null,
      homeZone: c.zoneId && live.has(c.zoneId) ? orderZones.some((z) => z.id === c.zoneId) : null,
      rating: c.rating,
      ratingCount: c.ratingCount,
      offers: count(c.userId, "accepted", "declined", "expired"),
      skipped: count(c.userId, "declined", "expired"),
      outOfRange: !vehicleSuits(c.vehicle, o.distanceKm),
      tried: triedAt != null,
    }));
    const ranked = rankCouriers(candidates);

    for (const { c } of ranked) {
      if (!(await this.cash.canCarry(c, o)).ok) continue;
      const offer = await this.prisma.courierOffer.create({ data: { orderId, courierId: c.userId, expiresAt: new Date(now.getTime() + OFFER_SECONDS * 1000) } });
      this.live.publish([`courier:${c.userId}`], { type: "changed", scope: "order", id: orderId });
      this.push.notify([c.userId], "courier_offer", { n: o.number, store: o.store.name }, "/courier");
      return offer;
    }
    return null;
  }

  /**
   * Minutes from each courier to the venue: by road for their way of travelling (one router request per way,
   * the nearest MAX_TABLE couriers), else estimated from the straight line and their vehicle's speed.
   */
  private async minutesToVenue(list: { id: string; at: { lat: number; lng: number }; vehicle: string }[], venue: { lat: number; lng: number }) {
    const out = new Map<string, number>();
    for (const x of list) out.set(x.id, estimateMinutes(distanceKm(x.at, venue), x.vehicle));
    const byProfile = new Map<RouteProfile, typeof list>();
    for (const x of list) byProfile.set(profileFor(x.vehicle), [...(byProfile.get(profileFor(x.vehicle)) ?? []), x]);
    for (const [profile, group] of byProfile) {
      const nearest = group.sort((a, b) => out.get(a.id)! - out.get(b.id)!).slice(0, MAX_TABLE);
      const road = await this.router.table(nearest.map((x) => x.at), venue, profile);
      road?.forEach((r, i) => r && out.set(nearest[i]!.id, r.minutes));
    }
    return out;
  }

  /** Offer every waiting order (e.g. when a courier comes online or becomes free). */
  async offerAll() {
    await this.tick();
  }

  async cancelOffers(orderId: string) {
    const live = await this.prisma.courierOffer.findMany({ where: { orderId, status: "offered" }, select: { courierId: true } });
    if (!live.length) return;
    await this.prisma.courierOffer.updateMany({ where: { orderId, status: "offered" }, data: { status: "cancelled" } });
    this.live.publish(live.map((l) => `courier:${l.courierId}`), { type: "changed", scope: "order", id: orderId });
  }

  /** The courier's live offer for this order, if any. */
  liveOffer(courierId: string, orderId: string) {
    return this.prisma.courierOffer.findFirst({ where: { courierId, orderId, status: "offered", expiresAt: { gt: new Date() } } });
  }

  async decline(courierId: string, orderId: string) {
    const { count } = await this.prisma.courierOffer.updateMany({ where: { courierId, orderId, status: "offered" }, data: { status: "declined" } });
    if (count) await this.offer(orderId);
    return count > 0;
  }
}
