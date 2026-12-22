import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { ORDER_STATUSES, type OrderStatus, TERMINAL_STATUSES } from "@zarify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { DispatchService } from "../src/orders/dispatch.service";
import { login, setupApp } from "./helpers";

/** An order's whole life: every move from every state, every way it can end, its money, and people acting at the same moment. */

let app: INestApplication;
let prisma: PrismaClient;
type Session = Awaited<ReturnType<typeof login>>;
let admin: Session, venue: Session, rider: Session, ownRider: Session;
const ADDRESS = { street: "Registan 1", lat: 39.6522, lng: 66.9605 };
let n = 1000;
const customer = () => login(app, `+99890779${n++}`);

async function place(slug: "platan" | "kyzyl", extra: object = {}) {
  const me = await customer();
  const s = await prisma.store.findUniqueOrThrow({ where: { slug }, include: { items: { where: { unit: "pcs", available: true }, orderBy: { price: "asc" } } } });
  const item = s.items.find((i) => i.price >= 300)!;
  const res = await me.post("/v1/orders", { storeId: s.id, items: [{ menuItemId: item.id, quantity: Math.ceil(Math.max(s.minOrder, 500) / item.price) }], address: ADDRESS, ...extra });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { me, id: res.body.id as string };
}
const get = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { events: true, ledger: true } });
const at = (id: string, action: string, body: object = {}) => venue.post(`/v1/partner/orders/${id}/${action}`, body);

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
  [admin, venue, rider, ownRider] = await Promise.all([login(app, DEMO.admin), login(app, DEMO.partner), login(app, DEMO.courier), login(app, DEMO.ownCourier)]);
  await prisma.courier.updateMany({ data: { cashLimit: 10_000_000 } });
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

describe("moves from every state", () => {
  /** What each person can press, and the states it is allowed from (delivery by a Shaeen Adolt courier). */
  const ACTIONS: { name: string; from: OrderStatus[]; to: OrderStatus; run: (id: string, me: Session) => PromiseLike<{ status: number }> }[] = [
    { name: "venue accepts", from: ["placed"], to: "cooking", run: (id) => at(id, "accept") },
    { name: "venue rejects", from: ["placed"], to: "rejected", run: (id) => at(id, "reject", { reason: "x" }) },
    { name: "venue marks ready", from: ["cooking"], to: "ready", run: (id) => at(id, "ready") },
    { name: "customer cancels", from: ["awaiting_payment", "placed"], to: "cancelled", run: (id, me) => me.post(`/v1/orders/${id}/cancel`) },
    { name: "courier picks up", from: ["ready"], to: "picked_up", run: (id) => rider.post(`/v1/courier/orders/${id}/pickup`) },
    { name: "courier delivers", from: ["picked_up"], to: "delivered", run: (id) => rider.post(`/v1/courier/orders/${id}/deliver`) },
    { name: "courier cannot deliver", from: ["picked_up"], to: "failed_delivery", run: (id) => rider.post(`/v1/courier/orders/${id}/fail`, { reason: "No answer", code: "noAnswer" }) },
    { name: "venue hands over a delivery order", from: [], to: "delivered", run: (id) => at(id, "handover") },
    { name: "customer rates", from: ["delivered"], to: "delivered", run: (id, me) => me.post(`/v1/orders/${id}/rating`, { food: 5, courier: 5 }) },
  ];

  it("are refused when they skip a step or come too late, and leave the order alone", async () => {
    const { me, id } = await place("platan");
    const problems: string[] = [];
    for (const status of ORDER_STATUSES)
      for (const a of ACTIONS) {
        await prisma.rating.deleteMany({ where: { orderId: id } });
        await prisma.ledgerEntry.deleteMany({ where: { orderId: id } });
        await prisma.order.update({ where: { id }, data: { status, courierId: ["placed", "awaiting_payment"].includes(status) ? null : rider.user.id } });
        const res = await a.run(id, me);
        const after = (await get(id)).status;
        const allowed = a.from.includes(status);
        const ok = allowed ? res.status < 300 && after === a.to : res.status >= 400 && res.status < 500 && after === status;
        if (!ok) problems.push(`${a.name} from ${status}: ${res.status}, now ${after}`);
      }
    await prisma.order.update({ where: { id }, data: { status: "cancelled" } });
    expect(problems).toEqual([]);
  });
});

