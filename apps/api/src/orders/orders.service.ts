import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { type Order, type OrderStatus, Prisma, type Promo, type User } from "@prisma/client";
import {
  isOpenNow,
  normalizeHours,
  type Actor,
  canTransition,
  type CashRecord,
  cashAllowance,
  cashRefusal,
  checkOptions,
  NO_SHOW_DAYS,
  initialOrderStatus,
  lineTotal,
  cityTariff,
  courierPay,
  discountedPrice,
  MIN_SCHEDULE_MINUTES,
  priceOrder,
  type Promo as PricingPromo,
  quantityStep,
  settle,
  type Tariff,
} from "@zarify/shared";
import { z } from "zod";
import { distanceKm, etaMinutes, weekdayIn } from "../common/geo";
import { bad, forbidden, notFound } from "../common/http";
import { deliveryTariffAt } from "../common/zones";
import { PrismaService } from "../common/prisma.service";
import { CallFailed, CallsService } from "../calls/calls.service";
import { BonusService } from "../courier/bonus.service";
import { RouterService } from "../geo/router.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";
import { CashService } from "./cash.service";
import { DispatchService } from "./dispatch.service";

/** How far ahead a customer can schedule an order (prototype offers the next 8 hourly slots). */
export const MAX_SCHEDULE_HOURS = 8;
const COURIER_ACTIVE: OrderStatus[] = ["placed", "cooking", "ready", "picked_up"];

const addressSnapshot = z.object({
  street: z.string().trim().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  entrance: z.string().max(10).default(""),
  floor: z.string().max(10).default(""),
  flat: z.string().max(10).default(""),
  intercom: z.string().max(20).default(""),
  comment: z.string().max(300).default(""),
});

export const orderInput = z.object({
  storeId: z.string(),
  items: z
    .array(z.object({ menuItemId: z.string(), quantity: z.number().positive().max(100), options: z.array(z.string()).max(40).default([]) }))
    .min(1)
    .max(50),
  fulfillment: z.enum(["delivery", "pickup"]).default("delivery"),
  payment: z.enum(["cash", "card"]).default("cash"),
  addressId: z.string().optional(),
  address: addressSnapshot.optional(),
  leaveAtDoor: z.boolean().default(false),
  scheduledFor: z.coerce.date().optional(),
  replacePolicy: z.enum(["call", "replace", "remove"]).default("call"),
  comment: z.string().max(500).default(""),
  tip: z.number().int().min(0).max(100_000_00).default(0),
  promoCode: z.string().trim().toUpperCase().optional(),
  changeFrom: z.number().int().positive().optional(),
});
export type OrderInput = z.infer<typeof orderInput>;

/** Why a courier could not deliver (the phone app's choices). */
export const FAIL_CODES = ["noAnswer", "wrongAddress", "refused", "other"] as const;
export type FailCode = (typeof FAIL_CODES)[number];

/** A caller may make this many calls on one order in this long. */
const CALLS_PER_WINDOW = 3;
const CALL_WINDOW_MS = 5 * 60_000;
/** Statuses in which the customer sees the courier on the map. */
const TRACKED: OrderStatus[] = ["cooking", "ready", "picked_up"];
/** While the venue may need the customer (a missing dish, a pickup that is ready): from placing until it leaves. */
const STAFF_CALL: OrderStatus[] = ["placed", "cooking", "ready"];
/** An older position is hidden: the courier's phone has stopped reporting. */
const LOCATION_FRESH_MS = 10 * 60_000;

const orderInclude = { items: true, events: { orderBy: { createdAt: "asc" } }, store: true, rating: true } as const;

