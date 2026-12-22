import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import type { Currency, OrderStatus, Prisma, User } from "@prisma/client";
import { ACTIVE_STATUSES, courierCashLimit, CURRENCIES } from "@zarify/shared";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { amount, sum } from "../common/amount";
import { bad, notFound, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CashService } from "../orders/cash.service";
import { DispatchService } from "../orders/dispatch.service";
import { OrdersService } from "../orders/orders.service";
import { localized } from "../common/localized";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";
import { DocumentsService } from "../courier/documents.service";
import { PayoutsService } from "../courier/payouts.service";
import { missingCourierDocs } from "@zarify/shared";
import { DOC_TO_CHECK } from "../store/application.service";

const phone = z.string().regex(/^\+\d{7,15}$/, "phone_invalid");
/** null: back to their city's limit. */
const cashLimit = sum.nullable();
const ORDER_STATUSES = ["awaiting_payment", "placed", "cooking", "ready", "picked_up", "delivered", "failed_delivery", "rejected", "cancelled"] as const;

/** Admin web: the platform's operators. */
@Controller("admin")
@Auth("admin")
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cash: CashService,
    private readonly orders: OrdersService,
    private readonly push: PushService,
    private readonly live: RealtimeService,
    private readonly documents: DocumentsService,
    private readonly payouts: PayoutsService,
    private readonly dispatch: DispatchService,
  ) {}

  // ---------- dashboard ----------

  /**
   * Sign-in codes sent through Prelude over the last `days` (1–90): per channel, how many went out, reached the
   * phone, could not be delivered, are still unknown and led to a sign-in, and what Prelude charged.
   */
  @Get("sign-in-codes")
  async signInCodes(@Query("days") daysParam?: string) {
    const days = Math.min(90, Math.max(1, Math.round(Number(daysParam) || 7)));
    const rows = await this.prisma.otpCode.findMany({
      where: { provider: "prelude", createdAt: { gt: new Date(Date.now() - days * 86_400_000) } },
      select: { channel: true, delivery: true, consumedAt: true, cost: true, costCurrency: true },
    });
    const by = new Map<string, { channel: string; sent: number; delivered: number; undeliverable: number; pending: number; signedIn: number }>();
    const cost = new Map<string, number>();
    for (const r of rows) {
      const ch = r.channel ?? "unknown";
      const c = by.get(ch) ?? by.set(ch, { channel: ch, sent: 0, delivered: 0, undeliverable: 0, pending: 0, signedIn: 0 }).get(ch)!;
      c.sent++;
      // A code that was typed in reached the phone, whatever the report says.
      if (r.consumedAt || r.delivery === "delivered") c.delivered++;
      else if (r.delivery === "undeliverable") c.undeliverable++;
      else c.pending++;
      if (r.consumedAt) c.signedIn++;
      if (r.cost && r.costCurrency && Number.isFinite(Number(r.cost))) cost.set(r.costCurrency, (cost.get(r.costCurrency) ?? 0) + Number(r.cost));
    }
    return {
      days,
      channels: [...by.values()].sort((a, b) => b.sent - a.sent),
      cost: [...cost].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 10_000) / 10_000 })),
    };
  }

  @Get("summary")
  async summary() {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const [today, active, unanswered, onlineCouriers, pendingCouriers, openStores, stores, applications, platformCash] = await Promise.all([
      this.prisma.order.groupBy({ by: ["currency", "status"], where: { createdAt: { gte: dayStart } }, _count: true, _sum: { total: true } }),
      this.prisma.order.groupBy({ by: ["status"], where: { status: { in: [...ACTIVE_STATUSES] as OrderStatus[] } }, _count: true }),
      // Orders whose venue has been silent so long that the admins were alerted.
      this.prisma.order.count({ where: { status: "placed", unanswered: { gte: 2 } } }),
      this.prisma.courier.count({ where: { online: true, status: "active" } }),
      this.prisma.courier.count({ where: { status: "pending" } }),
      this.prisma.store.count({ where: { isOpen: true, verification: "approved" } }),
      this.prisma.store.count({ where: { verification: "approved" } }),
      // Applications waiting, and approved venues with a newer document to check.
      this.prisma.store.count({ where: { OR: [{ verification: "pending" }, { verification: "approved", documents: { some: DOC_TO_CHECK } }] } }),
      // Cash platform couriers hold for Shaeen Adolt and have not handed in yet.
      this.prisma.ledgerEntry.groupBy({ by: ["currency"], where: { fromParty: "courier", toParty: "platform", reason: "cash_collected", handInId: null }, _sum: { amount: true } }),
    ]);
    const byCurrency: Partial<Record<Currency, { orders: number; delivered: number; revenue: number }>> = {};
    for (const r of today) {
      const x = (byCurrency[r.currency] ??= { orders: 0, delivered: 0, revenue: 0 });
      x.orders += r._count;
      if (r.status === "delivered") {
        x.delivered += r._count;
        x.revenue += r._sum.total ?? 0;
      }
    }
    return {
      today: byCurrency,
      active: Object.fromEntries(active.map((r) => [r.status, r._count])),
      unanswered,
      couriers: { online: onlineCouriers, pending: pendingCouriers },
      stores: { open: openStores, total: stores, applications },
      courierCash: Object.fromEntries(platformCash.map((r) => [r.currency, r._sum.amount ?? 0])),
    };
  }

  // ---------- orders ----------

  @Get("orders")
  async listOrders(@Query() query: unknown) {
    const q = parse(
      z.object({
        status: z.enum([...ORDER_STATUSES, "active"]).optional(),
        storeId: z.string().optional(),
        q: z.string().trim().optional(),
        page: z.coerce.number().int().min(1).default(1),
      }),
      query,
    );
    const status = q.status === "active" ? { in: [...ACTIVE_STATUSES] as OrderStatus[] } : q.status;
    // Longer digits are a phone, not an order number (which would not fit the column).
    const n = q.q && /^\d+$/.test(q.q) && Number(q.q) <= 2_147_483_647 ? Number(q.q) : null;
    const where: Prisma.OrderWhereInput = {
      status,
      storeId: q.storeId,
      OR: q.q ? [...(n ? [{ number: n }] : []), { customer: { phone: { contains: q.q } } }, { customer: { name: { contains: q.q, mode: "insensitive" } } }] : undefined,
    };
    const size = 50;
    const [total, rows] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: {
          store: { select: { id: true, name: true } },
          customer: { select: { name: true, phone: true } },
          courier: { include: { user: { select: { name: true, phone: true } } } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * size,
        take: size,
      }),
    ]);
    return { total, page: q.page, pageSize: size, rows };
  }

  @Get("orders/:id")
  async order(@Param("id") id: string) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        events: { orderBy: { createdAt: "asc" } },
        store: { select: { id: true, name: true, deliveryMode: true } },
        customer: { select: { id: true, name: true, phone: true } },
        courier: { include: { user: { select: { name: true, phone: true } } } },
        ledger: true,
        rating: true,
        calls: { orderBy: { createdAt: "asc" }, select: { id: true, fromUserId: true, createdAt: true } },
      },
    });
    if (!o) throw notFound("order_not_found");
    return o;
  }

  @Post("orders/:id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.adminCancel(user, id, parse(z.object({ reason: z.string().min(1).max(200) }), body).reason);
  }

  /** Assign or reassign a courier; `courierId: null` takes the order off its courier. */
  @Post("orders/:id/assign")
  @HttpCode(200)
  assign(@Param("id") id: string, @Body() body: unknown) {
    return this.orders.adminAssign(id, parse(z.object({ courierId: z.string().nullable() }), body).courierId);
  }

  // ---------- couriers ----------

  @Get("couriers")
  async couriers() {
    const list = await this.prisma.courier.findMany({
      include: {
        user: { select: { name: true, phone: true, blocked: true } },
        store: { select: { id: true, name: true } },
        city: { select: { id: true, name: true, currency: true, courierCashLimit: true } },
        zone: { select: { id: true, name: true } },
        documents: { select: { kind: true, status: true, expiresAt: true } },
      },
      orderBy: [{ status: "asc" }, { user: { name: "asc" } }],
    });
    const owed = await this.payouts.balances(list.map((c) => c.userId));
    const now = new Date();
    const [open, active, offers] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({ by: ["fromId", "currency"], where: { fromParty: "courier", reason: "cash_collected", handInId: null }, _sum: { amount: true } }),
      this.prisma.order.groupBy({ by: ["courierId"], where: { courierId: { not: null }, status: { in: ["placed", "cooking", "ready", "picked_up"] } }, _count: true }),
      // Offers of the last 14 days, as dispatch weighs them.
      this.prisma.courierOffer.groupBy({ by: ["courierId", "status"], where: { createdAt: { gte: new Date(now.getTime() - 14 * 86_400_000) }, status: { in: ["accepted", "declined", "expired"] } }, _count: true }),
    ]);
    const offerCount = (id: string, ...st: string[]) => offers.filter((r) => r.courierId === id && st.includes(r.status)).reduce((a, r) => a + r._count, 0);
    return list.map(({ documents, city, ...c }) => ({
      ...c,
      city: city && { id: city.id, name: city.name, currency: city.currency },
      // What applies to them, and what an admin set for them alone (null: their city's limit). Unknown without a city.
      cashLimit: c.cashLimit ?? (city && courierCashLimit(null, city.courierCashLimit, city.currency)),
      ownCashLimit: c.cashLimit,
      openCash: open.filter((r) => r.fromId === c.userId).map((r) => ({ currency: r.currency, amount: r._sum.amount ?? 0 })),
      activeOrders: active.find((r) => r.courierId === c.userId)?._count ?? 0,
      offers: { total: offerCount(c.userId, "accepted", "declined", "expired"), skipped: offerCount(c.userId, "declined", "expired") },
      // Shaeen Adolt couriers: documents still to approve (missing, waiting, sent back or expired), and what Shaeen Adolt owes them.
      documents:
        c.kind === "platform"
          ? { missing: missingCourierDocs(c.vehicle, documents, now).length, pending: documents.filter((d) => d.status === "pending").length, expired: documents.filter((d) => d.status === "approved" && d.expiresAt && d.expiresAt <= now).length }
          : null,
      owed: Object.entries(owed.get(c.userId) ?? {}).filter(([, n]) => n).map(([currency, amount]) => ({ currency, amount })),
    }));
  }

  /**
   * Make a user a courier (platform or store-employed), or change the fields sent of one who is. A new Shaeen Adolt
   * courier waits ("pending") until their documents are approved, like one who applied in the app.
   */
  @Post("couriers")
  async upsertCourier(@Body() body: unknown) {
    const b = parse(
      z.object({
        phone,
        name: z.string().trim().min(1),
        kind: z.enum(["platform", "store"]).optional(),
        storeId: z.string().optional(),
        status: z.enum(["pending", "active", "blocked"]).optional(),
        vehicle: z.string().optional(),
        cashLimit: cashLimit.optional(),
        cityId: z.string().optional(),
      }),
      body,
    );
    const { phone: tel, name, ...rest } = b;
    const existing = await this.prisma.user.findUnique({ where: { phone: tel }, include: { courier: true } });
    // An admin's or a venue's phone here is a mistake: becoming a courier would take their account away.
    if (existing && existing.role !== "customer" && existing.role !== "courier") throw bad("user_has_other_role", { role: existing.role });
    if (existing?.courier) return this.updateCourier(existing.id, { name, ...rest });
    const kind = b.kind ?? "platform";
    if (kind === "store" && !b.storeId) throw bad("store_required");
    const status = b.status ?? (kind === "platform" ? "pending" : "active");
    if (kind === "platform" && status === "active") throw bad("courier_documents_missing", { missing: missingCourierDocs(b.vehicle ?? "", []) });
    const data = { kind, storeId: kind === "store" ? b.storeId : null, status, vehicle: b.vehicle ?? "", cashLimit: b.cashLimit, cityId: await this.courierCity(kind, b.storeId, b.cityId) };
    const user = await this.prisma.user.upsert({
      where: { phone: tel },
      create: { phone: tel, name, role: "courier" },
      update: { role: "courier", ...(existing?.name ? {} : { name }) },
    });
    return this.prisma.courier.create({ data: { userId: user.id, ...data } });
  }

  @Patch("couriers/:userId")
  async updateCourier(@Param("userId") userId: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        name: z.string().trim().min(1).optional(),
        status: z.enum(["pending", "active", "blocked"]).optional(),
        vehicle: z.string().optional(),
        cashLimit: cashLimit.optional(),
        kind: z.enum(["platform", "store"]).optional(),
        storeId: z.string().nullable().optional(),
        cityId: z.string().nullable().optional(),
        zoneId: z.string().nullable().optional(),
      }),
      body,
    );
    const { name, ...data } = b;
    if (data.kind === "platform") data.storeId = null;
    if (data.kind === "store" && !data.storeId) throw bad("store_required");
    const before = await this.prisma.courier.findUnique({ where: { userId } });
    if (!before) throw notFound("courier_not_found");
    const kind = data.kind ?? before.kind;
    // A Shaeen Adolt courier starts work only once an admin has checked all their documents.
    if (kind === "platform" && (data.status ?? before.status) === "active" && (before.status !== "active" || before.kind !== "platform")) await this.documents.assertComplete(userId, data.vehicle);
    if (data.cityId !== undefined || data.kind || data.storeId) data.cityId = await this.courierCity(kind, data.storeId ?? before.storeId, data.cityId === undefined ? before.cityId : data.cityId);
    // A zone of the courier's city (Shaeen Adolt couriers only; one with no city takes the zone's); moving them to
    // another city drops it.
    const cityId = data.cityId === undefined ? before.cityId : data.cityId;
    if (data.zoneId) {
      const zone = await this.prisma.deliveryZone.findUnique({ where: { id: data.zoneId }, select: { cityId: true } });
      if (!zone || kind !== "platform" || (cityId && zone.cityId !== cityId)) throw bad("zone_not_in_city");
      data.cityId = zone.cityId;
    } else if (data.zoneId === undefined && before.zoneId && (cityId !== before.cityId || kind !== "platform")) data.zoneId = null;
    const c = await this.prisma.courier.update({ where: { userId }, data: { ...data, online: data.status && data.status !== "active" ? false : undefined } });
    if (name) await this.prisma.user.update({ where: { id: userId }, data: { name } });
    if (before.status === "pending" && c.status === "active") this.push.notify([userId], "courier_approved", {}, "/courier");
    if (before.status !== c.status) this.live.publish([`user:${userId}`], { type: "changed", scope: "courier", id: userId });
    return c;
  }

  /** A venue courier works in the venue's city; a Shaeen Adolt courier in the city given (which must exist). */
  private async courierCity(kind: string, storeId: string | null | undefined, cityId: string | null | undefined) {
    if (kind === "store" && storeId) {
      const s = await this.prisma.store.findUnique({ where: { id: storeId }, select: { cityId: true } });
      if (!s) throw bad("store_not_found");
      return s.cityId;
    }
    if (cityId && !(await this.prisma.city.count({ where: { id: cityId } }))) throw bad("city_not_found");
    return cityId ?? null;
  }

  @Get("couriers/:courierId/cash")
  courierCash(@Param("courierId") courierId: string) {
    return this.cash.openCash(courierId, "platform", null);
  }

  /**
   * Platform courier hands cash in at the hub. With `payout`, they keep that much of it as their pay
   * (it may not exceed what Shaeen Adolt owes them): both are recorded together.
   */
  @Post("couriers/:courierId/hand-in")
  handIn(@CurrentUser() user: User, @Param("courierId") courierId: string, @Body() body: unknown) {
    const { amount, payout } = parse(z.object({ amount: sum, payout: sum.optional() }), body);
    if (payout) return this.payouts.handInKeepingPay(user, courierId, amount, payout);
    return this.cash.handIn(user, courierId, "platform", null, amount);
  }

  // ---------- venues ----------

  @Get("stores")
  async stores() {
    const list = await this.prisma.store.findMany({
      where: { verification: "approved" },
      include: { partner: true, city: { select: { currency: true } }, _count: { select: { staff: true, couriers: true } } },
      orderBy: { name: "asc" },
    });
    return Promise.all(list.map(async (s) => ({ ...s, balance: await this.cash.storeBalance(s.id) })));
  }

  @Patch("stores/:id")
  async updateStore(@Param("id") id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        isOpen: z.boolean().optional(),
        deliveryMode: z.enum(["platform", "own"]).optional(),
        platformFallback: z.boolean().optional(),
        minOrder: amount.optional(),
        commissionPercent: z.number().int().min(0).max(100).optional(),
      }),
      body,
    );
    const { commissionPercent, ...data } = b;
    const s = await this.prisma.store.update({ where: { id }, data });
    if (commissionPercent != null) await this.prisma.partner.update({ where: { id: s.partnerId }, data: { commissionPercent } });
    return s;
  }

  @Get("stores/:storeId/staff")
  staff(@Param("storeId") storeId: string) {
    return this.prisma.storeStaff.findMany({ where: { storeId }, include: { user: { select: { id: true, name: true, phone: true } } } });
  }

  @Post("stores/:storeId/staff")
  async addStaff(@Param("storeId") storeId: string, @Body() body: unknown) {
    const b = parse(z.object({ phone, name: z.string().default(""), role: z.enum(["owner", "manager", "cashier"]).default("manager") }), body);
    const existing = await this.prisma.user.findUnique({ where: { phone: b.phone } });
    if (existing && existing.role !== "customer" && existing.role !== "store_staff") throw bad("user_has_other_role", { role: existing.role });
    const user = await this.prisma.user.upsert({
      where: { phone: b.phone },
      create: { phone: b.phone, name: b.name, role: "store_staff" },
      // The name they gave themselves stays.
      update: { role: "store_staff", ...(b.name && !existing?.name ? { name: b.name } : {}) },
    });
    return this.prisma.storeStaff.upsert({
      where: { userId_storeId: { userId: user.id, storeId } },
      create: { userId: user.id, storeId, role: b.role },
      update: { role: b.role },
    });
  }

  @Delete("stores/:storeId/staff/:userId")
  async removeStaff(@Param("storeId") storeId: string, @Param("userId") userId: string) {
    await this.prisma.storeStaff.delete({ where: { userId_storeId: { userId, storeId } } });
    // Back to a plain customer when they no longer work anywhere.
    if (!(await this.prisma.storeStaff.count({ where: { userId } }))) await this.prisma.user.updateMany({ where: { id: userId, role: "store_staff" }, data: { role: "customer" } });
    return { ok: true };
  }

  /**
   * Record a payment between Shaeen Adolt and a venue. `direction: "to_store"` = Shaeen Adolt paid the venue;
   * `"from_store"` = the venue paid Shaeen Adolt. It is written as a reverse obligation, so the balance
   * moves toward zero; the amount may not exceed what is owed.
   */
  @Post("stores/:storeId/settlements")
  async settle(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    const b = parse(
      z.object({ direction: z.enum(["to_store", "from_store"]), amount: sum, currency: z.enum(Object.keys(CURRENCIES) as [Currency, ...Currency[]]) }),
      body,
    );
    await this.prisma.$transaction(async (tx) => {
      // One payment at a time per venue, so two clicks (or two admins) cannot both use the same balance.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
      if (!locked.length) throw notFound("store_not_found");
      const owed = (await this.cash.storeBalance(storeId, tx))[b.currency] ?? 0; // > 0: Shaeen Adolt owes the venue
      const max = b.direction === "to_store" ? owed : -owed;
      if (b.amount > max) throw bad("amount_exceeds_balance", { max: Math.max(0, max) });
      await tx.ledgerEntry.create({
        data:
          b.direction === "to_store"
            ? { currency: b.currency, fromParty: "store", fromId: storeId, toParty: "platform", amount: b.amount, reason: "payout_paid" }
            : { currency: b.currency, fromParty: "platform", toParty: "store", toId: storeId, amount: b.amount, reason: "store_payment_received" },
      });
    });
    void user;
    return this.cash.storeBalance(storeId);
  }

  @Get("stores/:storeId/ledger")
  ledger(@Param("storeId") storeId: string) {
    return this.prisma.ledgerEntry.findMany({
      where: { OR: [{ fromParty: "store", fromId: storeId }, { toParty: "store", toId: storeId }] },
      include: { order: { select: { number: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  // ---------- promo codes ----------

  @Get("promos")
  promos() {
    return this.prisma.promo.findMany({ orderBy: { code: "asc" } });
  }

  @Post("promos")
  createPromo(@Body() body: unknown) {
    const b = parse(
      z.object({
        code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "code_invalid"),
        title: localized,
        kind: z.enum(["percent", "free_delivery"]),
        percent: z.number().int().min(0).max(90).default(0),
        maxDiscount: amount.default(0),
        weekday: z.number().int().min(0).max(6).nullable().default(null),
        firstOrder: z.boolean().default(false),
        perCustomer: z.number().int().min(0).max(1000).default(0),
        listed: z.boolean().default(false),
        active: z.boolean().default(true),
      }),
      body,
    );
    if (b.kind === "percent" && !b.percent) throw bad("percent_required");
    return this.prisma.promo.create({ data: b });
  }

  @Patch("promos/:code")
  updatePromo(@Param("code") code: string, @Body() body: unknown) {
    const b = parse(z.object({ active: z.boolean().optional(), percent: z.number().int().min(0).max(90).optional(), maxDiscount: amount.optional(), firstOrder: z.boolean().optional(), perCustomer: z.number().int().min(0).max(1000).optional(), listed: z.boolean().optional() }), body);
    return this.prisma.promo.update({ where: { code }, data: b });
  }

  // ---------- users ----------

  /**
   * Block someone, or make them an admin and back. Couriers and venue staff are added on their own pages, which
   * create what their part of the app needs.
   */
  @Patch("users/:id")
  async updateUser(@CurrentUser() me: User, @Param("id") id: string, @Body() body: unknown) {
    const b = parse(z.object({ role: z.enum(["customer", "admin"]).optional(), blocked: z.boolean().optional() }), body);
    // An admin can't lock themselves out.
    if (id === me.id && (b.blocked || (b.role && b.role !== "admin"))) throw bad("cannot_change_self");
    const role = b.role && (await this.newRole(id, b.role));
    const user = await this.prisma.user.update({ where: { id }, data: { ...b, role } });
    if (b.blocked) {
      // A blocked courier can't open the app: off the line, and the order offered to them goes to the next one.
      await this.prisma.courier.updateMany({ where: { userId: id }, data: { online: false } });
      const held = await this.prisma.courierOffer.findMany({ where: { courierId: id, status: "offered" }, select: { orderId: true } });
      for (const h of held) await this.dispatch.decline(id, h.orderId);
    }
    return user;
  }

  /** The role that leaves a working account: an admin who still is on a venue's staff goes back to that. */
  private async newRole(id: string, role: "customer" | "admin") {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { role: true, courier: { select: { userId: true } }, _count: { select: { staff: true } } } });
    if (!u) throw notFound("user_not_found");
    if (u.role === role) return role;
    if (u.role === "courier" || (role === "customer" && u.role === "store_staff")) throw bad("user_has_other_role", { role: u.role });
    if (role === "admin") return role;
    return u.courier ? "courier" : u._count.staff ? "store_staff" : "customer";
  }
}