describe("every way an order can end", () => {
  /** Money at the end: cash the customer paid is split among the parties to the last cent. */
  async function checkMoney(id: string) {
    const o = await get(id);
    const net = { courier: 0, store: 0, platform: 0 };
    for (const e of o.ledger) {
      net[e.fromParty] -= e.amount;
      net[e.toParty] += e.amount;
    }
    expect(net.courier + net.store + net.platform).toBe(0);
    const { partner } = await prisma.store.findUniqueOrThrow({ where: { id: o.storeId }, include: { partner: true } });
    expect(o.total).toBe(o.subtotal + o.deliveryFee + o.serviceFee + o.tip - o.discount);
    const commission = Math.round((o.subtotal * partner.commissionPercent) / 100);
    const venueShare = o.subtotal - commission + (o.fulfillment === "delivery" && o.deliveryMode === "own" ? o.deliveryFee : 0);
    // Whoever took the cash holds the order's total (less the tip, the courier's own), and owes the rest their share.
    const holder = o.fulfillment === "pickup" ? "store" : "courier";
    const held = o.total - o.tip;
    expect(net.store + (holder === "store" ? held : 0)).toBe(venueShare);
    // Shaeen Adolt pays its own couriers per delivery (and nothing for the others).
    const pay = o.deliveryMode === "platform" && holder === "courier" ? o.courierPay + o.courierBonus : 0;
    if (o.deliveryMode === "platform" && holder === "courier") expect(o.courierPay).toBeGreaterThan(0);
    expect(net.platform).toBe(held - venueShare - pay);
    if (holder === "courier") expect(-net.courier).toBe(held - pay);
  }

  for (const [title, promo, tip] of [["", undefined, 0], [" with a tip", undefined, 150], [" with a percent code and a tip", "SHAEEN10", 70]] as const) {
    it(`delivered by a Shaeen Adolt courier${title}`, async () => {
      const { me, id } = await place("platan", { promoCode: promo, tip });
      await at(id, "accept").expect(200);
      await admin.post(`/v1/admin/orders/${id}/assign`, { courierId: rider.user.id }).expect(200);
      await rider.post(`/v1/courier/orders/${id}/arrived`).expect(200);
      await at(id, "ready").expect(200);
      await rider.post(`/v1/courier/orders/${id}/pickup`).expect(200);
      await rider.post(`/v1/courier/orders/${id}/deliver`).expect(200);
      await checkMoney(id);
      await me.post(`/v1/orders/${id}/rating`, { food: 5, courier: 4, tags: ["fast"], comment: "ok" }).expect(201);
      expect((await me.post(`/v1/orders/${id}/rating`, { food: 1 })).body.code).toBe("already_rated");
    });
    it(`delivered by the venue's courier${title}`, async () => {
      const { id } = await place("kyzyl", { promoCode: promo, tip });
      await at(id, "accept").expect(200);
      await at(id, "assign", { courierId: ownRider.user.id }).expect(200);
      await at(id, "ready").expect(200);
      await ownRider.post(`/v1/courier/orders/${id}/pickup`).expect(200);
      await ownRider.post(`/v1/courier/orders/${id}/deliver`).expect(200);
      await checkMoney(id);
    });
  }

  it("collected at the venue", async () => {
    const { id } = await place("platan", { fulfillment: "pickup", address: undefined, promoCode: "SHAEEN10" });
    await at(id, "accept").expect(200);
    await at(id, "ready").expect(200);
    await at(id, "handover").expect(200);
    await checkMoney(id);
  });

  it("not delivered: the courier is free for the next order, and no cash is counted on them", async () => {
    const before = (await rider.get("/v1/courier/me").expect(200)).body.cashOnHand;
    const { id } = await place("platan");
    await at(id, "accept").expect(200);
    await admin.post(`/v1/admin/orders/${id}/assign`, { courierId: rider.user.id }).expect(200);
    await at(id, "ready").expect(200);
    await rider.post(`/v1/courier/orders/${id}/pickup`).expect(200);
    await rider.post(`/v1/courier/orders/${id}/fail`, { reason: "No answer", code: "noAnswer" }).expect(200);
    const o = await get(id);
    expect([o.status, o.ledger.length, !!o.noShowAt]).toEqual(["failed_delivery", 0, true]);
    const me = (await rider.get("/v1/courier/me").expect(200)).body;
    expect([me.activeOrder, me.cashOnHand]).toEqual([null, before]);
  });

  it("rejected, or cancelled by the customer, the venue or an admin: nothing is owed and it cannot come back", async () => {
    const ends: [string, (id: string, me: Session) => PromiseLike<unknown>][] = [
      ["rejected", (id) => at(id, "reject", { reason: "Busy" }).expect(200)],
      ["cancelled", (id, me) => me.post(`/v1/orders/${id}/cancel`, { reason: "Changed my mind" }).expect(200)],
      ["cancelled", async (id) => (await at(id, "accept").expect(200), at(id, "cancel", { reason: "No rice" }).expect(200))],
      ["cancelled", (id) => admin.post(`/v1/admin/orders/${id}/cancel`, { reason: "Fraud" }).expect(200)],
    ];
    for (const [status, end] of ends) {
      const { id, me } = await place("platan");
      await end(id, me);
      const o = await get(id);
      expect([o.status, o.ledger.length]).toEqual([status, 0]);
      expect(TERMINAL_STATUSES).toContain(o.status);
      expect((await at(id, "accept")).status).toBe(400);
    }
  });
});

