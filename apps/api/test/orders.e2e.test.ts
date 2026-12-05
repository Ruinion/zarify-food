import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { login, setupApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaClient;
const ADDRESS = { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605, entrance: "2", floor: "4", flat: "17" };

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

async function storeWithItems(slug: string) {
  const s = await prisma.store.findUniqueOrThrow({ where: { slug }, include: { items: true } });
  return s;
}

describe("auth", () => {
  it("rejects a wrong code and limits resends", async () => {
    const http = () => request(app.getHttpServer());
    await http().post("/v1/auth/otp/request").send({ phone: "+998901110000" }).expect(200);
    await http().post("/v1/auth/otp/request").send({ phone: "+998901110000" }).expect(429);
    const bad = await http().post("/v1/auth/otp/verify").send({ phone: "+998901110000", code: "0000" }).expect(400);
    expect(bad.body.code).toBe("otp_invalid");
    await http().post("/v1/auth/otp/request").send({ phone: "12345" }).expect(400);
    await http().get("/v1/me").expect(401);
  });
});

describe("catalog", () => {
  it("lists restaurants and shops with ETA and fee", async () => {
    const r = await request(app.getHttpServer()).get("/v1/stores?type=shop").expect(200);
    expect(r.body.map((s: { slug: string }) => s.slug).sort()).toEqual(["havas", "korzinka", "makro"]);
    expect(r.body[0]).toMatchObject({ currency: "USD", halal: true });
    const plov = await request(app.getHttpServer()).get("/v1/stores?tag=plov&sort=rating").expect(200);
    expect(plov.body.length).toBeGreaterThan(5);
    const page = await request(app.getHttpServer()).get("/v1/stores/platan").expect(200);
    expect(page.body.categories.length).toBeGreaterThan(3);
  });

  it("has demo texts in all four languages and searches in any of them", async () => {
    const page = await request(app.getHttpServer()).get("/v1/stores/platan").expect(200);
    const item = page.body.categories[0].items[0];
    for (const l of ["ru", "en", "uz", "fa"]) {
      expect(item.name[l]).toBeTruthy();
      expect(page.body.address[l]).toBeTruthy();
      expect(page.body.categories[0].name[l]).toBeTruthy();
    }
    const slugs = async (q: string) =>
      (await request(app.getHttpServer()).get(`/v1/stores?q=${encodeURIComponent(q)}`).expect(200)).body.map((s: { slug: string }) => s.slug);
    for (const q of ["lagman", "ЛАГМАН", "lag‘mon", "لغمان"]) expect(await slugs(q)).toContain("kyzyl");
    expect(await slugs("100%_")).toEqual([]);
  });
});

describe("delivery order with a platform courier, cash", () => {
  it("runs placed → cooking → ready → picked_up → delivered and writes the ledger", async () => {
    const customer = await login(app, "+998901234567");
    await customer.patch("/v1/me", { name: "Дилноза" }).expect(200);
    const store = await storeWithItems("platan");
    const plov = store.items.find((i) => i.tag === "plov" && i.price === 650)!;
    const body = { storeId: store.id, items: [{ menuItemId: plov.id, quantity: 2 }], address: ADDRESS, tip: 100, promoCode: "ZARIFY10" };

    const quote = await customer.post("/v1/orders/quote", body).expect(200);
    expect(quote.body).toMatchObject({ subtotal: 1300, serviceFee: 29, discount: 130, tip: 100 });

    const card = await customer.post("/v1/orders", { ...body, payment: "card" }).expect(400);
    expect(card.body.code).toBe("card_payments_not_available");

    const created = await customer.post("/v1/orders", body).expect(201);
    const id = created.body.id;
    expect(created.body.status).toBe("placed");
    expect(created.body.total).toBe(quote.body.total);

    const partner = await login(app, DEMO.partner);
    const courier = await login(app, DEMO.courier);
    await courier.post(`/v1/courier/orders/${id}/accept`).expect(400); // offline
    await courier.post("/v1/courier/online", { online: true }).expect(200);
    expect((await courier.get("/v1/courier/offers").expect(200)).body).toHaveLength(0); // store hasn't accepted

    await partner.post(`/v1/partner/orders/${id}/accept`).expect(200);
    const offers = await courier.get("/v1/courier/offers").expect(200);
    expect(offers.body.map((o: { id: string }) => o.id)).toContain(id);
    await courier.post(`/v1/courier/orders/${id}/accept`).expect(200);
    await courier.post(`/v1/courier/orders/${id}/arrived`).expect(200);
    await courier.post(`/v1/courier/orders/${id}/pickup`).expect(400); // not ready yet
    await partner.post(`/v1/partner/orders/${id}/ready`).expect(200);
    await courier.post(`/v1/courier/orders/${id}/pickup`).expect(200);
    const done = await courier.post(`/v1/courier/orders/${id}/deliver`).expect(200);
    expect(done.body.status).toBe("delivered");
    expect(done.body.events.map((e: { to: string }) => e.to)).toEqual(["placed", "cooking", "ready", "picked_up", "delivered"]);

    const ledger = await prisma.ledgerEntry.findMany({ where: { orderId: id }, orderBy: { reason: "asc" } });
    const cash = created.body.total - 100;
    expect(ledger.map((e) => [e.fromParty, e.toParty, e.amount, e.reason])).toEqual([
      ["courier", "platform", cash, "cash_collected"],
      ["platform", "store", 1300 - 195, "store_payout"],
    ]);

    // Courier hands the cash in at the hub; the admin confirms the exact amount.
    const admin = await login(app, DEMO.admin);
    const me = (await courier.get("/v1/courier/me").expect(200)).body;
    expect(me.cashToHandIn).toBe(cash);
    const wrong = await admin.post(`/v1/admin/couriers/${me.userId}/hand-in`, { amount: cash - 1 }).expect(400);
    expect(wrong.body).toMatchObject({ code: "amount_mismatch", expected: cash });
    await admin.post(`/v1/admin/couriers/${me.userId}/hand-in`, { amount: cash }).expect(201);
    expect((await courier.get("/v1/courier/me").expect(200)).body.cashToHandIn).toBe(0);

    await customer.post(`/v1/orders/${id}/rating`, { food: 5, courier: 5, tags: ["Вкусно"] }).expect(201);
    await customer.post(`/v1/orders/${id}/rating`, { food: 4 }).expect(400);
  });
});

describe("own-courier store, cash", () => {
  it("cash goes to the courier's account, is handed to the store, then store owes platform fees", async () => {
    const customer = await login(app, "+998907654321");
    const store = await storeWithItems(DEMO.ownCourierStore);
    const items = store.items.slice(0, 3).map((i) => ({ menuItemId: i.id, quantity: 2 }));
    const order = (await customer.post("/v1/orders", { storeId: store.id, items, address: ADDRESS }).expect(201)).body;
    expect(order.deliveryMode).toBe("own");

    const partner = await login(app, DEMO.partner);
    const platformCourier = await login(app, DEMO.courier);
    const own = await login(app, DEMO.ownCourier);
    await partner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await platformCourier.post("/v1/courier/online", { online: true }).expect(200);
    expect((await platformCourier.get("/v1/courier/offers")).body.map((o: { id: string }) => o.id)).not.toContain(order.id);
    await platformCourier.post(`/v1/courier/orders/${order.id}/accept`).expect(403);

    await partner.post(`/v1/partner/orders/${order.id}/assign`, { courierId: own.user.id }).expect(200);
    await partner.post(`/v1/partner/orders/${order.id}/ready`).expect(200);
    await own.post(`/v1/courier/orders/${order.id}/pickup`).expect(200);
    await own.post(`/v1/courier/orders/${order.id}/deliver`).expect(200);

    const cash = order.total;
    const summary = (await own.get("/v1/courier/cash").expect(200)).body;
    expect(summary).toMatchObject({ to: "store", storeName: "Kyzyl Chaikhana", currency: "USD", openTotal: cash });
    expect(summary.open[0]).toMatchObject({ amount: cash, orderNumber: order.number });
    const couriers = (await partner.get(`/v1/partner/stores/${store.id}/couriers`).expect(200)).body;
    expect(couriers.find((c: { userId: string }) => c.userId === own.user.id).openCash).toBe(cash);
    await partner.post(`/v1/partner/stores/${store.id}/couriers/${own.user.id}/hand-in`, { amount: cash }).expect(201);
    const after = (await own.get("/v1/courier/cash").expect(200)).body;
    expect(after).toMatchObject({ openTotal: 0, handIns: [{ amount: cash }] });

    const balance = (await partner.get(`/v1/partner/stores/${store.id}/balance`).expect(200)).body;
    const commission = Math.round(order.subtotal * 0.15);
    expect(balance.USD).toBe(-(commission + order.serviceFee));
  });
});

describe("partner section data", () => {
  it("lists stores with type and currency, tab counters, the full menu and the customer on orders", async () => {
    const partner = await login(app, DEMO.partner);
    const stores = (await partner.get("/v1/partner/stores").expect(200)).body;
    expect(stores.map((s: { slug: string }) => s.slug).sort()).toEqual(["kyzyl", "platan"]);
    expect(stores[0]).toMatchObject({ type: "restaurant", currency: "USD" });
    const platan = stores.find((s: { slug: string }) => s.slug === "platan");

    const customer = await login(app, "+998901112233");
    const store = await storeWithItems("platan");
    const before = (await partner.get(`/v1/partner/stores/${platan.id}/summary`).expect(200)).body;
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 2 }], address: ADDRESS }).expect(201)).body;
    const after = (await partner.get(`/v1/partner/stores/${platan.id}/summary`).expect(200)).body;
    expect(after.counts.new).toBe(before.counts.new + 1);
    expect(after).toMatchObject({ isOpen: true, today: expect.any(Object), balance: expect.any(Object) });

    const list = (await partner.get(`/v1/partner/stores/${platan.id}/orders?tab=new`).expect(200)).body;
    expect(list.find((o: { id: string }) => o.id === order.id).customer).toMatchObject({ phone: "+998901112233" });

    const menu = (await partner.get(`/v1/partner/stores/${platan.id}/menu`).expect(200)).body;
    const item = menu[0].items[0];
    await partner.patch(`/v1/partner/stores/${platan.id}/items/${item.id}`, { available: false }).expect(200);
    const again = (await partner.get(`/v1/partner/stores/${platan.id}/menu`).expect(200)).body;
    expect(again[0].items[0]).toMatchObject({ id: item.id, available: false });
    await partner.patch(`/v1/partner/stores/${platan.id}/items/${item.id}`, { available: true }).expect(200);

    // Another venue's staff can't see this store.
    const courier = await login(app, DEMO.courier);
    await courier.get(`/v1/partner/stores/${platan.id}/summary`).expect(403);
  });
});

