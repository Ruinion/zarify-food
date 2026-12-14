import { Injectable } from "@nestjs/common";
import type { CashHandIn, Order, Party, Prisma, User } from "@prisma/client";
import { courierCanTakeCashOrder } from "@zarify/shared";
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

  /** Cash a courier holds now: collected and not handed in, plus cash orders they are carrying. */
  async cashOnHand(courierId: string): Promise<number> {
    const [ledger, active] = await Promise.all([
      this.prisma.ledgerEntry.aggregate({
        where: { fromParty: "courier", fromId: courierId, reason: "cash_collected", handInId: null },
        _sum: { amount: true },
      }),
      this.prisma.order.findMany({
        where: { courierId, payment: "cash", status: { in: ["placed", "cooking", "ready", "picked_up"] } },
        select: { total: true, tip: true },
      }),
    ]);
    return (ledger._sum.amount ?? 0) + active.reduce((a, o) => a + o.total - o.tip, 0);
  }

  /** Can this courier take this order without going over their cash limit? */
  async canCarry(courier: { userId: string; cashLimit: number }, o: Pick<Order, "payment" | "currency" | "total" | "tip">) {
    if (o.payment !== "cash") return { ok: true, onHand: 0 };
    const onHand = await this.cashOnHand(courier.userId);
    const cur = o.currency;
    const ok = courierCanTakeCashOrder({ amount: onHand, currency: cur }, { amount: o.total - o.tip, currency: cur }, { amount: courier.cashLimit, currency: cur });
    return { ok, onHand };
  }

  async openCash(courierId: string, toParty: Party, toId: string | null) {
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { fromParty: "courier", fromId: courierId, reason: "cash_collected", handInId: null, toParty, toId },
    });
    return { entries, amount: entries.reduce((a, e) => a + e.amount, 0) };
  }

  /**
   * Record that the receiving side got `expectedAmount` in cash; it must match the open balance.
   * `also` runs in the same transaction (e.g. a payout kept from this cash).
   */
  async handIn(confirmedBy: User, courierId: string, toParty: Party, toId: string | null, expectedAmount: number, also?: (tx: Prisma.TransactionClient, handIn: CashHandIn) => Promise<void>) {
    const handIn = await this.prisma.$transaction(async (tx) => {
      const entries = await tx.ledgerEntry.findMany({
        where: { fromParty: "courier", fromId: courierId, reason: "cash_collected", handInId: null, toParty, toId },
      });
      const amount = entries.reduce((a, e) => a + e.amount, 0);
      if (!entries.length) throw bad("no_open_cash");
      if (amount !== expectedAmount) throw bad("amount_mismatch", { expected: amount });
      const currencies = new Set(entries.map((e) => e.currency));
      if (currencies.size !== 1) throw bad("mixed_currencies");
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
  async storeBalance(storeId: string) {
    const [owedToStore, owedByStore] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({ by: ["currency"], where: { toParty: "store", toId: storeId, fromParty: "platform" }, _sum: { amount: true } }),
      this.prisma.ledgerEntry.groupBy({ by: ["currency"], where: { fromParty: "store", fromId: storeId, toParty: "platform" }, _sum: { amount: true } }),
    ]);
    const out: Record<string, number> = {};
    for (const r of owedToStore) out[r.currency] = (out[r.currency] ?? 0) + (r._sum.amount ?? 0);
    for (const r of owedByStore) out[r.currency] = (out[r.currency] ?? 0) - (r._sum.amount ?? 0);
    return out;
  }
}
