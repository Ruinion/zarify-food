import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Currency, type User } from "@prisma/client";
import { minutesToTime } from "@zarify/shared";
import type { Request } from "express";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, notFound, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { BonusService } from "../courier/bonus.service";
import { DocumentsService, docKind } from "../courier/documents.service";
import { PayoutsService } from "../courier/payouts.service";
import { MAX_UPLOAD_BYTES, publicBase } from "../files/files.service";
import { CashService } from "../orders/cash.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";
import { AuditInterceptor } from "./audit.interceptor";

const money = z.number().int().positive().max(1_000_000_000);
const weekdays = z.array(z.number().int().min(0).max(6)).min(1).max(7);
const fromMin = z.number().int().min(0).max(1439);
const toMin = z.number().int().min(1).max(1440);
/** Every week on `weekdays` (0 = Sunday), `fromMin`–`toMin` minutes after midnight, city time; `toMin` <= `fromMin` runs past midnight. */
const peakBody = z.object({ kind: z.literal("peak"), amount: money, weekdays, fromMin, toMin });
/** Bad weather: from now, for `hours` (null: until switched off). */
const weatherBody = z.object({ kind: z.literal("weather"), amount: money, hours: z.number().int().min(1).max(48).nullable() });

/** Admin web: a courier's documents and pay, and the cities' courier bonuses. */
@Controller("admin")
@Auth("admin")
@UseInterceptors(AuditInterceptor)
export class AdminCouriersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly payouts: PayoutsService,
    private readonly bonuses: BonusService,
    private readonly cash: CashService,
    private readonly push: PushService,
    private readonly live: RealtimeService,
  ) {}

  // ---------- one courier ----------

  /** Everything about one courier: profile, documents (with 15-minute links), money owed and paid, recent deliveries. */
  @Get("couriers/:userId")
  async courier(@Param("userId") userId: string, @Req() req: Request) {
    const c = await this.prisma.courier.findUnique({
      where: { userId },
      include: { user: { select: { name: true, phone: true, blocked: true, createdAt: true } }, store: { select: { id: true, name: true } }, city: { select: { id: true, name: true, currency: true } } },
    });
    if (!c) throw notFound("courier_not_found");
    const [docs, balance, available, payouts, requests, open, deliveries] = await Promise.all([
      this.documents.list(userId, publicBase(req)),
      this.payouts.balance(userId),
      this.payouts.available(userId),
      this.payouts.list(userId),
      this.payouts.requests(userId, 10),
      this.cash.openCash(userId, c.kind === "store" ? "store" : "platform", c.kind === "store" ? c.storeId : null),
      this.prisma.order.findMany({
        where: { courierId: userId, status: "delivered" },
        select: { id: true, number: true, currency: true, courierPay: true, courierBonus: true, tip: true, payment: true, updatedAt: true, store: { select: { name: true } } },
        orderBy: { updatedAt: "desc" },
        take: 30,
      }),
    ]);
    return {
      ...c,
      documents: docs,
      balance,
      available,
      payouts,
      requests,
      openCash: { amount: open.amount, currency: open.entries[0]?.currency ?? c.city?.currency ?? null },
      deliveries,
    };
  }

  /** An admin uploads a document's scan for the courier (e.g. at the hub); it then waits for review like any other. */
  @Post("couriers/:userId/documents/:kind")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 4 * MAX_UPLOAD_BYTES, files: 1 } }))
  async uploadDocument(@Param("userId") userId: string, @Param("kind") kind: string, @UploadedFile() file: { buffer: Buffer } | undefined) {
    const k = parse(docKind, kind);
    if (!file) throw bad("file_required");
    return this.documents.upload(userId, k, file.buffer);
  }

  /** Approve a document (with its expiry date, if it has one) or send it back with a reason. */
  @Post("couriers/:userId/documents/:kind/review")
  @HttpCode(200)
  review(@CurrentUser() user: User, @Param("userId") userId: string, @Param("kind") kind: string, @Body() body: unknown) {
    return this.documents.review(user, userId, parse(docKind, kind), body);
  }

  /** Pay a Shaeen Adolt courier what Shaeen Adolt owes them, or part of it: in cash at the hub, or by transfer. */
  @Post("couriers/:userId/payouts")
  async payout(@CurrentUser() user: User, @Param("userId") userId: string, @Body() body: unknown) {
    const b = parse(z.object({ currency: z.enum(Currency), amount: money, method: z.enum(["cash", "transfer"]), note: z.string().trim().max(200).default("") }), body);
    return this.payouts.pay(user, userId, b);
  }

  // ---------- payout requests (transfers the couriers asked for) ----------

  /** Waiting requests, those in bank files, or closed ones; with the courier and the account to pay to. */
  @Get("payout-requests")
  async payoutRequests(@Query() q: unknown) {
    const { view, currency } = parse(z.object({ view: z.enum(["requested", "sending", "done"]).default("requested"), currency: z.enum(Currency).optional() }), q);
    return this.payouts.queue(view, currency);
  }

  /** Put waiting requests of one currency into a bank file for the bank's bulk payments; returns the CSV. */
  @Post("payout-requests/export")
  @HttpCode(200)
  exportPayouts(@Body() body: unknown) {
    const { ids } = parse(z.object({ ids: z.array(z.string().min(1)).min(1).max(1000) }), body);
    return this.payouts.exportBatch(ids);
  }

  /** A bank file again. */
  @Get("payout-batches/:batchId")
  payoutBatch(@Param("batchId") batchId: string) {
    return this.payouts.batch(batchId);
  }

  /** Every transfer of a bank file was paid. */
  @Post("payout-batches/:batchId/paid")
  @HttpCode(200)
  batchPaid(@CurrentUser() user: User, @Param("batchId") batchId: string) {
    return this.payouts.markBatchPaid(user, batchId);
  }

  /** One transfer was paid (from a bank file, or straight from the queue). */
  @Post("payout-requests/:id/paid")
  @HttpCode(200)
  requestPaid(@CurrentUser() user: User, @Param("id") id: string) {
    return this.payouts.markPaid(user, id);
  }

  /** The bank returned a transfer, or it is turned down; the courier sees the reason. */
  @Post("payout-requests/:id/fail")
  @HttpCode(200)
  requestFailed(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(200) }), body);
    return this.payouts.fail(user, id, reason);
  }

  // ---------- bonuses ----------

  /** A city's bonuses: peak hours every week, and bad-weather bonuses (newest first), with which run now. */
  @Get("cities/:cityId/bonuses")
  async cityBonuses(@Param("cityId") cityId: string) {
    const city = await this.prisma.city.findUnique({ where: { id: cityId }, select: { id: true, name: true, currency: true, timezone: true } });
    if (!city) throw notFound("city_not_found");
    const [rules, live] = await Promise.all([
      this.prisma.courierBonus.findMany({ where: { cityId }, orderBy: [{ kind: "asc" }, { createdAt: "desc" }], take: 100 }),
      this.bonuses.live(cityId),
    ]);
    return {
      city,
      bonuses: rules.map((r) => ({ ...r, from: minutesToTime(r.fromMin), to: minutesToTime(r.toMin), live: live.some((l) => l.id === r.id) })),
    };
  }

  /** Add a peak-hours bonus, or switch on a bad-weather bonus from now (couriers of the city are told). */
  @Post("cities/:cityId/bonuses")
  async addBonus(@Param("cityId") cityId: string, @Body() body: unknown) {
    const city = await this.prisma.city.findUnique({ where: { id: cityId }, select: { id: true, currency: true } });
    if (!city) throw notFound("city_not_found");
    const b = parse(z.discriminatedUnion("kind", [peakBody, weatherBody]), body);
    if (b.kind === "peak" && b.fromMin === b.toMin) throw bad("bonus_hours_invalid");
    const now = new Date();
    const rule = await this.prisma.courierBonus.create({
      data:
        b.kind === "peak"
          ? { cityId, kind: "peak", amount: b.amount, weekdays: [...new Set(b.weekdays)].sort(), fromMin: b.fromMin, toMin: b.toMin }
          : { cityId, kind: "weather", amount: b.amount, weekdays: [], startsAt: now, endsAt: b.hours ? new Date(now.getTime() + b.hours * 3600_000) : null },
    });
    if (rule.kind === "weather") {
      // Bring couriers online: every approved Shaeen Adolt courier of the city hears about it.
      const couriers = await this.prisma.courier.findMany({ where: { kind: "platform", status: "active", cityId, user: { blocked: false } }, select: { userId: true } });
      this.push.notify(couriers.map((c) => c.userId), "courier_weather_bonus", { amount: { minor: rule.amount, currency: city.currency } }, "/courier");
    }
    this.live.publish(["offers:platform", "admin"], { type: "changed", scope: "courier" });
    return rule;
  }

  /** Change a bonus's amount or hours, switch it on or off, or end a bad-weather bonus now (`end: true`). */
  @Patch("bonuses/:id")
  async updateBonus(@Param("id") id: string, @Body() body: unknown) {
    const rule = await this.prisma.courierBonus.findUnique({ where: { id } });
    if (!rule) throw notFound("bonus_not_found");
    const b = parse(
      z.object({ amount: money.optional(), active: z.boolean().optional(), end: z.literal(true).optional(), weekdays: weekdays.optional(), fromMin: fromMin.optional(), toMin: toMin.optional() }),
      body,
    );
    const from = b.fromMin ?? rule.fromMin;
    const to = b.toMin ?? rule.toMin;
    if (rule.kind === "peak" && from === to) throw bad("bonus_hours_invalid");
    const updated = await this.prisma.courierBonus.update({
      where: { id },
      data: {
        amount: b.amount,
        active: b.active,
        ...(rule.kind === "peak" ? { weekdays: b.weekdays ? [...new Set(b.weekdays)].sort() : undefined, fromMin: from, toMin: to } : {}),
        ...(rule.kind === "weather" && b.end ? { endsAt: new Date() } : {}),
      },
    });
    this.live.publish(["offers:platform", "admin"], { type: "changed", scope: "courier" });
    return updated;
  }

  @Delete("bonuses/:id")
  @HttpCode(200)
  async deleteBonus(@Param("id") id: string) {
    const { count } = await this.prisma.courierBonus.deleteMany({ where: { id } });
    if (!count) throw notFound("bonus_not_found");
    this.live.publish(["offers:platform", "admin"], { type: "changed", scope: "courier" });
    return { ok: true };
  }
}