describe("pickup, cancellation, stop-list, permissions", () => {
  it("pickup is handed over by the store, no courier", async () => {
    const customer = await login(app, "+998909990001");
    const store = await storeWithItems("platan");
    const item = store.items[0]!;
    const o = (await customer.post("/v1/orders", { storeId: store.id, fulfillment: "pickup", items: [{ menuItemId: item.id, quantity: 3 }] }).expect(201)).body;
    expect(o).toMatchObject({ deliveryFee: 0, serviceFee: 0 });
    const partner = await login(app, DEMO.partner);
    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
    await partner.post(`/v1/partner/orders/${o.id}/ready`).expect(200);
    await partner.post(`/v1/partner/orders/${o.id}/handover`).expect(200);
    const fees = await prisma.ledgerEntry.findMany({ where: { orderId: o.id } });
    expect(fees).toHaveLength(1);
    expect(fees[0]).toMatchObject({ fromParty: "store", toParty: "platform", amount: Math.round(o.subtotal * 0.15) });
  });

  it("customer can cancel only before cooking; other users can't see the order", async () => {
    const customer = await login(app, "+998909990002");
    const stranger = await login(app, "+998909990003");
    const store = await storeWithItems("platan");
    const items = [{ menuItemId: store.items[0]!.id, quantity: 3 }];
    const a = (await customer.post("/v1/orders", { storeId: store.id, items, address: ADDRESS }).expect(201)).body;
    await stranger.get(`/v1/orders/${a.id}`).expect(404);
    await stranger.post(`/v1/orders/${a.id}/cancel`).expect(404);
    await customer.post(`/v1/orders/${a.id}/cancel`, { reason: "Передумал" }).expect(200);

    const b = (await customer.post("/v1/orders", { storeId: store.id, items, address: ADDRESS }).expect(201)).body;
    const partner = await login(app, DEMO.partner);
    await partner.post(`/v1/partner/orders/${b.id}/accept`).expect(200);
    const late = await customer.post(`/v1/orders/${b.id}/cancel`).expect(400);
    expect(late.body.code).toBe("invalid_transition");
    await stranger.post(`/v1/partner/orders/${b.id}/accept`).expect(403); // not store staff
  });

  it("stop-listed items can't be ordered; weight items use 0.5 kg steps; minimum order applies", async () => {
    const customer = await login(app, "+998909990004");
    const partner = await login(app, DEMO.partner);
    const platan = await storeWithItems("platan");
    const item = platan.items[0]!;
    await partner.patch(`/v1/partner/stores/${platan.id}/items/${item.id}`, { available: false }).expect(200);
    const r = await customer.post("/v1/orders/quote", { storeId: platan.id, items: [{ menuItemId: item.id, quantity: 1 }], address: ADDRESS }).expect(400);
    expect(r.body.code).toBe("item_unavailable");

    const shop = await storeWithItems("korzinka");
    const bananas = shop.items.find((i) => i.unit === "kg")!;
    await customer.post("/v1/orders/quote", { storeId: shop.id, items: [{ menuItemId: bananas.id, quantity: 0.3 }], address: ADDRESS }).expect(400);
    const ok = await customer.post("/v1/orders/quote", { storeId: shop.id, items: [{ menuItemId: bananas.id, quantity: 1.5 }], address: ADDRESS }).expect(200);
    expect(ok.body.subtotal).toBe(Math.round(bananas.price * 1.5));
    const small = await customer.post("/v1/orders", { storeId: shop.id, items: [{ menuItemId: bananas.id, quantity: 0.5 }], address: ADDRESS }).expect(400);
    expect(small.body.code).toBe("below_minimum_order");
  });

  it("a courier at the cash limit gets no more cash orders", async () => {
    const customer = await login(app, "+998909990005");
    const courier = await login(app, DEMO.courier);
    await prisma.courier.update({ where: { userId: courier.user.id }, data: { cashLimit: 500 } });
    const store = await storeWithItems("platan");
    const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 3 }], address: ADDRESS }).expect(201)).body;
    const partner = await login(app, DEMO.partner);
    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
    await courier.post("/v1/courier/online", { online: true }).expect(200);
    const r = await courier.post(`/v1/courier/orders/${o.id}/accept`).expect(400);
    expect(r.body.code).toBe("courier_cash_limit_reached");
  });
});
