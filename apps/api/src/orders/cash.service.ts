import { Injectable } from "@nestjs/common";
import type { CashHandIn, Currency, Order, Party, Prisma, User } from "@prisma/client";
import { courierCanTakeCashOrder, courierCashLimit } from "@zarify/shared";
import { bad } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";

/**
 * Cash hand-ins. A courier's open cash is the sum of their `cash_collected` ledger entries not yet
 * covered by a hand-in. Platform couriers hand in to the platform (confirmed by an admin); store
 * couriers hand in to their store (confirmed by store staff). Store ↔ platform settlement then runs
 * on the store's `platform_fees` / `store_payout` entries.
 */
@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly live: RealtimeService,
  ) {}

  /** Cash of one currency a courier holds now: collected and not handed in, plus cash orders they are carrying. */
  async cashOnHand(courierId: string, currency: Currency): Promise<number> {
    const [ledger, active] = await Promise.all([
      this.prisma.ledgerEntry.aggregate({
        where: { fromParty: "courier", fromId: courierId, reason: "cash_collected", handInId: null, currency },
        _sum: { amount: true },
      }),
      this.prisma.order.findMany({
        where: { courierId, currency, payment: "cash", status: { in: ["placed", "cooking", "ready", "picked_up"] } },
        select: { total: true, tip: true },
      }),
    ]);
    return (ledger._sum.amount ?? 0) + active.reduce((a, o) => a + o.total - o.tip, 0);
  }

  /** Can this courier take this order without going over their cash limit (their own, else the order's city's)? */
  async canCarry(courier: { userId: string; cashLimit: number | null }, o: Pick<Order, "payment" | "currency" | "total" | "tip" | "cityId">) {
    if (o.payment !== "cash") return { ok: true, onHand: 0, limit: 0 };
    const [onHand, city] = await Promise.all([
      this.cashOnHand(courier.userId, o.currency),
      this.prisma.city.findUniqueOrThrow({ where: { id: o.cityId }, select: { courierCashLimit: true } }),
    ]);
    const limit = courierCashLimit(courier.cashLimit, city.courierCashLimit, o.currency);
    const cur = o.currency;
    const ok = courierCanTakeCashOrder({ amount: onHand, currency: cur }, { amount: o.total - o.tip, currency: cur }, { amount: limit, currency: cur });
    return { ok, onHand, limit };
  }

  /**
   * Cash waiting to be handed in, in one currency: the given one, else that of the oldest entry. Someone who has
   * collected cash in two currencies (moved to another city) hands them in one after the other.
   */
  async openCash(courierId: string, toParty: Party, toId: string | null, currency?: Currency, db: Prisma.TransactionClient = this.prisma) {
    const all = await db.ledgerEntry.findMany({
      where: { fromParty: "courier", fromId: courierId, reason: "cash_collected", handInId: null, toParty, toId, currency },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const entries = all.filter((e) => e.currency === all[0]!.currency);
    return { entries, currency: entries[0]?.currency ?? null, amount: entries.reduce((a, e) => a + e.amount, 0) };
  }

  /**
   * Record that the receiving side got `expectedAmount` in cash; it must match the open balance.
   * `also` runs in the same transaction (e.g. a payout kept from this cash).
   */
  async handIn(confirmedBy: User, courierId: string, toParty: Party, toId: string | null, expectedAmount: number, also?: (tx: Prisma.TransactionClient, handIn: CashHandIn) => Promise<void>) {
    const handIn = await this.prisma.$transaction(async (tx) => {
      const { entries, amount } = await this.openCash(courierId, toParty, toId, undefined, tx);
      if (!entries.length) throw bad("no_open_cash");
      if (amount !== expectedAmount) throw bad("amount_mismatch", { expected: amount });
      const handIn = await tx.cashHandIn.create({
        data: { courierId, toParty, toId, currency: entries[0]!.currency, amount, confirmedById: confirmedBy.id },
      });
      const { count } = await tx.ledgerEntry.updateMany({
        where: { id: { in: entries.map((e) => e.id) }, handInId: null },
        data: { handInId: handIn.id },
      });
      if (count !== entries.length) throw bad("cash_changed_concurrently");
      await also?.(tx, handIn);
      return handIn;
    });
    this.live.publish([`courier:${courierId}`, toId && `store:${toId}`], { type: "changed", scope: "cash" });
    return handIn;
  }

  /** Net balance of a store against the platform (positive = platform owes the store). */
  async storeBalance(storeId: string, db: PrismaService | Prisma.TransactionClient = this.prisma) {
    const [owedToStore, owedByStore] = await Promise.all([
      db.ledgerEntry.groupBy({ by: ["currency"], where: { toParty: "store", toId: storeId, fromParty: "platform" }, _sum: { amount: true } }),
      db.ledgerEntry.groupBy({ by: ["currency"], where: { fromParty: "store", fromId: storeId, toParty: "platform" }, _sum: { amount: true } }),
    ]);
    const out: Record<string, number> = {};
    for (const r of owedToStore) out[r.currency] = (out[r.currency] ?? 0) + (r._sum.amount ?? 0);
    for (const r of owedByStore) out[r.currency] = (out[r.currency] ?? 0) - (r._sum.amount ?? 0);
    return out;
  }
}
