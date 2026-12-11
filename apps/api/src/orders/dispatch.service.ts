import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { Order } from "@prisma/client";
import { inPolygon, type LatLng, rankCouriers } from "@zarify/shared";
import { distanceKm } from "../common/geo";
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
const LOCK = "dispatch";
/** A server that dies holding the dispatch lock lets it go after this long. */
const LOCK_TTL_MS = 30_000;

/**
 * Automatic dispatch for orders delivered by Zarify couriers: the order is offered to the best free courier
 * (online, not carrying an order, within their cash limit) for OFFER_SECONDS; if they skip it or time runs
 * out, it goes to the next one. A courier has at most one offer at a time. "Best" (packages/shared/src/dispatch.ts):
 * nearest to the venue, counting a courier outside the venue's and the address's delivery zones as farther,
 * and a better-rated courier as nearer.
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

    const [couriers, busy, offered, tried, zones] = await Promise.all([
      // Couriers of the order's city (and older accounts with no city).
      this.prisma.courier.findMany({ where: { kind: "platform", status: "active", online: true, user: { blocked: false }, OR: [{ cityId: o.cityId }, { cityId: null }] } }),
      this.prisma.order.findMany({ where: { courierId: { not: null }, status: { in: [...BUSY] } }, select: { courierId: true } }),
      this.prisma.courierOffer.findMany({ where: { status: "offered", expiresAt: { gt: now } }, select: { courierId: true } }),
      this.prisma.courierOffer.findMany({ where: { orderId, status: { in: ["declined", "expired"] } }, select: { courierId: true, createdAt: true } }),
      this.prisma.deliveryZone.findMany({ where: { cityId: o.cityId, active: true }, select: { id: true, polygon: true } }),
    ]);
    // The order's zones: the one it is delivered to and any the venue is in. Without zones, location alone counts.
    const near = zones.filter((z) => z.id === o.zoneId || inPolygon(o.store, z.polygon as LatLng[])).map((z) => z.polygon as LatLng[]);
    const unavailable = new Set([...busy.map((b) => b.courierId), ...offered.map((x) => x.courierId)]);
    const lastTried = new Map<string, number>();
    for (const t of tried) lastTried.set(t.courierId, Math.max(lastTried.get(t.courierId) ?? 0, t.createdAt.getTime()));

    const candidates = couriers
      .filter((c) => !unavailable.has(c.userId))
      .map((c) => {
        const at = c.lat != null && c.lng != null && c.locationAt && now.getTime() - c.locationAt.getTime() < FRESH_LOCATION_MS ? { lat: c.lat!, lng: c.lng! } : null;
        const triedAt = lastTried.get(c.userId);
        return {
          c,
          triedAt,
          km: at ? distanceKm(at, o.store) : null,
          inZone: at && near.length ? near.some((p) => inPolygon(at, p)) : null,
          rating: c.rating,
          ratingCount: c.ratingCount,
          tried: triedAt != null,
        };
      })
      // Couriers who let this order pass get it again only after a pause, and after everyone else.
      .filter((x) => x.triedAt == null || now.getTime() - x.triedAt > RETRY_SAME_COURIER_MS);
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
