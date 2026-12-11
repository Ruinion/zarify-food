import { Injectable } from "@nestjs/common";
import type { Currency, PayoutMethod, Prisma, User } from "@prisma/client";
import { COURIER_EARNING_REASONS } from "@zarify/shared";
import { bad, notFound } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CashService } from "../orders/cash.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";

type Db = PrismaService | Prisma.TransactionClient;

/**
 * Paying Zarify couriers. The ledger says what Zarify owes a courier: pay for each delivery ("courier_pay"),
 * bonuses ("courier_bonus") and tips paid by card ("tip"; cash tips stay in the courier's pocket). A payout
 * pays some of it: in cash at the hub, by transfer, or kept from the cash the courier hands in.
 * Balance = owed − paid out, per currency.
 */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cash: CashService,
    private readonly live: RealtimeService,
    private readonly push: PushService,
  ) {}

  /** What Zarify owes the courier now, by currency (only currencies with something owed or paid). */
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

  /** Record a payout; it may not be more than Zarify owes in that currency. */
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

  private async record(tx: Prisma.TransactionClient, admin: User, courierId: string, p: { currency: Currency; amount: number; method: PayoutMethod; note: string; handInId?: string }) {
    // One payout at a time per courier, so two admins cannot both pay out the same balance.
    const locked = await tx.$queryRaw<{ userId: string }[]>`SELECT "userId" FROM "Courier" WHERE "userId" = ${courierId} FOR UPDATE`;
    if (!locked.length) throw notFound("courier_not_found");
    const owed = (await this.balance(courierId, tx))[p.currency] ?? 0;
    if (p.amount > owed) throw bad("amount_exceeds_balance", { max: Math.max(0, owed) });
    return tx.courierPayout.create({ data: { courierId, currency: p.currency, amount: p.amount, method: p.method, note: p.note, handInId: p.handInId ?? null, paidById: admin.id } });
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