@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  constructor(
    private readonly prisma: PrismaService,
    private readonly live: RealtimeService,
    private readonly cash: CashService,
    private readonly dispatch: DispatchService,
    private readonly push: PushService,
    private readonly bonuses: BonusService,
    private readonly router: RouterService,
    private readonly calls: CallsService,
  ) {}

  onModuleInit() {
    if (process.env.BACKGROUND_TICKS !== "off") this.timer = setInterval(() => void this.releaseDue().catch(() => undefined), 30_000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ---------- pricing & creation ----------

  async quote(user: User, input: OrderInput) {
    const store = await this.prisma.store.findUnique({ where: { id: input.storeId }, include: { city: true, partner: true } });
    // A venue still being checked takes no orders (customers cannot see it either).
    if (!store || store.verification !== "approved") throw notFound("store_not_found");
    if (!store.isOpen) throw bad("store_closed");
    // Opening hours in the venue's time zone; a scheduled order is checked at its delivery time.
    if (!isOpenNow(normalizeHours(store.hours), store.city.timezone, input.scheduledFor ?? new Date())) throw bad("store_closed", { reason: "hours" });
    if (input.payment === "card") throw bad("card_payments_not_available");

    const menu = await this.prisma.menuItem.findMany({
      where: { storeId: store.id, id: { in: input.items.map((i) => i.menuItemId) } },
      include: { optionGroups: { orderBy: { sort: "asc" }, include: { options: { orderBy: { sort: "asc" } } } } },
    });
    const lines = input.items.map((i) => {
      const item = menu.find((m) => m.id === i.menuItemId);
      if (!item) throw bad("item_not_in_store", { menuItemId: i.menuItemId });
      if (!item.available) throw bad("item_unavailable", { menuItemId: item.id });
      const step = quantityStep(item.unit);
      if (Math.abs(i.quantity / step - Math.round(i.quantity / step)) > 1e-9) throw bad("invalid_quantity", { menuItemId: item.id, step });
      // Sizes and extras: each chosen option's price adds to the dish's.
      const picked = checkOptions(item.optionGroups, i.options);
      if (!picked.ok) {
        const at = { menuItemId: item.id, groupId: picked.groupId, optionId: picked.optionId };
        if (picked.code === "options_required") throw bad("options_required", at);
        if (picked.code === "option_unavailable") throw bad("option_unavailable", at);
        throw bad("options_invalid", at);
      }
      // As the menu shows them: with the venue's discount.
      const now = (price: number) => discountedPrice(price, store.discountPercent, store.city.currency);
      const options = picked.chosen.map(({ group, option }) => ({ groupId: group.id, group: group.name, id: option.id, name: option.name, price: now(option.price) }));
      const unitPrice = now(item.price) + options.reduce((a, x) => a + x.price, 0);
      return { item, options, unitPrice, quantity: i.quantity, lineTotal: lineTotal(unitPrice, i.quantity) };
    });
    const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);

    let address: z.infer<typeof addressSnapshot> | null = null;
    if (input.fulfillment === "delivery") {
      if (input.addressId) {
        const saved = await this.prisma.address.findFirst({ where: { id: input.addressId, userId: user.id } });
        if (!saved) throw bad("address_not_found");
        address = addressSnapshot.parse(saved);
      } else if (input.address) address = input.address;
      else throw bad("address_required");
    }
    // Priced by road: the length of the driving route from the venue. A straight line when routing is off
    // (PRICE_BY_ROAD=off or ROUTING=off) or the router does not answer.
    const road = address && process.env.PRICE_BY_ROAD !== "off" ? await this.router.route([store, address], "driving") : null;
    const km = !address ? 0 : road ? road.distanceKm : distanceKm(store, address);
    // The address's delivery zone sets the tariff; outside the city's zones there is no delivery.
    const zone = address ? await deliveryTariffAt(this.prisma, store.city, address) : { tariff: cityTariff(store.city.tariff as Partial<Tariff> | null), zoneId: null };
    if (!zone) throw bad("out_of_delivery_zone");

    let promo: Promo | null = null;
    if (input.promoCode) {
      promo = await this.prisma.promo.findUnique({ where: { code: input.promoCode } });
      if (!promo || !promo.active) throw bad("promo_not_found");
      if (promo.weekday != null && weekdayIn(store.city.timezone) !== promo.weekday) throw bad("promo_not_today");
    }
    const pricingPromo: PricingPromo | undefined = !promo
      ? undefined
      : promo.kind === "free_delivery"
        ? { kind: "free_delivery" }
        : { kind: "percent", percent: promo.percent, maxDiscount: promo.maxDiscount };

    const price = priceOrder({
      subtotal, distanceKm: km, mode: input.fulfillment, storeFreeDelivery: store.freeDelivery,
      minOrder: store.minOrder, tip: input.tip, promo: pricingPromo, tariff: zone.tariff,
    });
    if (input.changeFrom != null && input.changeFrom < price.total) throw bad("change_from_less_than_total");
    if (input.scheduledFor) {
      const ms = input.scheduledFor.getTime() - Date.now();
      if (ms < MIN_SCHEDULE_MINUTES * 60_000 || ms > MAX_SCHEDULE_HOURS * 3600_000) throw bad("invalid_schedule_time");
    }
    // What this customer may pay in cash in this city: limited while new or after a missed delivery.
    const cash = input.payment === "cash" ? cashAllowance(store.city, await this.cashRecord(user.id)) : null;
    return { store, lines, address, distanceKm: km, distanceByRoad: !!road, route: road?.points ?? null, price, promo, tariff: zone.tariff, zoneId: zone.zoneId, cash };
  }

  /** Orders the customer received, and missed deliveries still counting against their cash orders. */
  async cashRecord(customerId: string): Promise<CashRecord> {
    const u = await this.prisma.user.findUnique({ where: { id: customerId }, select: { cashResetAt: true } });
    const since = Math.max(Date.now() - NO_SHOW_DAYS * 86_400_000, u?.cashResetAt?.getTime() ?? 0);
    const [received, noShows] = await Promise.all([
      this.prisma.order.count({ where: { customerId, status: "delivered" } }),
      this.prisma.order.count({ where: { customerId, noShowAt: { gt: new Date(since) } } }),
    ]);
    return { received, noShows };
  }

  /**
   * When a scheduled order reaches the venue: early enough to cook and deliver by the chosen time
   * (delivery estimate + 15 min to cook; 30 min for pickup).
   */
  private releaseTime(scheduledFor: Date, fulfillment: "delivery" | "pickup", km: number): Date {
    const lead = fulfillment === "pickup" ? 30 : etaMinutes(km)[1] + 15;
    return new Date(scheduledFor.getTime() - lead * 60_000);
  }

  /** Hand scheduled orders whose time has come to their venues, as new orders. */
  async releaseDue(now = new Date()) {
    const due = await this.prisma.order.findMany({ where: { status: "placed", releaseAt: { lte: now } }, select: { id: true } });
    for (const { id } of due) {
      const { count } = await this.prisma.order.updateMany({ where: { id, status: "placed", releaseAt: { not: null } }, data: { releaseAt: null } });
      if (!count) continue;
      const o = await this.prisma.order.findUniqueOrThrow({ where: { id }, include: { store: { select: { name: true } } } });
      this.live.orderChanged(o);
      await this.notifyStaff(o, "store_new_order");
    }
    return due.length;
  }

  private async notifyStaff(o: { storeId: string; number: number; store: { name: string } }, kind: "store_new_order" | "order_cancelled") {
    const staff = await this.prisma.storeStaff.findMany({ where: { storeId: o.storeId }, select: { userId: true } });
    this.push.notify(staff.map((s) => s.userId), kind, { n: o.number, store: o.store.name }, "/partner");
  }

  async create(user: User, input: OrderInput) {
    const q = await this.quote(user, input);
    if (q.price.belowMinimumBy > 0) throw bad("below_minimum_order", { missing: q.price.belowMinimumBy });
    const refused = q.cash && cashRefusal(q.cash, q.price.total);
    if (refused?.code === "cash_blocked") throw bad("cash_blocked");
    if (refused?.code === "cash_order_limit") throw bad("cash_order_limit", { limit: refused.limit, reason: refused.reason, currency: q.store.city.currency });
    const status = initialOrderStatus(input.payment);
    const order = await this.prisma.order.create({
      data: {
        customerId: user.id, storeId: q.store.id, cityId: q.store.cityId, currency: q.store.city.currency, status,
        fulfillment: input.fulfillment, deliveryMode: q.store.deliveryMode, payment: input.payment,
        scheduledFor: input.scheduledFor,
        releaseAt: input.scheduledFor ? this.releaseTime(input.scheduledFor, input.fulfillment, q.distanceKm) : null,
        address: q.address ?? undefined, leaveAtDoor: input.leaveAtDoor,
        replacePolicy: input.replacePolicy, comment: input.comment, changeFrom: input.changeFrom,
        promoCode: q.promo?.code, subtotal: q.price.subtotal, deliveryFee: q.price.deliveryFee,
        serviceFee: q.price.serviceFee, discount: q.price.discount, tip: q.price.tip, total: q.price.total,
        distanceKm: q.distanceKm, distanceByRoad: q.distanceByRoad, route: q.route ?? undefined, tariff: input.fulfillment === "delivery" ? (q.tariff as unknown as Prisma.InputJsonValue) : undefined, zoneId: q.zoneId,
        items: {
          create: q.lines.map((l) => ({
            menuItemId: l.item.id, name: l.item.name as Prisma.InputJsonValue, unit: l.item.unit,
            unitPrice: l.unitPrice, quantity: l.quantity, lineTotal: l.lineTotal, options: l.options as Prisma.InputJsonValue,
          })),
        },
        events: { create: { to: status, actor: "customer", actorUserId: user.id } },
      },
      include: orderInclude,
    });
    this.live.orderChanged(order);
    // Scheduled orders reach the venue's "new" list (and alert staff) at their release time.
    if (!order.releaseAt) await this.notifyStaff(order, "store_new_order");
    // Priced by road, the route is already stored; otherwise it is fetched after, for the maps.
    if (order.address && !order.route) void this.attachRoute(order.id).catch(() => undefined);
    return order;
  }

  /**
   * Store the road route from the venue to the address on a delivery order, for the customer's, courier's
   * and admins' maps. Without it (router off or not answering) they draw a straight line.
   */
  async attachRoute(id: string): Promise<[number, number][] | null> {
    const o = await this.prisma.order.findUnique({ where: { id }, select: { route: true, address: true, store: { select: { lat: true, lng: true } } } });
    if (!o?.address || o.route) return (o?.route as [number, number][] | null) ?? null;
    const to = o.address as { lat: number; lng: number };
    const r = await this.router.route([o.store, to]);
    if (!r) return null;
    const { count } = await this.prisma.order.updateMany({ where: { id, route: { equals: Prisma.AnyNull } }, data: { route: r.points } });
    if (count) this.live.orderChanged(await this.load(id));
    return r.points;
  }

  // ---------- reading ----------

  listForCustomer(user: User) {
    return this.prisma.order.findMany({ where: { customerId: user.id }, orderBy: { createdAt: "desc" }, include: orderInclude, take: 100 });
  }

  async getVisible(user: User, id: string) {
    const order = await this.prisma.order.findUnique({ where: { id }, include: { ...orderInclude, courier: { include: { user: { select: { name: true, phone: true } } } } } });
    if (!order) throw notFound("order_not_found");
    // An order placed while the router was down gets its road route once it answers again.
    if (order.address && !order.route && TRACKED.concat("placed").includes(order.status)) order.route = await this.attachRoute(order.id);
    const allowed =
      user.role === "admin" ||
      order.customerId === user.id ||
      order.courierId === user.id ||
      (await this.isStaff(user.id, order.storeId));
    if (!allowed) throw notFound("order_not_found");
    if (user.role === "admin" || order.courierId === user.id) return order;
    if (order.customerId !== user.id) {
      // The venue sees who brings the order, not the courier's bank account, cash or position.
      const { courier: by } = order;
      return { ...order, courier: by && { userId: by.userId, vehicle: by.vehicle, user: by.user }, canCall: this.canStaffCall(order) };
    }
    // The customer sees who brings the order and, only while it is on its way and the fix is fresh, where they are.
    const c = order.courier;
    const live = c && TRACKED.includes(order.status) && c.lat != null && c.lng != null && c.locationAt && Date.now() - c.locationAt.getTime() < LOCATION_FRESH_MS;
    return { ...order, courier: c ? { user: { name: c.user.name }, vehicle: c.vehicle, location: live ? { lat: c.lat, lng: c.lng, at: c.locationAt } : null } : null, canCall: this.canCall(order) };
  }

  // ---------- calls through Zarify's number ----------

  /** Whether phone numbers are hidden: the customer, the courier and the venue call each other through Zarify. */
  get numbersHidden(): boolean {
    return this.calls.masked;
  }

  /** Whether the customer and the courier can call each other through Zarify's number now. */
  canCall(o: Pick<Order, "courierId" | "status" | "fulfillment">): boolean {
    return this.calls.masked && !!o.courierId && o.fulfillment === "delivery" && TRACKED.includes(o.status);
  }

  /** Whether the venue's staff can call the customer through Zarify's number now (they do not see it then). */
  canStaffCall(o: Pick<Order, "status">): boolean {
    return this.calls.masked && STAFF_CALL.includes(o.status);
  }

  /**
   * The customer calls the courier, the courier the customer, or the venue's staff the customer: Zarify's number
   * rings the caller and connects them, so neither sees the other's number. At most CALLS_PER_WINDOW calls a caller
   * per order in CALL_WINDOW_MS.
   */
  async call(user: User, id: string) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      select: { id: true, status: true, fulfillment: true, storeId: true, courierId: true, customerId: true, customer: { select: { phone: true } }, courier: { select: { user: { select: { phone: true } } } } },
    });
    if (!o) throw notFound("order_not_found");
    const fromCustomer = o.customerId === user.id;
    const fromCourier = !fromCustomer && o.courierId === user.id;
    const fromStaff = !fromCustomer && !fromCourier && (await this.isStaff(user.id, o.storeId));
    if (!fromCustomer && !fromCourier && !fromStaff) throw notFound("order_not_found");
    let to: { id: string; phone: string };
    if (fromStaff) {
      if (!this.canStaffCall(o)) throw bad("call_not_available");
      to = { id: o.customerId, phone: o.customer.phone };
    } else {
      if (!this.canCall(o) || !o.courier) throw bad("call_not_available");
      to = fromCustomer ? { id: o.courierId!, phone: o.courier.user.phone } : { id: o.customerId, phone: o.customer.phone };
    }
    const recent = await this.prisma.callLog.count({ where: { orderId: id, fromUserId: user.id, createdAt: { gt: new Date(Date.now() - CALL_WINDOW_MS) } } });
    // RATE_LIMITS=off (screen tests that call many times) lifts this limit too.
    if (recent >= CALLS_PER_WINDOW && process.env.RATE_LIMITS !== "off") throw bad("call_too_often");
    let providerId: string;
    try {
      providerId = await this.calls.bridge(user.phone, to.phone);
    } catch (e) {
      if (e instanceof CallFailed) throw bad("call_failed");
      throw e;
    }
    await this.prisma.callLog.create({ data: { orderId: id, fromUserId: user.id, toUserId: to.id, provider: this.calls.route, providerId } });
    return { ok: true };
  }

  // ---------- transitions ----------

  async isStaff(userId: string, storeId: string): Promise<boolean> {
    return !!(await this.prisma.storeStaff.findUnique({ where: { userId_storeId: { userId, storeId } } }));
  }

  async assertStaff(user: User, storeId: string) {
    if (user.role !== "admin" && !(await this.isStaff(user.id, storeId))) throw forbidden("not_store_staff");
  }

  /** Reload after a change and tell the live clients that care about this order. */
  private async changed(id: string, previousCourierId?: string | null): Promise<Order> {
    const o = await this.load(id);
    this.live.orderChanged(o, previousCourierId);
    return o;
  }

  private async load(id: string): Promise<Order> {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw notFound("order_not_found");
    return o;
  }

  /** Pay for the delivery, by the tariff the order was priced with (older orders: the city's), when a Zarify courier made it. */
  private async courierPayFor(order: Order) {
    if (order.fulfillment !== "delivery" || !order.courierId) return 0;
    const courier = await this.prisma.courier.findUnique({ where: { userId: order.courierId }, select: { kind: true } });
    if (courier?.kind !== "platform") return 0;
    if (order.tariff) return courierPay(order.distanceKm, cityTariff(order.tariff as Partial<Tariff>));
    const city = await this.prisma.city.findUniqueOrThrow({ where: { id: order.cityId }, select: { tariff: true } });
    return courierPay(order.distanceKm, cityTariff(city.tariff as Partial<Tariff> | null));
  }

  /**
   * Move an order to `to`. The update is conditional on the current status, so two people pressing
   * buttons at once cannot both win. Delivery writes the settlement ledger in the same transaction.
   */
  private async move(order: Order, to: OrderStatus, actor: Actor, user: User, extra: Prisma.OrderUpdateManyMutationInput = {}) {
    const as: Actor = user.role === "admin" ? "admin" : actor;
    if (!canTransition(order.status, to, as, order.fulfillment)) throw bad("invalid_transition", { from: order.status, to });
    const pay = to === "delivered" ? await this.courierPayFor(order) : null;
    const updated = await this.prisma.$transaction(async (tx) => {
      // Accepting a pre-order early releases it.
      const { count } = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { ...extra, status: to, ...(to !== "placed" ? { releaseAt: null } : {}), ...(pay != null ? { courierPay: pay } : {}) },
      });
      if (!count) throw bad("order_changed_concurrently");
      await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to, actor: as, actorUserId: user.id } });
      if (to === "delivered") await this.writeLedger(tx, order, pay ?? 0);
      return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    });
    this.live.orderChanged(updated);
    await this.notifyMove(updated, as);
    // Accepted or ready without a courier → offer it; cancelled or taken → withdraw offers.
    await this.dispatch.offer(updated.id);
    return updated;
  }

  /** Push notifications for a status change: the customer hears about progress, others about cancellations. */
  private async notifyMove(o: Order & { store: { name: string } }, by: Actor) {
    const vars = { n: o.number, store: o.store.name };
    const customer = `/order/${o.id}`;
    if (o.status === "cooking") this.push.notify([o.customerId], "order_cooking", vars, customer);
    else if (o.status === "ready" && o.fulfillment === "pickup") this.push.notify([o.customerId], "order_ready_pickup", vars, customer);
    else if (o.status === "picked_up") this.push.notify([o.customerId], "order_on_the_way", vars, customer);
    else if (o.status === "delivered") this.push.notify([o.customerId], "order_delivered", vars, customer);
    else if (o.status === "rejected") this.push.notify([o.customerId], "order_rejected", vars, customer);
    else if (o.status === "failed_delivery") this.push.notify([o.customerId], "order_failed", vars, customer);
    else if (o.status === "cancelled") {
      if (by !== "customer") this.push.notify([o.customerId], "order_cancelled", vars, customer);
      if (o.courierId) this.push.notify([o.courierId], "order_cancelled", vars, "/courier");
      if (by !== "store" && !o.releaseAt) await this.notifyStaff(o, "order_cancelled");
    }
  }

  private async writeLedger(tx: Prisma.TransactionClient, order: Order, courierPay: number) {
    const partner = await tx.partner.findFirstOrThrow({ where: { stores: { some: { id: order.storeId } } } });
    const entries = settle({
      payment: order.payment, fulfillment: order.fulfillment, deliveryMode: order.deliveryMode,
      subtotal: order.subtotal, deliveryFee: order.deliveryFee, serviceFee: order.serviceFee,
      discount: order.discount, tip: order.tip, commissionPercent: partner.commissionPercent,
    });
    const idOf = (p: "courier" | "store" | "platform") => (p === "courier" ? order.courierId : p === "store" ? order.storeId : null);
    // What Zarify owes its courier for this delivery (venue couriers are paid by their venue: courierPay is 0).
    const owed = courierPay > 0 ? [{ amount: courierPay, reason: "courier_pay" }, { amount: order.courierBonus, reason: "courier_bonus" }].filter((e) => e.amount > 0) : [];
    await tx.ledgerEntry.createMany({
      data: [
        ...entries.map((e) => ({
          orderId: order.id, currency: order.currency, fromParty: e.from, fromId: idOf(e.from),
          toParty: e.to, toId: idOf(e.to), amount: e.amount, reason: e.reason,
        })),
        ...owed.map((e) => ({ orderId: order.id, currency: order.currency, fromParty: "platform" as const, fromId: null, toParty: "courier" as const, toId: order.courierId, amount: e.amount, reason: e.reason })),
      ],
    });
  }

  // customer
  async cancelByCustomer(user: User, id: string, reason: string) {
    const o = await this.load(id);
    if (o.customerId !== user.id && user.role !== "admin") throw notFound("order_not_found");
    return this.move(o, "cancelled", "customer", user, { cancelReason: reason });
  }

  async rate(user: User, id: string, r: { food: number; courier?: number; tags: string[]; comment: string }) {
    const o = await this.load(id);
    if (o.customerId !== user.id) throw notFound("order_not_found");
    if (o.status !== "delivered") throw bad("order_not_delivered");
    if (await this.prisma.rating.findUnique({ where: { orderId: id } })) throw bad("already_rated");
    return this.prisma.$transaction(async (tx) => {
      const rating = await tx.rating.create({ data: { orderId: id, ...r } });
      const s = await tx.store.findUniqueOrThrow({ where: { id: o.storeId } });
      const n = s.ratingCount + 1;
      await tx.store.update({ where: { id: s.id }, data: { ratingCount: n, rating: Math.round(((s.rating * s.ratingCount + r.food) / n) * 10) / 10 } });
      // The courier's rating, which dispatch weighs.
      if (r.courier != null && o.courierId) {
        const c = await tx.courier.findUnique({ where: { userId: o.courierId } });
        if (c) {
          const k = c.ratingCount + 1;
          await tx.courier.update({ where: { userId: c.userId }, data: { ratingCount: k, rating: Math.round(((c.rating * c.ratingCount + r.courier) / k) * 10) / 10 } });
        }
      }
      return rating;
    });
  }

  // store
  async storeAction(user: User, id: string, action: "accept" | "reject" | "ready" | "handover", reason?: string) {
    const o = await this.load(id);
    await this.assertStaff(user, o.storeId);
    const to: Record<typeof action, OrderStatus> = { accept: "cooking", reject: "rejected", ready: "ready", handover: "delivered" };
    return this.move(o, to[action], "store", user, action === "reject" ? { cancelReason: reason ?? "" } : {});
  }

  /** A ready pickup order the customer never collected: closed as not handed over, and a no-show. */
  async storeNoShow(user: User, id: string, reason: string) {
    const o = await this.load(id);
    await this.assertStaff(user, o.storeId);
    if (o.fulfillment !== "pickup") throw bad("invalid_transition", { from: o.status, to: "failed_delivery" });
    return this.move(o, "failed_delivery", "store", user, { cancelReason: reason, noShowAt: new Date() });
  }

  async storeCancel(user: User, id: string, reason: string) {
    const o = await this.load(id);
    await this.assertStaff(user, o.storeId);
    return this.move(o, "cancelled", "store", user, { cancelReason: reason });
  }

  /** Own-delivery stores assign one of their couriers, or give the order to another one before it is picked up. */
  async assignOwnCourier(user: User, id: string, courierId: string) {
    const o = await this.load(id);
    await this.assertStaff(user, o.storeId);
    if (o.fulfillment !== "delivery" || o.deliveryMode !== "own") throw bad("not_own_delivery_order");
    const c = await this.prisma.courier.findUnique({ where: { userId: courierId } });
    if (!c || c.storeId !== o.storeId || c.status !== "active") throw bad("courier_not_in_store");
    if (courierId === o.courierId) return o;
    await this.assertCashCapacity(c, o);
    const { count } = await this.prisma.order.updateMany({
      // Still with the courier we read: two people reassigning at once cannot both win.
      where: { id: o.id, courierId: o.courierId, status: { in: ["cooking", "ready"] } },
      data: { courierId, courierArrivedAt: null },
    });
    if (!count) throw bad("order_not_assignable");
    const vars = { n: o.number, store: await this.storeName(o.storeId) };
    this.push.notify([courierId], "courier_assigned", vars, `/courier/order/${o.id}`);
    if (o.courierId) this.push.notify([o.courierId], "courier_unassigned", vars, "/courier");
    return this.changed(o.id, o.courierId);
  }

  private async storeName(storeId: string): Promise<string> {
    const s = await this.prisma.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true } });
    return s.name;
  }

  // admin
  async adminCancel(user: User, id: string, reason: string) {
    return this.move(await this.load(id), "cancelled", "admin", user, { cancelReason: reason });
  }

  /** Give a delivery order to any active courier who may carry it, or take it off its courier (null). */
  async adminAssign(id: string, courierId: string | null) {
    const o = await this.load(id);
    if (o.fulfillment !== "delivery") throw bad("not_delivery_order");
    if (!["placed", "cooking", "ready"].includes(o.status)) throw bad("order_not_assignable");
    let bonus = 0;
    if (courierId) {
      const c = await this.prisma.courier.findUnique({ where: { userId: courierId } });
      if (!c || c.status !== "active") throw bad("courier_not_active");
      const fits = o.deliveryMode === "own" ? c.storeId === o.storeId : c.kind === "platform";
      if (!fits) throw bad("courier_not_eligible");
      const busy = await this.prisma.order.count({ where: { courierId, status: { in: COURIER_ACTIVE }, id: { not: o.id } } });
      if (busy) throw bad("courier_has_active_order");
      await this.assertCashCapacity(c, o);
      // Handing an order to the same courier again keeps the bonus they took it with.
      bonus = courierId === o.courierId ? o.courierBonus : c.kind === "platform" ? await this.bonuses.bonusFor(o.cityId) : 0;
    }
    const { count } = await this.prisma.order.updateMany({
      where: { id: o.id, status: { in: ["placed", "cooking", "ready"] } },
      data: { courierId, courierBonus: bonus, courierArrivedAt: null },
    });
    if (!count) throw bad("order_not_assignable");
    await this.dispatch.offer(o.id);
    if (courierId && courierId !== o.courierId) {
      this.push.notify([courierId], "courier_assigned", { n: o.number, store: await this.storeName(o.storeId) }, `/courier/order/${o.id}`);
    }
    return this.changed(o.id, o.courierId);
  }

  // courier
  courierCashOnHand(courierId: string): Promise<number> {
    return this.cash.cashOnHand(courierId);
  }

  private async assertCashCapacity(courier: { userId: string; cashLimit: number | null }, o: Order) {
    if (o.payment !== "cash") return;
    const { ok, onHand, limit } = await this.cash.canCarry(courier, o);
    if (!ok) throw bad("courier_cash_limit_reached", { onHand, limit });
  }

  async courierAccept(user: User, id: string) {
    const c = await this.prisma.courier.findUnique({ where: { userId: user.id } });
    if (!c || c.status !== "active") throw forbidden("courier_not_active");
    if (!c.online) throw bad("courier_offline");
    const o = await this.load(id);
    if (o.fulfillment !== "delivery") throw bad("not_delivery_order");
    const eligible = o.deliveryMode === "own" ? c.storeId === o.storeId : c.kind === "platform";
    if (!eligible) throw forbidden("order_not_offered");
    const busy = await this.prisma.order.count({ where: { courierId: user.id, status: { in: COURIER_ACTIVE } } });
    if (busy) throw bad("courier_has_active_order");
    await this.assertCashCapacity(c, o);
    // Zarify couriers take orders offered to them by dispatch; venue couriers pick from their venue's list.
    const offer = o.deliveryMode === "platform" ? await this.dispatch.liveOffer(user.id, id) : null;
    if (o.deliveryMode === "platform" && !offer) throw bad("offer_expired");
    // A Zarify courier's peak-hour and bad-weather bonus is fixed now: what they saw on the offer is what they get.
    const bonus = c.kind === "platform" ? await this.bonuses.bonusFor(o.cityId) : 0;
    const { count } = await this.prisma.order.updateMany({
      where: { id, courierId: null, status: { in: ["cooking", "ready"] } },
      data: { courierId: user.id, courierBonus: bonus },
    });
    if (!count) throw bad("order_already_taken");
    if (offer) await this.prisma.courierOffer.update({ where: { id: offer.id }, data: { status: "accepted" } });
    return this.changed(id);
  }

  private async assigned(user: User, id: string) {
    const o = await this.load(id);
    if (o.courierId !== user.id && user.role !== "admin") throw notFound("order_not_found");
    return o;
  }

  async courierArrived(user: User, id: string) {
    const o = await this.assigned(user, id);
    if (!["cooking", "ready"].includes(o.status)) throw bad("invalid_transition");
    await this.prisma.order.update({ where: { id }, data: { courierArrivedAt: new Date() } });
    return this.changed(id);
  }

  async courierPickup(user: User, id: string) {
    return this.move(await this.assigned(user, id), "picked_up", "courier", user);
  }

  async courierDeliver(user: User, id: string) {
    return this.move(await this.assigned(user, id), "delivered", "courier", user);
  }

  /** Not delivered. "No answer" and "refused" count as the customer's no-show (cash rules). */
  async courierFail(user: User, id: string, reason: string, code?: FailCode) {
    const noShow = code === "noAnswer" || code === "refused";
    return this.move(await this.assigned(user, id), "failed_delivery", "courier", user, { cancelReason: reason, ...(noShow ? { noShowAt: new Date() } : {}) });
  }

  /** Orders a courier may accept now: accepted by the store, unassigned, nearest first. */
  /**
   * What a courier may take now. Zarify couriers: the order dispatch offered them, with its deadline.
   * Venue couriers: their venue's orders waiting for a courier.
   */
  async offers(user: User) {
    const c = await this.prisma.courier.findUnique({ where: { userId: user.id } });
    if (!c || c.status !== "active" || !c.online) return [];
    const now = new Date();
    const live = c.kind === "platform" ? await this.prisma.courierOffer.findMany({ where: { courierId: c.userId, status: "offered", expiresAt: { gt: now } } }) : [];
    const orders = await this.prisma.order.findMany({
      where: {
        fulfillment: "delivery",
        courierId: null,
        status: { in: ["cooking", "ready"] },
        ...(c.kind === "store" ? { storeId: c.storeId ?? "-", deliveryMode: "own" } : { deliveryMode: "platform", id: { in: live.map((o) => o.orderId) } }),
      },
      include: { store: true, items: true },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    const here = c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null;
    return orders
      .map((o) => ({
        ...o,
        distanceToStoreKm: here ? distanceKm(here, o.store) : null,
        offerExpiresAt: live.find((x) => x.orderId === o.id)?.expiresAt ?? null,
      }))
      .sort((a, b) => (a.distanceToStoreKm ?? 0) - (b.distanceToStoreKm ?? 0));
  }
}