describe("at the same moment", () => {
  it("the customer cancels while the venue accepts: one of them wins", async () => {
    for (let i = 0; i < 5; i++) {
      const { id, me } = await place("platan");
      const [a, c] = await Promise.all([at(id, "accept"), me.post(`/v1/orders/${id}/cancel`)]);
      const o = await get(id);
      expect([a.status, c.status].sort()).toEqual([200, 400]);
      expect(o.status).toBe(a.status === 200 ? "cooking" : "cancelled");
      expect(o.events.filter((e) => e.to === "cooking" || e.to === "cancelled")).toHaveLength(1);
      if (o.status === "cooking") await admin.post(`/v1/admin/orders/${id}/cancel`, { reason: "test" }).expect(200);
    }
  });

  it("a courier taps “Delivered” several times: the money is written once", async () => {
    const { id } = await place("platan");
    await at(id, "accept").expect(200);
    await admin.post(`/v1/admin/orders/${id}/assign`, { courierId: rider.user.id }).expect(200);
    await at(id, "ready").expect(200);
    await rider.post(`/v1/courier/orders/${id}/pickup`).expect(200);
    await Promise.all(Array.from({ length: 5 }, () => rider.post(`/v1/courier/orders/${id}/deliver`)));
    const o = await get(id);
    expect(o.status).toBe("delivered");
    expect(o.ledger.filter((e) => e.reason === "cash_collected")).toHaveLength(1);
  });

  it("cash is handed in twice at once: it is counted once", async () => {
    const { amount } = (await admin.get(`/v1/admin/couriers/${rider.user.id}/cash`).expect(200)).body;
    expect(amount).toBeGreaterThan(0);
    const before = await prisma.cashHandIn.count({ where: { courierId: rider.user.id } });
    await Promise.all(Array.from({ length: 4 }, () => admin.post(`/v1/admin/couriers/${rider.user.id}/hand-in`, { amount })));
    expect(await prisma.cashHandIn.count({ where: { courierId: rider.user.id } })).toBe(before + 1);
    expect((await rider.get("/v1/courier/me").expect(200)).body.cashOnHand).toBe(0);
  });

  it("an offer is accepted just as its order is cancelled: no courier is left with a dead order", async () => {
    await rider.post("/v1/courier/online", { online: true }).expect(200);
    const { id } = await place("platan");
    await at(id, "accept").expect(200);
    await app.get(DispatchService).tick();
    expect((await rider.get("/v1/courier/offers").expect(200)).body.map((o: { id: string }) => o.id)).toContain(id);
    await Promise.all([rider.post(`/v1/courier/orders/${id}/accept`), admin.post(`/v1/admin/orders/${id}/cancel`, { reason: "test" })]);
    expect((await get(id)).status).toBe("cancelled");
    expect((await rider.get("/v1/courier/me").expect(200)).body.activeOrder).toBeNull();
    expect((await rider.get("/v1/courier/offers").expect(200)).body).toEqual([]);
    await rider.post("/v1/courier/online", { online: false }).expect(200);
  });
});
