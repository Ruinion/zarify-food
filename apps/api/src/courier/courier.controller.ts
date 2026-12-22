import { CallsService } from "../calls/calls.service";
import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Currency, type User } from "@prisma/client";
import type { Request } from "express";
import { courierCashLimit, expiredCourierDocs, FAIL_CODES, missingCourierDocs, type PayoutAccount } from "@zarify/shared";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, forbidden, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { courierStore } from "../common/public";
import { CashService } from "../orders/cash.service";
import { OrdersService } from "../orders/orders.service";
import { RealtimeService } from "../realtime/realtime.service";
import { DispatchService } from "../orders/dispatch.service";
import { distanceKm } from "../common/geo";
import { MAX_UPLOAD_BYTES, publicBase } from "../files/files.service";
import { BonusService } from "./bonus.service";
import { DocumentsService, docKind } from "./documents.service";
import { PayoutsService } from "./payouts.service";

const text = (max: number) => z.string().trim().min(2).max(max);
/** Where transfers go. Spaces and dashes in numbers are dropped. */
const payoutAccount = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("bank"),
    holder: text(100),
    bank: text(80),
    account: z.string().transform((v) => v.replace(/[\s-]/g, "").toUpperCase()).pipe(z.string().regex(/^[A-Z0-9]{6,34}$/, "payout_account_invalid")),
    bankCode: z.string().transform((v) => v.replace(/[\s-]/g, "").toUpperCase()).pipe(z.string().regex(/^([A-Z0-9]{3,11})?$/, "payout_account_invalid")).default(""),
  }),
  z.object({
    kind: z.literal("phone"),
    holder: text(100),
    bank: text(80),
    phone: z.string().transform((v) => v.replace(/[\s()-]/g, "")).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "phone_invalid")),
  }),
]);

