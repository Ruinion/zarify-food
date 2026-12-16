import { Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { Currency, PayoutMethod, Prisma, User } from "@prisma/client";
import { COURIER_EARNING_REASONS, type PayoutAccount } from "@zarify/shared";
import { bad, notFound } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CashService } from "../orders/cash.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";

type Db = PrismaService | Prisma.TransactionClient;

/** Requests still holding money: waiting for an admin, or in a bank file. */
const OPEN = ["requested", "sending"] as const;

/** One CSV cell: quoted when needed; text a person typed cannot start a spreadsheet formula. */
function cell(v: string | number, text = false): string {
  let s = String(v);
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Paying Shaeen Adolt couriers. The ledger says what Shaeen Adolt owes a courier: pay for each delivery ("courier_pay"),
 * bonuses ("courier_bonus") and tips paid by card ("tip"; cash tips stay in the courier's pocket). A payout
 * pays some of it: in cash at the hub, by transfer, or kept from the cash the courier hands in.
 * Balance = owed − paid out, per currency.
 *
 * Transfers can also start from the courier: they save a payout account and ask for (part of) their balance;
 * admins put waiting requests into a bank file (CSV, one currency per file) for the bank's bulk payments, then
 * mark each paid (a transfer payout is recorded) or failed. Money in open requests cannot be paid out twice.
 */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cash: CashService,
    private readonly live: RealtimeService,
    private readonly push: PushService,
  ) {}

  /** What Shaeen Adolt owes the courier now, by currency (only currencies with something owed or paid). */
  async balance(courierId: string, db: Db = this.prisma): Promise<Partial<Record<Currency, number>>> {
    const [owed, paid] = await Promise.all([
      db.ledgerEntry.groupBy({ by: ["currency"], where: { toParty: "courier", toId: courierId, fromParty: "platform", reason: { in: [...COURIER_EARNING_REASONS] } }, _sum: { amount: true } }),
      db.courierPayout.groupBy({ by: ["currency"], where: { courierId }, _sum: { amount: true } }),
    ]);
    const out: Partial<Record<Currency, number>> = {};
    for (const r of owed) out[r.currency] = (out[r.currency] ?? 0) + (r._sum.amount ?? 0);
    for (const r of paid) out[r.currency] = (out[r.currency] ?? 0) - (r._sum.amount ?? 0);
    return out;
  }

  /** Balances of many couriers at once (admin list). */
  async balances(courierIds: string[]): Promise<Map<string, Partial<Record<Currency, number>>>> {
    const [owed, paid] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({ by: ["toId", "currency"], where: { toParty: "courier", toId: { in: courierIds }, fromParty: "platform", reason: { in: [...COURIER_EARNING_REASONS] } }, _sum: { amount: true } }),
      this.prisma.courierPayout.groupBy({ by: ["courierId", "currency"], where: { courierId: { in: courierIds } }, _sum: { amount: true } }),
    ]);
    const out = new Map<string, Partial<Record<Currency, number>>>();
    const add = (id: string | null, c: Currency, n: number) => {
      if (!id) return;
      const b = out.get(id) ?? out.set(id, {}).get(id)!;
      b[c] = (b[c] ?? 0) + n;
    };
    for (const r of owed) add(r.toId, r.currency, r._sum.amount ?? 0);
    for (const r of paid) add(r.courierId, r.currency, -(r._sum.amount ?? 0));
    return out;
  }

  /** Record a payout; it may not be more than Shaeen Adolt owes in that currency. */
  async pay(admin: User, courierId: string, p: { currency: Currency; amount: number; method: Exclude<PayoutMethod, "from_cash">; note: string }) {
    const payout = await this.prisma.$transaction((tx) => this.record(tx, admin, courierId, p));
    this.after(courierId, p.amount, p.currency);
    return payout;
  }

  /**
   * The courier hands in their cash and keeps `payout` of it as their pay: the hand-in closes all their open
   * cash, and the payout (in the cash's currency) is recorded with it, in one transaction.
   */
  async handInKeepingPay(admin: User, courierId: string, cashAmount: number, payout: number) {
    let currency: Currency | null = null;
    const handIn = await this.cash.handIn(admin, courierId, "platform", null, cashAmount, async (tx, h) => {
      if (payout > h.amount) throw bad("amount_exceeds_balance", { max: h.amount });
      currency = h.currency;
      await this.record(tx, admin, courierId, { currency: h.currency, amount: payout, method: "from_cash", note: "", handInId: h.id });
    });
    if (currency) this.after(courierId, payout, currency);
    return handIn;
  }

  private async record(tx: Prisma.TransactionClient, admin: User, courierId: string, p: { currency: Currency; amount: number; method: PayoutMethod; note: string; handInId?: string; requestId?: string }) {
    await this.lock(tx, courierId);
    // What other open requests hold is not paid out again; a request's own payout may use its share.
    const max = (await this.available(courierId, tx, p.requestId))[p.currency] ?? 0;
    if (p.amount > max) throw bad("amount_exceeds_balance", { max: Math.max(0, max) });
    return tx.courierPayout.create({ data: { courierId, currency: p.currency, amount: p.amount, method: p.method, note: p.note, handInId: p.handInId ?? null, paidById: admin.id } });
  }

  /** One money change at a time per courier, so two admins (or an admin and the courier) cannot both use the same balance. */
  private async lock(tx: Prisma.TransactionClient, courierId: string) {
    const locked = await tx.$queryRaw<{ userId: string }[]>`SELECT "userId" FROM "Courier" WHERE "userId" = ${courierId} FOR UPDATE`;
    if (!locked.length) throw notFound("courier_not_found");
  }

  /** The balance less what open payout requests hold (all but `except`): what can still be asked for or paid out. */
  async available(courierId: string, db: Db = this.prisma, except?: string): Promise<Partial<Record<Currency, number>>> {
    const [bal, open] = await Promise.all([
      this.balance(courierId, db),
      db.payoutRequest.groupBy({ by: ["currency"], where: { courierId, status: { in: [...OPEN] }, ...(except ? { id: { not: except } } : {}) }, _sum: { amount: true } }),
    ]);
    for (const r of open) bal[r.currency] = (bal[r.currency] ?? 0) - (r._sum.amount ?? 0);
    return bal;
  }

  // ---------- requests from the courier ----------

  setAccount(courierId: string, account: PayoutAccount) {
    return this.prisma.courier.update({ where: { userId: courierId }, data: { payoutAccount: account }, select: { payoutAccount: true } });
  }

  /** The courier asks for `amount` by transfer to their saved account; one open request per currency. */
  async request(courierId: string, p: { currency: Currency; amount: number }) {
    const r = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, courierId);
      const c = await tx.courier.findUniqueOrThrow({ where: { userId: courierId }, select: { payoutAccount: true } });
      if (!c.payoutAccount) throw bad("payout_account_required");
      if (await tx.payoutRequest.count({ where: { courierId, currency: p.currency, status: { in: [...OPEN] } } })) throw bad("payout_request_open");
      const max = (await this.available(courierId, tx))[p.currency] ?? 0;
      if (p.amount > max) throw bad("amount_exceeds_balance", { max: Math.max(0, max) });
      return tx.payoutRequest.create({ data: { courierId, currency: p.currency, amount: p.amount, account: c.payoutAccount } });
    });
    this.changed(courierId);
    return r;
  }

  /** The courier takes a request back while it still waits (not once it is in a bank file). */
  async cancel(courierId: string, id: string) {
    const n = await this.prisma.payoutRequest.updateMany({ where: { id, courierId, status: "requested" }, data: { status: "cancelled" } });
    if (!n.count) throw bad("payout_request_not_waiting");
    this.changed(courierId);
    return { ok: true };
  }

  /** The courier's latest requests. */
  requests(courierId: string, take = 20) {
    return this.prisma.payoutRequest.findMany({
      where: { courierId },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, currency: true, amount: true, status: true, account: true, failReason: true, createdAt: true, updatedAt: true },
    });
  }

  // ---------- requests, admin side ----------

  /**
   * Put waiting requests (one currency) into a new bank file: they become "sending" and cannot be withdrawn.
   * Returns the file. Requests that are no longer waiting are left out.
   */
  async exportBatch(ids: string[]) {
    const batchId = `${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
    await this.prisma.$transaction(async (tx) => {
      const list = await tx.payoutRequest.findMany({ where: { id: { in: ids }, status: "requested" }, select: { currency: true } });
      if (!list.length) throw bad("payout_requests_none");
      if (new Set(list.map((r) => r.currency)).size > 1) throw bad("payout_currencies_mixed");
      await tx.payoutRequest.updateMany({ where: { id: { in: ids }, status: "requested" }, data: { status: "sending", batchId, sentAt: new Date() } });
    });
    return this.batch(batchId);
  }

  /** A bank file again, from its requests: one row per transfer (amount in major units, 2 decimals). */
  async batch(batchId: string) {
    const list = await this.prisma.payoutRequest.findMany({
      where: { batchId },
      orderBy: { createdAt: "asc" },
      include: { courier: { select: { user: { select: { phone: true } } } } },
    });
    if (!list.length) throw notFound("payout_batch_not_found");
    const head = ["batch", "request", "courier_phone", "holder", "bank", "bank_code", "account", "phone", "currency", "amount", "purpose"];
    const rows = list.map((r) => {
      const a = r.account as PayoutAccount;
      return [
        cell(batchId),
        cell(r.id),
        cell(r.courier.user.phone),
        cell(a.holder, true),
        cell(a.bank, true),
        cell(a.kind === "bank" ? a.bankCode : ""),
        cell(a.kind === "bank" ? a.account : ""),
        cell(a.kind === "phone" ? a.phone : ""),
        cell(r.currency),
        cell((r.amount / 100).toFixed(2)),
        cell(`Shaeen Adolt payout ${r.id}`),
      ].join(",");
    });
    // The byte order mark lets spreadsheet apps read Cyrillic, Persian and Turkish names correctly.
    const csv = "\uFEFF" + [head.join(","), ...rows].join("\r\n") + "\r\n";
    return { batchId, currency: list[0]!.currency, count: list.length, total: list.reduce((a, r) => a + r.amount, 0), csv };
  }

  /** The bank paid it: a transfer payout is recorded and the courier gets a push. Waiting requests can be paid directly too. */
  async markPaid(admin: User, id: string) {
    const r = await this.prisma.$transaction(async (tx) => {
      const req = await tx.payoutRequest.findUnique({ where: { id } });
      if (!req) throw notFound("payout_request_not_found");
      await this.lock(tx, req.courierId);
      // Read again under the lock: another admin may have closed it meanwhile.
      const cur = await tx.payoutRequest.findUniqueOrThrow({ where: { id } });
      if (!OPEN.includes(cur.status as (typeof OPEN)[number])) throw bad("payout_request_closed");
      const payout = await this.record(tx, admin, cur.courierId, {
        currency: cur.currency,
        amount: cur.amount,
        method: "transfer",
        note: cur.batchId ? `Bank file ${cur.batchId}` : "Payout request",
        requestId: cur.id,
      });
      // Only if still open: a request failed or withdrawn meanwhile rolls the payout back.
      const n = await tx.payoutRequest.updateMany({ where: { id, status: { in: [...OPEN] } }, data: { status: "paid", payoutId: payout.id, doneById: admin.id } });
      if (!n.count) throw bad("payout_request_closed");
      return { ...cur, status: "paid" as const, payoutId: payout.id };
    });
    this.after(r.courierId, r.amount, r.currency);
    return r;
  }

  /** Every transfer of a bank file still "sending" is marked paid; those that cannot be are reported. */
  async markBatchPaid(admin: User, batchId: string) {
    const list = await this.prisma.payoutRequest.findMany({ where: { batchId, status: "sending" }, select: { id: true } });
    if (!list.length) throw bad("payout_requests_none");
    let paid = 0;
    const failed: { id: string; code: string }[] = [];
    for (const { id } of list) {
      try {
        await this.markPaid(admin, id);
        paid++;
      } catch (e) {
        failed.push({ id, code: ((e as { getResponse?: () => { code?: string } }).getResponse?.()?.code) ?? "error" });
      }
    }
    return { paid, failed };
  }

  /** The bank returned it, or an admin turns it down: its money can be asked for again; the courier gets a push with the reason. */
  async fail(admin: User, id: string, reason: string) {
    const r = await this.prisma.payoutRequest.findUnique({ where: { id } });
    if (!r) throw notFound("payout_request_not_found");
    const n = await this.prisma.payoutRequest.updateMany({ where: { id, status: { in: [...OPEN] } }, data: { status: "failed", failReason: reason, doneById: admin.id } });
    if (!n.count) throw bad("payout_request_closed");
    this.changed(r.courierId);
    this.push.notify([r.courierId], "courier_payout_failed", { amount: { minor: r.amount, currency: r.currency }, text: reason }, "/courier/earnings");
    return { ...r, status: "failed" as const, failReason: reason };
  }

  /** Requests for the admin queue: waiting, in bank files, or closed (latest 200). */
  queue(view: "requested" | "sending" | "done", currency?: Currency) {
    return this.prisma.payoutRequest.findMany({
      where: { status: view === "done" ? { in: ["paid", "failed", "cancelled"] } : view, ...(currency ? { currency } : {}) },
      orderBy: view === "done" ? { updatedAt: "desc" } : { createdAt: "asc" },
      take: 200,
      include: { courier: { select: { userId: true, user: { select: { name: true, phone: true } }, city: { select: { name: true } } } } },
    });
  }

  private changed(courierId: string) {
    this.live.publish([`courier:${courierId}`, "admin"], { type: "changed", scope: "cash" });
  }

  private after(courierId: string, amount: number, currency: Currency) {
    this.live.publish([`courier:${courierId}`], { type: "changed", scope: "cash" });
    this.push.notify([courierId], "courier_payout", { amount: { minor: amount, currency } }, "/courier/earnings");
  }

  /** The courier's payouts, newest first. */
  list(courierId: string, take = 50) {
    return this.prisma.courierPayout.findMany({ where: { courierId }, orderBy: { createdAt: "desc" }, take, select: { id: true, currency: true, amount: true, method: true, note: true, createdAt: true } });
  }
}