@Controller("courier")
@Auth("courier")
export class CourierController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly cash: CashService,
    private readonly live: RealtimeService,
    private readonly dispatch: DispatchService,
    private readonly bonuses: BonusService,
    private readonly documents: DocumentsService,
    private readonly payouts: PayoutsService,
    private readonly calls: CallsService,
  ) {}

  private async me(user: User) {
    const c = await this.prisma.courier.findUnique({ where: { userId: user.id } });
    if (!c) throw forbidden("not_a_courier");
    return c;
  }

  private async platform(user: User) {
    const c = await this.me(user);
    if (c.kind !== "platform") throw forbidden("not_platform_courier");
    return c;
  }

  /** Who this courier hands cash to: their store, or the platform. */
  private cashParty(c: { kind: string; storeId: string | null }) {
    return c.kind === "store" ? { toParty: "store" as const, toId: c.storeId } : { toParty: "platform" as const, toId: null };
  }

  /**
   * Currency for the courier's totals: their store's city, else the city of their last order, else the
   * active city nearest to where they last were, else the first city.
   */
  private async currency(c: { userId: string; lat: number | null; lng: number | null; city: { currency: Currency } | null; store: { city: { currency: Currency } } | null }): Promise<Currency> {
    if (c.city) return c.city.currency;
    if (c.store) return c.store.city.currency;
    const last = await this.prisma.order.findFirst({ where: { courierId: c.userId }, orderBy: { createdAt: "desc" }, select: { currency: true } });
    if (last) return last.currency;
    const cities = await this.prisma.city.findMany({ where: { active: true }, orderBy: { id: "asc" }, select: { currency: true, lat: true, lng: true } });
    const here = c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null;
    if (here) cities.sort((a, b) => distanceKm(here, a) - distanceKm(here, b));
    return cities[0]?.currency ?? "USD";
  }

  @Get("me")
  async profile(@CurrentUser() user: User) {
    await this.me(user);
    const c = await this.prisma.courier.findUniqueOrThrow({
      where: { userId: user.id },
      include: { store: { include: { city: true } }, city: true, zone: { select: { name: true } }, documents: { select: { kind: true, status: true, expiresAt: true } } },
    });
    // A venue may give its courier several orders to take in one go; a Shaeen Adolt courier has one at a time.
    const active = await this.prisma.order.findMany({
      where: { courierId: user.id, status: { in: ["placed", "cooking", "ready", "picked_up"] } },
      orderBy: { createdAt: "asc" },
      // With masked calls the courier calls through Shaeen Adolt's number and never sees the customer's.
      include: { store: { select: courierStore }, items: true, customer: { select: { name: true, phone: !this.calls.masked } } },
    });
    const { toParty, toId } = this.cashParty(c);
    const currency = await this.currency(c);
    const open = await this.cash.openCash(user.id, toParty, toId, currency);
    const activeOrders = active.map((o) => ({ ...o, canCall: this.orders.canCall(o) }));
    const { store, documents, ...courier } = c;
    return {
      ...courier,
      // What is left before an admin can approve them (Shaeen Adolt couriers), and documents sent back.
      documents: c.kind === "platform" ? { missing: missingCourierDocs(c.vehicle, documents), expired: expiredCourierDocs(c.vehicle, documents), rejected: documents.filter((d) => d.status === "rejected").map((d) => d.kind), pending: documents.filter((d) => d.status === "pending").map((d) => d.kind) } : null,
      // Peak-hour and bad-weather bonuses running now in their city.
      bonuses: c.kind === "platform" ? await this.bonuses.live(c.cityId) : [],
      user: { name: user.name, phone: user.phone },
      storeName: store?.name ?? null,
      currency,
      cashLimit: await this.cashLimit(c),
      activeOrders,
      /** The oldest of them, for app versions that show one. */
      activeOrder: activeOrders[0] ?? null,
      cashOnHand: await this.orders.courierCashOnHand(user.id, currency),
      cashToHandIn: open.amount,
    };
  }

  /** The most cash they may hold: their own limit, else their city's. */
  private async cashLimit(c: Parameters<CourierController["currency"]>[0] & { cashLimit: number | null; city: { courierCashLimit: number | null } | null; store: { city: { courierCashLimit: number | null } } | null }) {
    return courierCashLimit(c.cashLimit, (c.city ?? c.store?.city)?.courierCashLimit, await this.currency(c));
  }

  /** Cash not yet handed in, by order, and past hand-ins. */
  @Get("cash")
  async cashSummary(@CurrentUser() user: User) {
    await this.me(user);
    const c = await this.prisma.courier.findUniqueOrThrow({ where: { userId: user.id }, include: { store: { include: { city: true } }, city: true } });
    const { toParty, toId } = this.cashParty(c);
    const currency = await this.currency(c);
    const [open, handIns] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        where: { fromParty: "courier", fromId: user.id, reason: "cash_collected", handInId: null, toParty, toId },
        include: { order: { select: { number: true, store: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.cashHandIn.findMany({ where: { courierId: user.id }, orderBy: { createdAt: "desc" }, take: 50 }),
    ]);
    return {
      to: toParty,
      storeName: c.store?.name ?? null,
      currency,
      cashLimit: await this.cashLimit(c),
      cashOnHand: await this.orders.courierCashOnHand(user.id, currency),
      open: open.map((e) => ({ id: e.id, amount: e.amount, currency: e.currency, createdAt: e.createdAt, orderNumber: e.order?.number ?? null, storeName: e.order?.store.name ?? null })),
      openTotal: open.filter((e) => e.currency === currency).reduce((a, e) => a + e.amount, 0),
      handIns: handIns.map((h) => ({ id: h.id, amount: h.amount, currency: h.currency, createdAt: h.createdAt })),
    };
  }

  @Post("online")
  @HttpCode(200)
  async online(@CurrentUser() user: User, @Body() body: unknown) {
    const c = await this.me(user);
    const { online } = parse(z.object({ online: z.boolean() }), body);
    if (online && c.status !== "active") throw forbidden("courier_not_active");
    const updated = await this.prisma.courier.update({ where: { userId: user.id }, data: { online } });
    if (online) await this.dispatch.offerAll();
    else {
      // Going offline hands back any offer the courier was holding.
      const held = await this.prisma.courierOffer.findMany({ where: { courierId: user.id, status: "offered" }, select: { orderId: true } });
      for (const h of held) await this.dispatch.decline(user.id, h.orderId);
    }
    return updated;
  }

  @Post("location")
  @HttpCode(200)
  async location(@CurrentUser() user: User, @Body() body: unknown) {
    const c = await this.me(user);
    const p = parse(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }), body);
    await this.prisma.courier.update({ where: { userId: user.id }, data: { ...p, locationAt: new Date() } });
    // The customers' tracking screens refresh the courier's position.
    const active = await this.prisma.order.findMany({ where: { courierId: user.id, status: { in: ["cooking", "ready", "picked_up"] } }, select: { customerId: true } });
    if (active.length) this.live.publish(active.map((o) => `user:${o.customerId}`), { type: "changed", scope: "location" });
    // The app's background location task stops itself once this is false.
    return { ok: true, online: c.online };
  }

  @Get("offers")
  async offers(@CurrentUser() user: User) {
    const list = await this.orders.offers(user);
    const c = await this.prisma.courier.findUnique({ where: { userId: user.id }, select: { kind: true } });
    if (c?.kind !== "platform" || !list.length) return list;
    // The bonus the courier gets if they take the order now.
    const byCity = new Map<string, number>();
    for (const o of list) if (!byCity.has(o.cityId)) byCity.set(o.cityId, await this.bonuses.bonusFor(o.cityId));
    return list.map((o) => ({ ...o, bonus: byCity.get(o.cityId) ?? 0 }));
  }

  // ---------- documents ----------

  /** Documents the courier must upload, and the state of each (with a 15-minute link to its photo). */
  @Get("documents")
  async documentList(@CurrentUser() user: User, @Req() req: Request) {
    await this.me(user);
    return this.documents.list(user.id, publicBase(req));
  }

  /** Upload a photo of a document (multipart field `file`); it replaces the last one and waits for review. */
  @Post("documents/:kind")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 4 * MAX_UPLOAD_BYTES, files: 1 } }))
  async uploadDocument(@CurrentUser() user: User, @Param("kind") kind: string, @UploadedFile() file: { buffer: Buffer } | undefined) {
    await this.me(user);
    const k = parse(docKind, kind);
    if (!file) throw bad("file_required");
    return this.documents.upload(user.id, k, file.buffer);
  }

  // ---------- money ----------

  /** What Shaeen Adolt owes the courier (pay, bonuses, card tips, less payouts), by currency, and their payouts. */
  @Get("payouts")
  async payoutList(@CurrentUser() user: User) {
    const c = await this.me(user);
    const [balance, available, payouts, requests] = await Promise.all([
      this.payouts.balance(user.id),
      this.payouts.available(user.id),
      this.payouts.list(user.id),
      this.payouts.requests(user.id),
    ]);
    return { balance, available, account: c.payoutAccount as PayoutAccount | null, payouts, requests };
  }

  /** Save where transfers go (Shaeen Adolt couriers; venue couriers are paid by their venue). */
  @Put("payout-account")
  async setPayoutAccount(@CurrentUser() user: User, @Body() body: unknown) {
    await this.platform(user);
    return this.payouts.setAccount(user.id, parse(payoutAccount, body));
  }

  /** Ask for (part of) what Shaeen Adolt owes, by transfer to the saved account. */
  @Post("payout-requests")
  async requestPayout(@CurrentUser() user: User, @Body() body: unknown) {
    await this.platform(user);
    return this.payouts.request(user.id, parse(z.object({ currency: z.enum(Currency), amount: z.number().int().positive().max(1_000_000_000) }), body));
  }

  /** Take a request back while it still waits for an admin. */
  @Post("payout-requests/:id/cancel")
  @HttpCode(200)
  cancelPayout(@CurrentUser() user: User, @Param("id") id: string) {
    return this.payouts.cancel(user.id, id);
  }

  /** Skip an offer: it goes to the next courier at once. */
  @Post("orders/:id/decline")
  @HttpCode(200)
  async decline(@CurrentUser() user: User, @Param("id") id: string) {
    if (!(await this.dispatch.decline(user.id, id))) throw bad("offer_expired");
    return { ok: true };
  }

  @Post("orders/:id/accept")
  @HttpCode(200)
  accept(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierAccept(user, id);
  }

  @Post("orders/:id/arrived")
  @HttpCode(200)
  arrived(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierArrived(user, id);
  }

  @Post("orders/:id/pickup")
  @HttpCode(200)
  pickup(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierPickup(user, id);
  }

  @Post("orders/:id/deliver")
  @HttpCode(200)
  deliver(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierDeliver(user, id);
  }

  @Post("orders/:id/fail")
  @HttpCode(200)
  fail(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    const b = parse(z.object({ reason: z.string().min(1).max(200), code: z.enum(FAIL_CODES).optional() }), body);
    return this.orders.courierFail(user, id, b.reason, b.code);
  }

  /** Earnings: pay fixed at delivery by the city's tariff (Shaeen Adolt couriers), bonuses and tips, from delivered orders. */
  @Get("earnings")
  async earnings(@CurrentUser() user: User) {
    await this.me(user);
    const delivered = await this.prisma.order.findMany({
      where: { courierId: user.id, status: "delivered" },
      select: { id: true, number: true, tip: true, courierPay: true, courierBonus: true, distanceKm: true, currency: true, updatedAt: true, store: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    return delivered.map(({ courierPay, courierBonus, ...o }) => ({ ...o, pay: courierPay, bonus: courierBonus, total: courierPay + courierBonus + o.tip }));
  }
}
