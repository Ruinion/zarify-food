import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LOCALES } from "@zarify/shared";
import { DEMO } from "../prisma/seed";
import { DispatchService } from "../src/orders/dispatch.service";
import { PushService } from "../src/push/push.service";
import { OrdersService } from "../src/orders/orders.service";
import { login, setupApp, zarifyCourier } from "./helpers";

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

  it("has demo texts in every language and searches in any of them", async () => {
    const page = await request(app.getHttpServer()).get("/v1/stores/platan").expect(200);
    const item = page.body.categories[0].items[0];
    for (const l of LOCALES) {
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
    const body = { storeId: store.id, items: [{ menuItemId: plov.id, quantity: 2 }], address: ADDRESS, tip: 100, promoCode: "SHAEEN10" };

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
    // Pay is fixed at delivery from the city's tariff (seed: 150 per delivery); the tip is the courier's.
    expect(done.body.courierPay).toBe(150);
    const earning = ((await courier.get("/v1/courier/earnings").expect(200)).body as { id: string; pay: number; total: number }[]).find((e) => e.id === id);
    expect(earning).toMatchObject({ pay: 150, total: 250 });

    const ledger = await prisma.ledgerEntry.findMany({ where: { orderId: id }, orderBy: { reason: "asc" } });
    const cash = created.body.total - 100;
    expect(ledger.map((e) => [e.fromParty, e.toParty, e.amount, e.reason])).toEqual([
      ["courier", "platform", cash, "cash_collected"],
      // What Shaeen Adolt owes its courier for the delivery.
      ["platform", "courier", 150, "courier_pay"],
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

    const before = await prisma.courier.findUniqueOrThrow({ where: { userId: me.userId } });
    await customer.post(`/v1/orders/${id}/rating`, { food: 5, courier: 5, tags: ["Вкусно"] }).expect(201);
    await customer.post(`/v1/orders/${id}/rating`, { food: 4 }).expect(400);
    // The courier's own rating, which dispatch weighs.
    const after = await prisma.courier.findUniqueOrThrow({ where: { userId: me.userId } });
    expect(after.ratingCount).toBe(before.ratingCount + 1);
    expect(after.rating).toBe(Math.round(((before.rating * before.ratingCount + 5) / after.ratingCount) * 10) / 10);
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
    // Calls go through Shaeen Adolt here (CALLS=log): the venue gets the customer's name, not their number, and a way to call.
    const row = list.find((o: { id: string }) => o.id === order.id);
    expect(row).toMatchObject({ canCall: true, customer: { name: expect.any(String) } });
    expect(row.customer.phone).toBeUndefined();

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

describe("admin", () => {
  it("sees the summary, finds, reassigns and cancels orders, manages couriers, venues, payments and promos", async () => {
    const admin = await login(app, DEMO.admin);
    const customer = await login(app, "+998905550001");
    const store = await storeWithItems("platan");
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;

    const summary = (await admin.get("/v1/admin/summary").expect(200)).body;
    expect(summary.active.placed).toBeGreaterThan(0);
    expect(summary.stores.total).toBe(18);
    const found = (await admin.get(`/v1/admin/orders?q=${order.number}`).expect(200)).body;
    expect(found.rows.map((o: { id: string }) => o.id)).toContain(order.id);
    expect((await admin.get("/v1/admin/orders?q=905550001").expect(200)).body.total).toBeGreaterThan(0);

    // Assign the platform courier, take it off again, then cancel.
    const courier = await login(app, DEMO.courier);
    await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: courier.user.id }).expect(200);
    expect((await admin.get(`/v1/admin/orders/${order.id}`).expect(200)).body.courier.user.phone).toBe(DEMO.courier);
    const own = await login(app, DEMO.ownCourier);
    expect((await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: own.user.id }).expect(400)).body.code).toBe("courier_not_eligible");
    await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: null }).expect(200);
    await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "Тест" }).expect(200);
    const detail = (await admin.get(`/v1/admin/orders/${order.id}`).expect(200)).body;
    expect(detail).toMatchObject({ status: "cancelled", cancelReason: "Тест", courierId: null });
    expect(detail.events.at(-1)).toMatchObject({ to: "cancelled", actor: "admin" });

    // Couriers: list, then a new pending courier gets approved.
    const couriers = (await admin.get("/v1/admin/couriers").expect(200)).body;
    expect(couriers.find((c: { userId: string }) => c.userId === courier.user.id)).toMatchObject({ kind: "platform", activeOrders: 0 });
    const created = (await admin.post("/v1/admin/couriers", { phone: "+998907770001", name: "New", status: "pending" }).expect(201)).body;
    // Not before an admin has checked their documents (here uploaded by the admin, as at the hub).
    expect((await admin.patch(`/v1/admin/couriers/${created.userId}`, { status: "active" }).expect(400)).body).toMatchObject({ code: "courier_documents_missing", missing: ["id_card", "selfie"] });
    const scan = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#888" } }).jpeg().toBuffer();
    for (const kind of ["id_card", "selfie"]) {
      await request(app.getHttpServer()).post(`/v1/admin/couriers/${created.userId}/documents/${kind}`).set("Authorization", `Bearer ${admin.token}`).attach("file", scan, "scan.jpg").expect(200);
      await admin.post(`/v1/admin/couriers/${created.userId}/documents/${kind}/review`, { status: "approved" }).expect(200);
    }
    await admin.patch(`/v1/admin/couriers/${created.userId}`, { status: "active", cashLimit: 20000 }).expect(200);
    expect((await admin.post("/v1/admin/couriers", { phone: "123", name: "x" }).expect(400)).body.code).toBeTruthy();
    await admin.patch("/v1/admin/couriers/nobody", { status: "active" }).expect(404);

    // Venues: commission, staff, and a payment that settles the balance.
    const stores = (await admin.get("/v1/admin/stores").expect(200)).body;
    const kyzyl = stores.find((s: { slug: string }) => s.slug === "kyzyl");
    expect(kyzyl).toMatchObject({ deliveryMode: "own", partner: { commissionPercent: 15 }, city: { currency: "USD" } });
    await admin.patch(`/v1/admin/stores/${kyzyl.id}`, { commissionPercent: 12, minOrder: 500 }).expect(200);
    await admin.post(`/v1/admin/stores/${kyzyl.id}/staff`, { phone: "+998907770002", name: "Cashier", role: "cashier" }).expect(201);
    const staff = (await admin.get(`/v1/admin/stores/${kyzyl.id}/staff`).expect(200)).body;
    const cashier = staff.find((x: { user: { phone: string } }) => x.user.phone === "+998907770002");
    expect(cashier.role).toBe("cashier");
    await admin.delete(`/v1/admin/stores/${kyzyl.id}/staff/${cashier.userId}`).expect(200);
    expect((await admin.post(`/v1/admin/stores/${kyzyl.id}/staff`, { phone: DEMO.courier }).expect(400)).body.code).toBe("user_has_other_role");

    const owed = -(kyzyl.balance.USD ?? 0); // the own-courier test left the venue owing Shaeen Adolt
    expect(owed).toBeGreaterThan(0);
    expect((await admin.post(`/v1/admin/stores/${kyzyl.id}/settlements`, { direction: "from_store", amount: owed + 1, currency: "USD" }).expect(400)).body.code).toBe("amount_exceeds_balance");
    const after = (await admin.post(`/v1/admin/stores/${kyzyl.id}/settlements`, { direction: "from_store", amount: owed, currency: "USD" }).expect(201)).body;
    expect(after.USD).toBe(0);

    // Promo codes.
    await admin.post("/v1/admin/promos", { code: "navruz20", title: { ru: "−20% на Навруз" }, kind: "percent", percent: 20, maxDiscount: 800 }).expect(201);
    expect((await admin.post("/v1/admin/promos", { code: "NAVRUZ20", title: { ru: "x" }, kind: "percent", percent: 5 }).expect(409)).body.code).toBe("already_exists");
    await admin.patch("/v1/admin/promos/NAVRUZ20", { active: false }).expect(200);
    expect((await admin.get("/v1/admin/promos").expect(200)).body.find((p: { code: string }) => p.code === "NAVRUZ20").active).toBe(false);

    // Non-admins are refused.
    await customer.get("/v1/admin/summary").expect(403);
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

describe("partner web", () => {
  it("edits the menu, hours and staff, enforces hours at checkout, and reports sales", async () => {
    const owner = await login(app, DEMO.partner);
    const customer = await login(app, "+998905550077");
    const store = await storeWithItems("platan");
    const base = `/v1/partner/stores/${store.id}`;

    const profile = (await owner.get(`${base}/profile`).expect(200)).body;
    expect(profile).toMatchObject({ role: "owner", currency: expect.any(String), hours: null });

    // menu: category, item, edit, delete; non-empty category can't be deleted
    const cat = (await owner.post(`${base}/categories`, { name: { ru: "Супы", en: "Soups" } }).expect(201)).body;
    const item = (await owner.post(`${base}/items`, { categoryId: cat.id, name: { ru: "Шурпа", en: "" }, price: 900, weightLabel: { ru: "400 г" } }).expect(201)).body;
    expect(item.name).toEqual({ ru: "Шурпа" });
    expect((await owner.delete(`${base}/categories/${cat.id}`).expect(400)).body.code).toBe("category_not_empty");
    await owner.put(`${base}/items/${item.id}`, { price: 950, description: { ru: "Суп из баранины" }, available: false }).expect(200);
    const menu = (await owner.get(`${base}/menu`).expect(200)).body;
    expect(menu.find((c: { id: string }) => c.id === cat.id).items[0]).toMatchObject({ price: 950, available: false, description: { ru: "Суп из баранины" } });
    const other = await storeWithItems("kyzyl");
    expect((await owner.post(`${base}/items`, { categoryId: (await prisma.menuCategory.findFirstOrThrow({ where: { storeId: other.id } })).id, name: { ru: "X" }, price: 1 }).expect(400)).body.code).toBe("category_not_found");
    await owner.delete(`${base}/items/${item.id}`).expect(200);
    await owner.delete(`${base}/categories/${cat.id}`).expect(200);

    // hours: closed all week → checkout refused; then back to always open
    const closed = { sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [] };
    expect((await owner.put(`${base}/hours`, { hours: { ...closed, mon: [["09:00", "13:00"], ["12:00", "18:00"]] } }).expect(400)).body.code).toBe("hours_overlap");
    await owner.put(`${base}/hours`, { hours: closed }).expect(200);
    const body = { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS };
    expect((await customer.post("/v1/orders/quote", body).expect(400)).body.code).toBe("store_closed");
    const listed = (await customer.get(`/v1/stores/${store.slug}`).expect(200)).body;
    expect(listed.isOpen).toBe(false);
    await owner.put(`${base}/hours`, { hours: null }).expect(200);
    const order = (await customer.post("/v1/orders", body).expect(201)).body;

    // staff: cashier can't manage; the last owner can't leave
    const cashier = (await owner.post(`${base}/staff`, { phone: "+998905550078", name: "Dilnoza", role: "cashier" }).expect(201)).body;
    const asCashier = await login(app, "+998905550078");
    await asCashier.post(`${base}/categories`, { name: { ru: "X" } }).expect(403);
    await asCashier.get(`${base}/staff`).expect(200);
    const me = (await owner.get("/v1/me")).body;
    expect((await owner.delete(`${base}/staff/${me.id}`).expect(400)).body.code).toBe("last_owner");
    await owner.patch(`${base}/staff/${cashier.userId}`, { role: "manager" }).expect(200);
    await owner.delete(`${base}/staff/${cashier.userId}`).expect(200);
    await asCashier.get(`${base}/profile`).expect(403);

    // report counts today's delivered order
    await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await prisma.order.update({ where: { id: order.id }, data: { status: "delivered" } });
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Samarkand" }).format(new Date());
    const report = (await owner.get(`${base}/report?from=${today}&to=${today}`).expect(200)).body;
    expect(report.totals.delivered).toBeGreaterThanOrEqual(1);
    expect(report.totals.payout + report.totals.commission).toBe(report.totals.revenue);
    expect(report.topItems.length).toBeGreaterThan(0);
    expect((await owner.get(`${base}/report?from=2026-01-01&to=2026-12-31`).expect(400)).body.code).toBe("range_invalid");
    await owner.get(`${base}/ledger`).expect(200);
  });
});

describe("live updates", () => {
  it("tells the venue, the customer and admins when an order changes; rejects bad tokens", async () => {
    const { WebSocket } = await import("ws");
    await app.listen(0);
    const port = (app.getHttpServer().address() as { port: number }).port;
    const url = `ws://127.0.0.1:${port}/v1/live`;
    const connect = (token: string) =>
      new Promise<{ ws: InstanceType<typeof WebSocket>; events: unknown[] }>((resolve, reject) => {
        const ws = new WebSocket(url);
        const events: unknown[] = [];
        ws.on("open", () => ws.send(JSON.stringify({ type: "auth", token })));
        ws.on("message", (m) => {
          const e = JSON.parse(String(m));
          if (e.type === "ready") resolve({ ws, events });
          else events.push(e);
        });
        ws.on("close", (code) => reject(new Error(`closed ${code}`)));
      });
    const until = async (f: () => boolean) => {
      for (let i = 0; i < 50 && !f(); i++) await new Promise((r) => setTimeout(r, 40));
      return f();
    };

    await expect(connect("nope")).rejects.toThrow("closed 4003");
    const partner = await login(app, DEMO.partner);
    const customer = await login(app, "+998905550099");
    const stranger = await login(app, "+998905550098");
    const [venue, mine, other] = await Promise.all([connect(partner.token), connect(customer.token), connect(stranger.token)]);

    const store = await storeWithItems("platan");
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
    expect(await until(() => venue.events.length > 0 && mine.events.length > 0)).toBe(true);
    expect(venue.events[0]).toEqual({ type: "changed", scope: "order", id: order.id });
    await partner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    expect(await until(() => mine.events.length > 1)).toBe(true);
    expect(other.events).toEqual([]);
    for (const c of [venue, mine, other]) c.ws.close();
  });
});

describe("dispatch", () => {
  it("offers to the nearest free courier, then the next on skip or timeout", async () => {
    const admin = await login(app, DEMO.admin);
    await zarifyCourier(admin, prisma, { phone: "+998905551001", name: "Near", kind: "platform", cashLimit: 10_000_000 });
    await zarifyCourier(admin, prisma, { phone: "+998905551002", name: "Far", kind: "platform", cashLimit: 10_000_000 });
    const near = await login(app, "+998905551001");
    const far = await login(app, "+998905551002");
    // Other platform couriers off the road for this test.
    await prisma.courier.updateMany({ where: { kind: "platform", userId: { notIn: [near.user.id, far.user.id] } }, data: { online: false } });
    // Orders left by earlier tests still waiting for a courier would be offered first.
    await prisma.courierOffer.updateMany({ where: { status: "offered" }, data: { status: "cancelled" } });
    await prisma.order.updateMany({ where: { courierId: null, status: { in: ["placed", "cooking", "ready"] } }, data: { status: "cancelled" } });
    const store = await storeWithItems("platan");
    for (const [c, km] of [[near, 0.01], [far, 0.05]] as const) {
      await c.post("/v1/courier/online", { online: true }).expect(200);
      expect((await c.post("/v1/courier/location", { lat: store.lat + km, lng: store.lng }).expect(200)).body).toEqual({ ok: true, online: true });
    }
    const customer = await login(app, "+998905551003");
    const partner = await login(app, DEMO.partner);
    const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);

    const ids = async (c: typeof near) => (await c.get("/v1/courier/offers").expect(200)).body.map((x: { id: string; offerExpiresAt: string }) => x.id);
    expect(await ids(near)).toEqual([o.id]);
    expect(await ids(far)).toEqual([]);
    expect((await far.post(`/v1/courier/orders/${o.id}/accept`).expect(400)).body.code).toBe("offer_expired");

    await near.post(`/v1/courier/orders/${o.id}/decline`).expect(200);
    expect(await ids(near)).toEqual([]);
    expect(await ids(far)).toEqual([o.id]);

    // Far lets the countdown run out: nobody else is free, and Near skipped it less than 2 min ago.
    await prisma.courierOffer.updateMany({ where: { orderId: o.id, status: "offered" }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await app.get(DispatchService).tick();
    expect(await ids(far)).toEqual([]);
    expect(await prisma.courierOffer.count({ where: { orderId: o.id, status: "offered" } })).toBe(0);

    // Two minutes later it goes round again, nearest first.
    await prisma.courierOffer.updateMany({ where: { orderId: o.id }, data: { createdAt: new Date(Date.now() - 3 * 60_000) } });
    await app.get(DispatchService).tick();
    expect(await ids(near)).toEqual([o.id]);
    await near.post(`/v1/courier/orders/${o.id}/accept`).expect(200);
    expect(await prisma.courierOffer.findFirst({ where: { orderId: o.id, courierId: near.user.id, status: "accepted" } })).not.toBeNull();
    for (const c of [near, far]) await c.post("/v1/courier/online", { online: false }).expect(200);
  });

  it("prefers couriers in the order's delivery zones, and better-rated ones", async () => {
    const admin = await login(app, DEMO.admin);
    const store = await storeWithItems("platan");
    await zarifyCourier(admin, prisma, { phone: "+998905551011", name: "Across the line", kind: "platform", cashLimit: 10_000_000 });
    await zarifyCourier(admin, prisma, { phone: "+998905551012", name: "In the zone", kind: "platform", cashLimit: 10_000_000 });
    const across = await login(app, "+998905551011");
    const inside = await login(app, "+998905551012");
    await prisma.courier.updateMany({ where: { kind: "platform", userId: { notIn: [across.user.id, inside.user.id] } }, data: { online: false } });
    await prisma.courierOffer.updateMany({ where: { status: "offered" }, data: { status: "cancelled" } });
    await prisma.order.updateMany({ where: { courierId: null, status: { in: ["placed", "cooking", "ready"] } }, data: { status: "cancelled" } });

    // A zone whose edge runs just past the venue, on the side away from the address: one courier stands
    // 0.4 km beyond that edge, the other 1.7 km away inside the zone.
    const north = ADDRESS.lat <= store.lat;
    const edge = north ? store.lat + 0.001 : store.lat - 0.001;
    const far = north ? Math.min(store.lat, ADDRESS.lat) - 0.02 : Math.max(store.lat, ADDRESS.lat) + 0.02;
    const [w, e] = [Math.min(store.lng, ADDRESS.lng) - 0.02, Math.max(store.lng, ADDRESS.lng) + 0.02];
    const polygon = [{ lat: edge, lng: w }, { lat: edge, lng: e }, { lat: far, lng: e }, { lat: far, lng: w }];
    const zone = (await admin.post(`/v1/admin/cities/${store.cityId}/zones`, { name: { ru: "Центр" }, polygon, tariff: null }).expect(201)).body;
    const sign = north ? 1 : -1;
    for (const [c, dLat] of [[across, 0.004 * sign], [inside, -0.015 * sign]] as const) {
      await c.post("/v1/courier/online", { online: true }).expect(200);
      await c.post("/v1/courier/location", { lat: store.lat + dLat, lng: store.lng }).expect(200);
    }
    const customer = await login(app, "+998905551013");
    const partner = await login(app, DEMO.partner);
    const offeredTo = async () => {
      const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
      await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
      const who = (await prisma.courierOffer.findFirstOrThrow({ where: { orderId: o.id, status: "offered" } })).courierId;
      await admin.post(`/v1/admin/orders/${o.id}/cancel`, { reason: "test" }).expect(200);
      return who;
    };
    try {
      expect(await offeredTo()).toBe(inside.user.id);
    } finally {
      await admin.delete(`/v1/admin/zones/${zone.id}`).expect(200);
    }
    // Without zones, the nearer one.
    expect(await offeredTo()).toBe(across.user.id);
    // Unless customers rate them much lower than the other.
    await prisma.courier.update({ where: { userId: across.user.id }, data: { rating: 1, ratingCount: 100 } });
    await prisma.courier.update({ where: { userId: inside.user.id }, data: { rating: 5, ratingCount: 100 } });
    expect(await offeredTo()).toBe(inside.user.id);
    // A couple of bad ratings don't: few ratings count little.
    await prisma.courier.update({ where: { userId: across.user.id }, data: { rating: 1, ratingCount: 2 } });
    await prisma.courier.update({ where: { userId: inside.user.id }, data: { rating: 0, ratingCount: 0 } });
    expect(await offeredTo()).toBe(across.user.id);
    for (const c of [across, inside]) await c.post("/v1/courier/online", { online: false }).expect(200);
  });

  it("offers couriers their assigned zone's orders first, and weighs skipped offers and vehicles", async () => {
    const admin = await login(app, DEMO.admin);
    const store = await storeWithItems("platan");
    await zarifyCourier(admin, prisma, { phone: "+998905551021", name: "Visitor", kind: "platform", cashLimit: 10_000_000 });
    await zarifyCourier(admin, prisma, { phone: "+998905551022", name: "Local", kind: "platform", cashLimit: 10_000_000 });
    const visitor = await login(app, "+998905551021");
    const local = await login(app, "+998905551022");
    await prisma.courier.updateMany({ where: { kind: "platform", userId: { notIn: [visitor.user.id, local.user.id] } }, data: { online: false } });
    await prisma.courierOffer.updateMany({ where: { status: "offered" }, data: { status: "cancelled" } });
    await prisma.order.updateMany({ where: { courierId: null, status: { in: ["placed", "cooking", "ready"] } }, data: { status: "cancelled" } });
    // The visitor stands 0.4 km from the venue, the local courier 1.7 km.
    for (const [c, dLat] of [[visitor, 0.004], [local, -0.015]] as const) {
      await c.post("/v1/courier/online", { online: true }).expect(200);
      await c.post("/v1/courier/location", { lat: store.lat + dLat, lng: store.lng }).expect(200);
    }
    // One zone around the venue and the address, another across town.
    const square = (lat: number, lng: number, d: number) => [{ lat: lat - d, lng: lng - d }, { lat: lat - d, lng: lng + d }, { lat: lat + d, lng: lng + d }, { lat: lat + d, lng: lng - d }];
    const centre = (await admin.post(`/v1/admin/cities/${store.cityId}/zones`, { name: { ru: "Центр" }, polygon: square((store.lat + ADDRESS.lat) / 2, (store.lng + ADDRESS.lng) / 2, 0.08), tariff: null }).expect(201)).body;
    const across = (await admin.post(`/v1/admin/cities/${store.cityId}/zones`, { name: { ru: "Окраина" }, polygon: square(store.lat + 0.5, store.lng + 0.5, 0.05), tariff: null }).expect(201)).body;
    const customer = await login(app, "+998905551023");
    const partner = await login(app, DEMO.partner);
    const offeredTo = async (deliveryKm?: number) => {
      const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
      if (deliveryKm != null) await prisma.order.update({ where: { id: o.id }, data: { distanceKm: deliveryKm } });
      await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
      const who = (await prisma.courierOffer.findFirstOrThrow({ where: { orderId: o.id, status: "offered" } })).courierId;
      await admin.post(`/v1/admin/orders/${o.id}/cancel`, { reason: "test" }).expect(200);
      return who;
    };
    try {
      // Both stand in the centre; the visitor works across town, so the local courier comes first.
      await admin.patch(`/v1/admin/couriers/${visitor.user.id}`, { zoneId: across.id }).expect(200);
      await admin.patch(`/v1/admin/couriers/${local.user.id}`, { zoneId: centre.id }).expect(200);
      expect(await offeredTo()).toBe(local.user.id);
      const listed = (await admin.get("/v1/admin/couriers").expect(200)).body.find((x: { userId: string }) => x.userId === visitor.user.id);
      expect(listed.zone).toMatchObject({ id: across.id, name: { ru: "Окраина" } });
      expect((await admin.patch(`/v1/admin/couriers/${visitor.user.id}`, { zoneId: "nowhere" }).expect(400)).body.code).toBe("zone_not_in_city");
      await admin.patch(`/v1/admin/couriers/${visitor.user.id}`, { zoneId: null }).expect(200);
      expect(await offeredTo()).toBe(visitor.user.id);

      // By bike, the visitor is still sooner at the venue, but a 9 km delivery goes to the courier with a car.
      await admin.patch(`/v1/admin/couriers/${visitor.user.id}`, { vehicle: "bike" }).expect(200);
      expect(await offeredTo(5)).toBe(visitor.user.id);
      expect(await offeredTo(9)).toBe(local.user.id);
      await admin.patch(`/v1/admin/couriers/${visitor.user.id}`, { vehicle: "" }).expect(200);

      // A courier who let 30 of 30 offers pass lately comes after one who takes them.
      const old = await prisma.order.findFirstOrThrow({ where: { storeId: store.id } });
      await prisma.courierOffer.createMany({ data: Array.from({ length: 30 }, () => ({ orderId: old.id, courierId: visitor.user.id, status: "declined" as const, expiresAt: new Date() })) });
      expect(await offeredTo()).toBe(local.user.id);
      const stats = (await admin.get("/v1/admin/couriers").expect(200)).body.find((x: { userId: string }) => x.userId === visitor.user.id).offers;
      expect(stats.skipped).toBe(30);
      expect(stats.total).toBeGreaterThanOrEqual(30);
    } finally {
      for (const z of [centre, across]) await admin.delete(`/v1/admin/zones/${z.id}`).expect(200);
    }
    // Deleting the zone frees the courier assigned to it.
    expect((await prisma.courier.findUniqueOrThrow({ where: { userId: local.user.id } })).zoneId).toBeNull();
    for (const c of [visitor, local]) await c.post("/v1/courier/online", { online: false }).expect(200);
  });

  it("offers orders only to couriers of the order's city", async () => {
    const admin = await login(app, DEMO.admin);
    const store = await storeWithItems("platan");
    await prisma.city.upsert({ where: { id: "termez" }, create: { id: "termez", name: { ru: "Термез" }, currency: "UZS", timezone: "Asia/Tashkent", phoneCode: "+998", lat: 37.22, lng: 67.28 }, update: {} });
    expect((await admin.post("/v1/admin/couriers", { phone: "+998905551004", name: "Elsewhere", cityId: "nowhere" }).expect(400)).body.code).toBe("city_not_found");
    await zarifyCourier(admin, prisma, { phone: "+998905551004", name: "Elsewhere", kind: "platform", cityId: "termez", cashLimit: 10_000_000 });
    const c = await login(app, "+998905551004");
    await prisma.courier.updateMany({ where: { kind: "platform", userId: { not: c.user.id } }, data: { online: false } });
    await prisma.courierOffer.updateMany({ where: { status: "offered" }, data: { status: "cancelled" } });
    await prisma.order.updateMany({ where: { courierId: null, status: { in: ["placed", "cooking", "ready"] } }, data: { status: "cancelled" } });
    await c.post("/v1/courier/online", { online: true }).expect(200);
    await c.post("/v1/courier/location", { lat: store.lat, lng: store.lng }).expect(200);
    // Money in the courier's city's currency, even before their first order.
    expect((await c.get("/v1/courier/me").expect(200)).body.currency).toBe("UZS");

    const customer = await login(app, "+998905551005");
    const partner = await login(app, DEMO.partner);
    const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
    const ids = async () => (await c.get("/v1/courier/offers").expect(200)).body.map((x: { id: string }) => x.id);
    expect(await ids()).toEqual([]); // standing at the venue, but in another city's fleet

    await admin.patch(`/v1/admin/couriers/${c.user.id}`, { cityId: store.cityId }).expect(200);
    await app.get(DispatchService).tick();
    expect(await ids()).toEqual([o.id]);
    expect((await admin.get("/v1/admin/couriers").expect(200)).body.find((x: { userId: string }) => x.userId === c.user.id).city.id).toBe(store.cityId);

    // Once the courier takes it, the customer sees the courier's name and position, and nothing else about them.
    await c.post(`/v1/courier/orders/${o.id}/accept`).expect(200);
    const seen = (await customer.get(`/v1/orders/${o.id}`).expect(200)).body.courier;
    expect(seen).toEqual({ user: { name: "Elsewhere" }, vehicle: "", location: { lat: store.lat, lng: store.lng, at: expect.any(String) } });
    expect((await admin.get(`/v1/orders/${o.id}`).expect(200)).body.courier.cashLimit).toBe(10_000_000);
    // Admins see the courier, the venue and the order on the city's live map.
    const map = (await admin.get(`/v1/admin/map?city=${store.cityId}`).expect(200)).body;
    expect(map.couriers.find((x: { userId: string }) => x.userId === c.user.id)).toMatchObject({ lat: store.lat, orderNumber: o.number, user: { name: "Elsewhere" } });
    expect(map.orders.find((x: { id: string }) => x.id === o.id)).toMatchObject({ storeId: store.id, courierId: c.user.id, address: { lat: ADDRESS.lat, lng: ADDRESS.lng } });
    expect(map.stores.some((x: { id: string }) => x.id === store.id)).toBe(true);
    expect((await admin.get("/v1/admin/map?city=termez").expect(200)).body.orders).toEqual([]);
    await admin.get("/v1/admin/map?city=nowhere").expect(404);
    await customer.get(`/v1/admin/map?city=${store.cityId}`).expect(403);
    // A position the phone stopped updating is hidden.
    await prisma.courier.update({ where: { userId: c.user.id }, data: { locationAt: new Date(Date.now() - 11 * 60_000) } });
    expect((await customer.get(`/v1/orders/${o.id}`).expect(200)).body.courier.location).toBeNull();
    await admin.post(`/v1/admin/orders/${o.id}/cancel`, { reason: "test" }).expect(200);
    await c.post("/v1/courier/online", { online: false }).expect(200);
  });
});

describe("push notifications", () => {
  it("registers device tokens and notifies the venue, the courier and the customer in their language", async () => {
    const push = app.get(PushService);
    push.outbox.length = 0;
    const customer = await login(app, "+998905552001");
    const partner = await login(app, DEMO.partner);
    await customer.patch("/v1/me", { locale: "en" }).expect(200);
    expect((await customer.post("/v1/me/push-token", { token: "nope", platform: "ios" }).expect(400)).body.code).toBeDefined();
    await customer.post("/v1/me/push-token", { token: "ExponentPushToken[cust]", platform: "ios" }).expect(200);
    await partner.post("/v1/me/push-token", { token: "ExponentPushToken[staff]", platform: "android" }).expect(200);
    const store = await storeWithItems("kyzyl");
    const item = store.items.find((i) => i.available && i.unit === "pcs")!;
    const res = await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: item.id, quantity: 10 }], address: ADDRESS });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const o = res.body;
    const wait = () => new Promise((r) => setTimeout(r, 100));
    await wait();
    const staffMsg = push.outbox.find((m) => m.to === "ExponentPushToken[staff]");
    expect(staffMsg?.title).toBe(`Новый заказ №${o.number}`);
    expect(staffMsg?.data.path).toBe("/partner");

    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
    await wait();
    const custMsg = push.outbox.find((m) => m.to === "ExponentPushToken[cust]");
    expect(custMsg?.title).toBe("Order accepted");
    expect(custMsg?.data.path).toBe(`/order/${o.id}`);

    // The venue's own courier is told when they are assigned.
    const courier = await login(app, DEMO.ownCourier);
    await courier.post("/v1/me/push-token", { token: "ExponentPushToken[courier]", platform: "android" }).expect(200);
    await partner.post(`/v1/partner/orders/${o.id}/assign`, { courierId: courier.user.id }).expect(200);
    await wait();
    expect(push.outbox.find((m) => m.to === "ExponentPushToken[courier]")?.data.path).toBe(`/courier/order/${o.id}`);

    // Signing out on a device removes its token; another user signing in there takes it over.
    await customer.delete("/v1/me/push-token").send({ token: "ExponentPushToken[cust]" }).expect(200);
    await partner.post(`/v1/partner/orders/${o.id}/cancel`, { reason: "test" }).expect(200);
    await wait();
    expect(push.outbox.filter((m) => m.to === "ExponentPushToken[cust]")).toHaveLength(1);
    expect(await prisma.pushToken.count({ where: { token: "ExponentPushToken[courier]" } })).toBe(1);
  });
});

describe("scheduled orders", () => {
  it("keep pre-orders in their own tab and release them to the venue in time to deliver", async () => {
    const push = app.get(PushService);
    const orders = app.get(OrdersService);
    const customer = await login(app, "+998905553001");
    const partner = await login(app, DEMO.partner);
    const store = await storeWithItems("kyzyl");
    const item = store.items.find((i) => i.available && i.unit === "pcs")!;
    const at = new Date(Date.now() + 3 * 3600_000);
    const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: item.id, quantity: 10 }], address: ADDRESS, scheduledFor: at.toISOString() }).expect(201)).body;
    const release = new Date(o.releaseAt).getTime();
    // Released before the chosen time by more than the delivery estimate.
    expect(at.getTime() - release).toBeGreaterThan((15 + o.distanceKm * 6 + 10) * 60_000);
    await new Promise((r) => setTimeout(r, 100));
    push.outbox.length = 0;

    const ids = async (tab: string) => (await partner.get(`/v1/partner/stores/${store.id}/orders?tab=${tab}`).expect(200)).body.map((x: { id: string }) => x.id);
    expect(await ids("new")).not.toContain(o.id);
    expect(await ids("scheduled")).toContain(o.id);
    const summary = async () => (await partner.get(`/v1/partner/stores/${store.id}/summary`).expect(200)).body.counts;
    const before = await summary();
    expect(before.scheduled).toBeGreaterThanOrEqual(1);

    expect(await orders.releaseDue(new Date(release - 60_000))).toBe(0);
    expect(await orders.releaseDue(new Date(release + 1000))).toBeGreaterThanOrEqual(1);
    expect(await ids("new")).toContain(o.id);
    expect(await ids("scheduled")).not.toContain(o.id);
    expect((await summary()).new).toBe(before.new + 1);
    await new Promise((r) => setTimeout(r, 100));
    expect(push.outbox.some((m) => m.data.kind === "store_new_order" && m.title.includes(String(o.number)))).toBe(true);

    // A venue can also accept a pre-order early, which releases it.
    const early = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: item.id, quantity: 10 }], address: ADDRESS, scheduledFor: at.toISOString() }).expect(201)).body;
    await partner.post(`/v1/partner/orders/${early.id}/accept`).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: early.id } })).releaseAt).toBeNull();
    for (const x of [o, early]) await partner.post(`/v1/partner/orders/${x.id}/${x === o ? "reject" : "cancel"}`, { reason: "test" }).expect(200);
  });
});

describe("courier sign-up", () => {
  it("lets a customer apply, withdraw and apply again; an admin approves and the courier is told", async () => {
    const push = app.get(PushService);
    const admin = await login(app, DEMO.admin);
    const u = await login(app, "+998905554001");
    await u.post("/v1/me/push-token", { token: "ExponentPushToken[newcourier]", platform: "android" }).expect(200);
    expect((await u.get("/v1/me/courier-application").expect(200)).body).toEqual({});
    expect((await u.post("/v1/me/courier-application", { name: "Бобур", vehicle: "plane" }).expect(400)).body.code).toBeDefined();

    expect((await u.post("/v1/me/courier-application", { name: "Бобур", vehicle: "scooter" }).expect(200)).body.role).toBe("courier");
    expect((await u.get("/v1/me/courier-application").expect(200)).body).toMatchObject({ status: "pending", vehicle: "scooter", kind: "platform" });
    expect((await u.post("/v1/me/courier-application", { name: "Бобур", vehicle: "car" }).expect(400)).body.code).toBe("already_has_role");
    // Pending couriers can't go online.
    expect((await u.post("/v1/courier/online", { online: true }).expect(403)).body.code).toBe("courier_not_active");

    expect((await u.delete("/v1/me/courier-application").expect(200)).body.role).toBe("customer");
    await u.post("/v1/me/courier-application", { name: "Бобур", vehicle: "bike" }).expect(200);

    const list = (await admin.get("/v1/admin/couriers").expect(200)).body as { userId: string; status: string; vehicle: string }[];
    expect(list.find((c) => c.userId === u.user.id)).toMatchObject({ status: "pending", vehicle: "bike", documents: { missing: 2, pending: 0 } });
    // A bike courier sends a photo of their ID and one of themselves with it; an admin checks both.
    const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#888" } }).jpeg().toBuffer();
    for (const kind of ["id_card", "selfie"]) await request(app.getHttpServer()).post(`/v1/courier/documents/${kind}`).set("Authorization", `Bearer ${u.token}`).attach("file", photo, "doc.jpg").expect(200);
    for (const kind of ["id_card", "selfie"]) await admin.post(`/v1/admin/couriers/${u.user.id}/documents/${kind}/review`, { status: "approved" }).expect(200);
    push.outbox.length = 0;
    await admin.patch(`/v1/admin/couriers/${u.user.id}`, { status: "active" }).expect(200);
    await new Promise((r) => setTimeout(r, 100));
    expect(push.outbox.find((m) => m.to === "ExponentPushToken[newcourier]")?.data).toEqual({ kind: "courier_approved", path: "/courier" });
    await u.post("/v1/courier/online", { online: true }).expect(200);
    await u.post("/v1/courier/online", { online: false }).expect(200);
    // An approved courier can't withdraw.
    expect((await u.delete("/v1/me/courier-application").expect(400)).body.code).toBe("no_pending_application");
  });
});

describe("chat", () => {
  it("lets the customer and the courier talk about an order, and users write to support", async () => {
    const push = app.get(PushService);
    const customer = await login(app, "+998905555001");
    const partner = await login(app, DEMO.partner);
    const courier = await login(app, DEMO.ownCourier);
    const admin = await login(app, DEMO.admin);
    const stranger = await login(app, "+998905555002");
    await customer.post("/v1/me/push-token", { token: "ExponentPushToken[chatcust]", platform: "ios" }).expect(200);
    const store = await storeWithItems("kyzyl");
    const item = store.items.find((i) => i.available && i.unit === "pcs")!;
    const o = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: item.id, quantity: 10 }], address: ADDRESS }).expect(201)).body;
    const chat = `/v1/orders/${o.id}/chat`;

    // No courier yet: readable, not writable.
    expect((await customer.get(chat).expect(200)).body).toEqual({ side: "customer", open: false, number: o.number, messages: [] });
    expect((await customer.post(chat, { body: "Алло" }).expect(400)).body.code).toBe("chat_closed");
    await stranger.get(chat).expect(404);

    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
    await partner.post(`/v1/partner/orders/${o.id}/assign`, { courierId: courier.user.id }).expect(200);
    await customer.post(chat, { body: "  Подъезд со двора  " }).expect(201);
    expect((await customer.post(chat, { body: "" }).expect(400)).body.code).toBeDefined();

    expect((await courier.get("/v1/me/chats/unread").expect(200)).body.orders[o.id]).toBe(1);
    const seen = (await courier.get(chat).expect(200)).body;
    expect(seen).toMatchObject({ side: "courier", open: true });
    expect(seen.messages.map((m: { side: string; body: string }) => [m.side, m.body])).toEqual([["customer", "Подъезд со двора"]]);
    expect((await courier.get("/v1/me/chats/unread").expect(200)).body.orders[o.id]).toBeUndefined();

    push.outbox.length = 0;
    await courier.post(chat, { body: "Буду через 10 минут" }).expect(201);
    await new Promise((r) => setTimeout(r, 100));
    const m = push.outbox.find((x) => x.to === "ExponentPushToken[chatcust]");
    expect(m).toMatchObject({ title: `Курьер · заказ №${o.number}`, body: "Буду через 10 минут", data: { path: `/chat/${o.id}` } });
    // Admins can read any order chat.
    expect((await admin.get(chat).expect(200)).body.messages).toHaveLength(2);

    // A photo: upload it, then send its name, with or without text.
    const png = await sharp({ create: { width: 1, height: 1, channels: 4, background: "#0000" } }).png().toBuffer();
    const up = (await request(app.getHttpServer()).post("/v1/chat/uploads").set("Authorization", `Bearer ${courier.token}`).attach("file", png, "door.png").expect(201)).body;
    expect(up.name).toMatch(/^[a-f0-9]{32}\.png$/);
    await request(app.getHttpServer()).post("/v1/chat/uploads").attach("file", png, "door.png").expect(401);
    push.outbox.length = 0;
    const photo = (await courier.post(chat, { image: up.name }).expect(201)).body;
    expect(photo).toMatchObject({ body: "", image: up.name, side: "courier" });
    expect((await customer.post(chat, { image: "0123456789abcdef0123456789abcdef.png" }).expect(400)).body.code).toBe("file_not_found");
    expect((await customer.post(chat, { image: "../../etc/passwd" }).expect(400)).body.code).toBe("validation_error");
    expect((await customer.post(chat, {}).expect(400)).body.code).toBe("validation_error");
    await new Promise((r) => setTimeout(r, 100));
    expect(push.outbox.find((x) => x.to === "ExponentPushToken[chatcust]")?.body).toBe("📷");
    expect((await customer.get(chat).expect(200)).body.messages.at(-1)).toMatchObject({ image: up.name });

    // After delivery the chat closes.
    await partner.post(`/v1/partner/orders/${o.id}/ready`).expect(200);
    await courier.post(`/v1/courier/orders/${o.id}/pickup`).expect(200);
    await courier.post(`/v1/courier/orders/${o.id}/deliver`).expect(200);
    expect((await customer.get(chat).expect(200)).body.open).toBe(false);
    expect((await customer.post(chat, { body: "Спасибо!" }).expect(400)).body.code).toBe("chat_closed");

    // Support
    expect((await customer.get("/v1/me/support").expect(200)).body.messages).toEqual([]);
    await customer.post("/v1/me/support", { body: "Курьер не дал сдачу" }).expect(201);
    const inbox = (await admin.get("/v1/admin/support").expect(200)).body;
    const t = inbox.find((x: { user: { id: string } }) => x.user.id === customer.user.id);
    expect(t).toMatchObject({ unread: 1, assignee: null, last: { body: "Курьер не дал сдачу", side: "customer" } });
    expect((await admin.get(`/v1/admin/support/${t.id}`).expect(200)).body.messages).toHaveLength(1);
    expect((await admin.get("/v1/admin/support").expect(200)).body.find((x: { id: string }) => x.id === t.id).unread).toBe(0);
    push.outbox.length = 0;
    await admin.post(`/v1/admin/support/${t.id}`, { body: "Разберёмся и вернём разницу" }).expect(201);
    expect((await customer.get("/v1/me/chats/unread").expect(200)).body.support).toBe(1);
    const mine = (await customer.get("/v1/me/support").expect(200)).body.messages;
    expect(mine.map((x: { side: string }) => x.side)).toEqual(["customer", "support"]);
    await new Promise((r) => setTimeout(r, 100));
    expect(push.outbox.find((x) => x.to === "ExponentPushToken[chatcust]")?.data.path).toBe("/support/chat");
    await customer.get("/v1/admin/support").expect(403);

    // Whoever answers takes the conversation; it can be released or handed to another admin, never to a non-admin.
    expect((await admin.get(`/v1/admin/support/${t.id}`).expect(200)).body.assignee).toMatchObject({ id: admin.user.id });
    expect((await admin.patch(`/v1/admin/support/${t.id}`, { assigneeId: null }).expect(200)).body.assignee).toBeNull();
    expect((await admin.patch(`/v1/admin/support/${t.id}`, { assigneeId: customer.user.id }).expect(400)).body.code).toBe("not_an_admin");
    await customer.patch(`/v1/admin/support/${t.id}`, { assigneeId: null }).expect(403);
    expect((await admin.patch(`/v1/admin/support/${t.id}`, { assigneeId: admin.user.id }).expect(200)).body.assignee.id).toBe(admin.user.id);
    expect((await admin.get("/v1/admin/support").expect(200)).body.find((x: { id: string }) => x.id === t.id).assignee.id).toBe(admin.user.id);

    // Canned replies, shared by support agents.
    const r = (await admin.post("/v1/admin/support/replies", { title: "Сдача", body: "Вернём разницу на следующий заказ" }).expect(201)).body;
    expect((await admin.get("/v1/admin/support/replies").expect(200)).body).toEqual([expect.objectContaining({ id: r.id, title: "Сдача" })]);
    await customer.get("/v1/admin/support/replies").expect(403);
    await admin.delete(`/v1/admin/support/replies/${r.id}`).expect(200);
    await admin.delete(`/v1/admin/support/replies/${r.id}`).expect(404);
    expect((await admin.get("/v1/admin/support/replies").expect(200)).body).toEqual([]);
  });
});

describe("favourites", () => {
  it("saves and removes venues per user", async () => {
    const u = await login(app, "+998905556001");
    const other = await login(app, "+998905556002");
    const [a, b] = await Promise.all([storeWithItems("platan"), storeWithItems("kyzyl")]);
    expect((await u.get("/v1/me/favorites").expect(200)).body).toEqual([]);
    await u.put(`/v1/me/favorites/${a.id}`).expect(200);
    await u.put(`/v1/me/favorites/${b.id}`).expect(200);
    await u.put(`/v1/me/favorites/${b.id}`).expect(200); // twice is fine
    expect((await u.put("/v1/me/favorites/nope").expect(404)).body.code).toBe("store_not_found");
    expect((await u.get("/v1/me/favorites").expect(200)).body).toEqual([b.id, a.id]);
    expect((await other.get("/v1/me/favorites").expect(200)).body).toEqual([]);
    await u.delete(`/v1/me/favorites/${b.id}`).expect(200);
    expect((await u.get("/v1/me/favorites").expect(200)).body).toEqual([a.id]);
    await request(app.getHttpServer()).get("/v1/me/favorites").expect(401);
  });

  it("saves dishes with their venue, and drops them with the dish", async () => {
    const u = await login(app, "+998905556003");
    const other = await login(app, "+998905556004");
    const owner = await login(app, DEMO.partner);
    const platan = await prisma.store.findUniqueOrThrow({ where: { slug: "platan" }, include: { items: { where: { tag: "plov" }, include: { optionGroups: true } }, categories: true } });
    const plov = platan.items[0]!;
    const soup = (await owner.post(`/v1/partner/stores/${platan.id}/items`, { categoryId: platan.categories[0]!.id, name: { ru: "Мастава" }, price: 700, available: false }).expect(201)).body;
    expect((await u.get("/v1/me/favorites/items").expect(200)).body).toEqual([]);
    await u.put(`/v1/me/favorites/items/${plov.id}`).expect(200);
    await u.put(`/v1/me/favorites/items/${soup.id}`).expect(200);
    await u.put(`/v1/me/favorites/items/${soup.id}`).expect(200); // twice is fine
    expect((await u.put("/v1/me/favorites/items/nope").expect(404)).body.code).toBe("item_not_found");
    const saved = (await u.get("/v1/me/favorites/items").expect(200)).body;
    expect(saved.map((i: { id: string }) => i.id)).toEqual([soup.id, plov.id]);
    expect(saved[0]).toMatchObject({ available: false, store: { id: platan.id, slug: "platan", currency: "USD", isOpen: true } });
    expect(saved[1].optionGroups).toHaveLength(plov.optionGroups.length);
    expect((await other.get("/v1/me/favorites/items").expect(200)).body).toEqual([]);
    // A dish taken off the menu leaves the list; so does one the customer unsaves.
    await owner.delete(`/v1/partner/stores/${platan.id}/items/${soup.id}`).expect(200);
    expect((await u.get("/v1/me/favorites/items").expect(200)).body.map((i: { id: string }) => i.id)).toEqual([plov.id]);
    await u.delete(`/v1/me/favorites/items/${plov.id}`).expect(200);
    expect((await u.get("/v1/me/favorites/items").expect(200)).body).toEqual([]);
    await request(app.getHttpServer()).get("/v1/me/favorites/items").expect(401);
  });
});

describe("uploads", () => {
  it("stores venue pictures checked by their bytes and serves them", async () => {
    const partner = await login(app, DEMO.partner);
    const stranger = await login(app, "+998905557001");
    const store = await storeWithItems("platan");
    const png = await sharp({ create: { width: 1, height: 1, channels: 4, background: "#0000" } }).png().toBuffer();
    const url = `/v1/partner/stores/${store.id}/uploads`;
    const server = app.getHttpServer();
    const up = (who: { token: string }, data: Buffer, name: string) => request(server).post(url).set("Authorization", `Bearer ${who.token}`).attach("file", data, name);

    const res = await up(partner, png, "dish.png").expect(201);
    expect(res.body.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/v1\/files\/[a-f0-9]{32}\.png$/);
    const path = new URL(res.body.url).pathname;
    const got = await request(server).get(path).expect(200);
    expect(got.headers["content-type"]).toBe("image/png");
    expect(await sharp(got.body as Buffer).metadata()).toMatchObject({ format: "png", width: 1, height: 1 });

    // A big photo is scaled down and loses its metadata (EXIF can say where it was taken).
    const photo = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#c96" } })
      .jpeg()
      .withExif({ IFD0: { Make: "Phone", ImageDescription: "home" } })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const big = await request(server).get(new URL((await up(partner, photo, "photo.jpg").expect(201)).body.url).pathname).expect(200);
    const meta = await sharp(big.body as Buffer).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 1600, height: 1200 });
    expect(meta.exif).toBeUndefined();
    // A PNG signature followed by junk can't be decoded.
    expect((await up(partner, Buffer.concat([png.subarray(0, 16), Buffer.alloc(64, 7)]), "x.png").expect(400)).body.code).toBe("file_type_not_allowed");

    // A script renamed to .png is refused; so are strangers and missing files.
    expect((await up(partner, Buffer.from("<script>alert(1)</script>"), "x.png").expect(400)).body.code).toBe("file_type_not_allowed");
    expect((await up(stranger, png, "dish.png").expect(403)).body.code).toBe("not_store_staff");
    expect((await partner.post(url).expect(400)).body.code).toBe("file_required");
    expect((await up(partner, Buffer.concat([png, Buffer.alloc(10 * 1024 * 1024)]), "big.png").expect(400)).body.code).toBe("file_too_large");
    await request(server).get("/v1/files/..%2F..%2Fetc%2Fpasswd").expect(404);
    await request(server).get("/v1/files/0123456789abcdef0123456789abcdef.png").expect(404);
  });
});

describe("admin management", () => {
  it("adds cities, partners and venues with an owner, finds users, and keeps an audit log", async () => {
    const admin = await login(app, DEMO.admin);
    const stranger = await login(app, "+998905558001");
    await stranger.get("/v1/admin/cities").expect(403);

    const city = { id: "bukhara", name: { ru: "Бухара", en: "Bukhara" }, currency: "UZS", timezone: "Asia/Samarkand", phoneCode: "+998", lat: 39.77, lng: 64.42, tariff: { baseDeliveryFee: 900000, includedKm: 2, perKmFee: 200000, freeDeliveryFrom: 0, serviceFee: 0, courierBasePay: 1500000, courierPerKm: 100000 } };
    expect((await admin.post("/v1/admin/cities", { ...city, timezone: "Mars/Olympus" }).expect(400)).body.code).toBe("validation_error");
    const made = await admin.post("/v1/admin/cities", city);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await admin.post("/v1/admin/cities", city).expect(400)).body.code).toBe("city_exists");
    await admin.patch("/v1/admin/cities/bukhara", { active: false }).expect(200);
    const cities = (await admin.get("/v1/admin/cities").expect(200)).body as { id: string; active: boolean }[];
    expect(cities.find((c) => c.id === "bukhara")?.active).toBe(false);
    // Every currency the apps know can be a city's.
    for (const [id, currency, timezone] of [["dushanbe", "TJS", "Asia/Dushanbe"], ["istanbul", "TRY", "Europe/Istanbul"]])
      await admin.post("/v1/admin/cities", { ...city, id, currency, timezone, name: { ru: id } }).expect(201);
    const byId = new Map(((await admin.get("/v1/admin/cities").expect(200)).body as { id: string; currency: string }[]).map((c) => [c.id, c.currency]));
    expect([byId.get("dushanbe"), byId.get("istanbul")]).toEqual(["TJS", "TRY"]);
    await admin.patch("/v1/admin/cities/dushanbe", { active: false }).expect(200);
    await admin.patch("/v1/admin/cities/istanbul", { active: false }).expect(200);
    // A city with orders keeps its currency.
    const used = await prisma.order.findFirst({ select: { cityId: true, currency: true } });
    if (used) expect((await admin.patch(`/v1/admin/cities/${used.cityId}`, { currency: used.currency === "USD" ? "RUB" : "USD" }).expect(400)).body.code).toBe("city_currency_locked");

    const venue = {
      slug: "registan-plov",
      cityId: "bukhara",
      name: "Registan Plov",
      cuisine: { ru: "Узбекская" },
      address: { ru: "ул. Регистан, 1" },
      lat: 39.655,
      lng: 66.975,
      partner: { name: "Registan LLC", type: "restaurant", commissionPercent: 12 },
      owner: { phone: "+998905558002", name: "Akmal" },
    };
    expect((await admin.post("/v1/admin/stores", { ...venue, partner: undefined }).expect(400)).body.code).toBe("partner_required");
    const store = (await admin.post("/v1/admin/stores", venue).expect(201)).body;
    expect(store.isOpen).toBe(false);
    expect((await admin.post("/v1/admin/stores", venue).expect(400)).body.code).toBe("slug_taken");
    const partners = (await admin.get("/v1/admin/partners").expect(200)).body as { id: string; name: string; commissionPercent: number }[];
    const p = partners.find((x) => x.name === "Registan LLC")!;
    expect(p.commissionPercent).toBe(12);
    await admin.patch(`/v1/admin/partners/${p.id}`, { commissionPercent: 10 }).expect(200);

    // The owner signs in straight to their venue.
    const owner = await login(app, "+998905558002");
    const mine = (await owner.get("/v1/partner/stores").expect(200)).body as { id: string }[];
    expect(mine.map((s) => s.id)).toContain(store.id);

    await admin.patch(`/v1/admin/stores/${store.id}/profile`, { name: "Registan Plov House", promoText: { ru: "−10% на плов" }, halalCertUntil: "2027-06-01" }).expect(200);
    await admin.patch(`/v1/admin/stores/${store.id}/profile`, { promoText: null }).expect(200);
    const after = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    expect(after.name).toBe("Registan Plov House");
    expect(after.promoText).toBeNull();
    expect(after.halalCertUntil?.toISOString().slice(0, 10)).toBe("2027-06-01");

    // Users: search, filter, block; an admin can't block themselves.
    const found = (await admin.get("/v1/admin/users?q=8002").expect(200)).body;
    expect(found.rows.map((u: { phone: string }) => u.phone)).toEqual(["+998905558002"]);
    expect(found.rows[0].role).toBe("store_staff");
    await admin.patch(`/v1/admin/users/${stranger.user.id}`, { blocked: true }).expect(200);
    expect((await admin.get("/v1/admin/users?blocked=true").expect(200)).body.rows.map((u: { id: string }) => u.id)).toContain(stranger.user.id);
    expect((await admin.patch(`/v1/admin/users/${admin.user.id}`, { blocked: true }).expect(400)).body.code).toBe("cannot_change_self");

    // Every change above is in the audit log, newest first; reads and refused changes are not.
    await new Promise((r) => setTimeout(r, 100));
    const log = (await admin.get("/v1/admin/audit").expect(200)).body;
    const actions = log.rows.map((r: { action: string }) => r.action);
    expect(actions).toContain("POST /admin/cities");
    expect(actions).toContain("POST /admin/stores");
    expect(actions).toContain("PATCH /admin/users/:id");
    // Bukhara, Dushanbe and Istanbul; the rejected requests are not logged.
    expect(actions.filter((a: string) => a === "POST /admin/cities")).toHaveLength(3);
    expect(actions.some((a: string) => a.startsWith("GET"))).toBe(false);
    const byStore = (await admin.get(`/v1/admin/audit?entityId=${store.id}`).expect(200)).body;
    expect(byStore.rows.map((r: { action: string }) => r.action)).toEqual(["PATCH /admin/stores/:id/profile", "PATCH /admin/stores/:id/profile", "POST /admin/stores"]);
    expect(byStore.rows[0].actor.phone).toBe(DEMO.admin);
  });
});

describe("delivery tariffs", () => {
  it("prices delivery with the city's tariff, set by an admin", async () => {
    const admin = await login(app, DEMO.admin);
    const customer = await login(app, "+998905559001");
    const store = await storeWithItems("platan");
    const item = store.items.find((i) => i.available && i.unit === "pcs" && i.price >= 300)!;
    const city = await prisma.city.findUniqueOrThrow({ where: { id: store.cityId } });
    const body = { storeId: store.id, items: [{ menuItemId: item.id, quantity: 1 }], address: { ...ADDRESS, lat: store.lat + 0.045, lng: store.lng } }; // ~5 km
    const before = (await customer.post("/v1/orders/quote", body).expect(200)).body;
    expect(before.serviceFee).toBe(29);

    const tariff = { baseDeliveryFee: 100, includedKm: 1, perKmFee: 50, freeDeliveryFrom: 0, serviceFee: 10, courierBasePay: 120, courierPerKm: 20 };
    expect((await admin.patch(`/v1/admin/cities/${city.id}`, { tariff: { ...tariff, perKmFee: -1 } }).expect(400)).body.code).toBe("validation_error");
    await admin.patch(`/v1/admin/cities/${city.id}`, { tariff }).expect(200);
    try {
      const q = (await customer.post("/v1/orders/quote", body).expect(200)).body;
      const km = before.distanceKm ?? 5;
      expect(q.serviceFee).toBe(10);
      expect(q.deliveryFee).toBe(100 + Math.round(Math.max(0, km - 1) * 50));
      expect(q.toFreeDelivery).toBe(0);
      // Apps read the tariff with the venue and the city list.
      const detail = (await request(app.getHttpServer()).get(`/v1/stores/${store.slug}`).expect(200)).body;
      expect(detail.city.tariff).toEqual(tariff);
      const list = (await request(app.getHttpServer()).get(`/v1/stores?city=${city.id}`).expect(200)).body as { id: string; deliveryFeeFrom: number }[];
      expect(list.find((s) => s.id === store.id)!.deliveryFeeFrom).toBeGreaterThanOrEqual(100);
    } finally {
      await prisma.city.update({ where: { id: city.id }, data: { tariff: city.tariff ?? undefined } });
    }
  });
});

describe("delivery zones", () => {
  it("delivers only inside a city's zones, at the zone's tariff", async () => {
    const admin = await login(app, DEMO.admin);
    const customer = await login(app, "+998905559001");
    const store = await prisma.store.findFirstOrThrow({ where: { freeDelivery: false, isOpen: true, cityId: "samarkand", deliveryMode: "platform" }, include: { items: { where: { available: true, unit: "pcs" } } } });
    const item = store.items[0]!;
    const near = { ...ADDRESS };
    const far = { ...ADDRESS, street: "Далеко", lat: ADDRESS.lat + 0.2, lng: ADDRESS.lng + 0.2 };
    const square = (p: { lat: number; lng: number }, d: number) => [
      { lat: p.lat - d, lng: p.lng - d }, { lat: p.lat - d, lng: p.lng + d }, { lat: p.lat + d, lng: p.lng + d }, { lat: p.lat + d, lng: p.lng - d },
    ];
    const zoneTariff = { baseDeliveryFee: 77_00, includedKm: 50, perKmFee: 0, freeDeliveryFrom: 0, serviceFee: 0, courierBasePay: 55_00, courierPerKm: 0 };
    const order = (address: typeof near) => ({ storeId: store.id, items: [{ menuItemId: item.id, quantity: 20 }], fulfillment: "delivery", payment: "cash", address });

    await customer.post("/v1/admin/cities/samarkand/zones", { name: { ru: "Центр" }, polygon: square(store, 0.05) }).expect(403);
    expect((await admin.post("/v1/admin/cities/samarkand/zones", { name: { ru: "Центр" }, polygon: square(store, 0.05).slice(0, 2) }).expect(400)).body.code).toBe("validation_error");
    await admin.post("/v1/admin/cities/nowhere/zones", { name: { ru: "Центр" }, polygon: square(store, 0.05) }).expect(404);
    const zone = (await admin.post("/v1/admin/cities/samarkand/zones", { name: { ru: "Центр", en: "Centre" }, polygon: square(store, 0.05), tariff: zoneTariff }).expect(201)).body;
    expect(zone).toMatchObject({ cityId: "samarkand", active: true, sort: 0 });

    // Inside: the zone's tariff. Outside: no delivery, though pickup still works.
    expect((await customer.post("/v1/orders/quote", order(near)).expect(200)).body.deliveryFee).toBe(77_00);
    expect((await customer.post("/v1/orders/quote", order(far)).expect(400)).body.code).toBe("out_of_delivery_zone");
    await customer.post("/v1/orders/quote", { ...order(far), fulfillment: "pickup", address: undefined }).expect(200);
    const list = async (p: { lat: number; lng: number }) => (await customer.get(`/v1/stores?city=samarkand&lat=${p.lat}&lng=${p.lng}`).expect(200)).body.find((x: { id: string }) => x.id === store.id);
    expect(await list(near)).toMatchObject({ delivers: true, deliveryFeeFrom: 77_00 });
    expect((await list(far)).delivers).toBe(false);
    expect((await customer.get(`/v1/stores/${store.slug}?lat=${far.lat}&lng=${far.lng}`).expect(200)).body.delivers).toBe(false);
    expect((await customer.get(`/v1/stores/${store.slug}?lat=${near.lat}&lng=${near.lng}`).expect(200)).body.city.tariff.baseDeliveryFee).toBe(77_00);

    // The order keeps the tariff it was priced with.
    const o = (await customer.post("/v1/orders", order(near)).expect(201)).body;
    expect(await prisma.order.findUniqueOrThrow({ where: { id: o.id }, select: { tariff: true, zoneId: true } })).toMatchObject({ zoneId: zone.id, tariff: { courierBasePay: 55_00 } });
    await admin.post(`/v1/admin/orders/${o.id}/cancel`, { reason: "test" }).expect(200);

    // A second zone further out, without its own tariff, takes the city's.
    const outer = (await admin.post("/v1/admin/cities/samarkand/zones", { name: { ru: "Пригород" }, polygon: square(store, 0.5) }).expect(201)).body;
    expect(outer.sort).toBe(1);
    const cityFee = (await customer.post("/v1/orders/quote", order(far)).expect(200)).body.deliveryFee;
    expect(cityFee).not.toBe(77_00);
    // Where zones overlap, the lower sort wins.
    await admin.patch(`/v1/admin/zones/${outer.id}`, { sort: 0 }).expect(200);
    await admin.patch(`/v1/admin/zones/${zone.id}`, { sort: 1 }).expect(200);
    expect((await customer.post("/v1/orders/quote", order(near)).expect(200)).body.deliveryFee).not.toBe(77_00);

    // Switched-off zones don't count: a city with no active zone delivers as far as its limit (here 15 km, `far` is 28).
    await admin.patch(`/v1/admin/zones/${outer.id}`, { active: false }).expect(200);
    await admin.patch(`/v1/admin/zones/${zone.id}`, { active: false, tariff: null }).expect(200);
    expect((await customer.post("/v1/orders/quote", order(far)).expect(400)).body.code).toBe("out_of_delivery_zone");
    await admin.patch("/v1/admin/cities/samarkand", { maxDeliveryKm: 40 }).expect(200);
    await customer.post("/v1/orders/quote", order(far)).expect(200);
    await admin.patch("/v1/admin/cities/samarkand", { maxDeliveryKm: 15 }).expect(200);
    expect((await admin.get("/v1/admin/cities/samarkand/zones").expect(200)).body.map((z: { id: string; tariff: unknown }) => [z.id, z.tariff])).toEqual([[outer.id, null], [zone.id, null]]);
    expect((await admin.get(`/v1/admin/audit?entityId=${zone.id}`).expect(200)).body.rows.length).toBeGreaterThan(0);
    await admin.delete(`/v1/admin/zones/${zone.id}`).expect(200);
    await admin.delete(`/v1/admin/zones/${zone.id}`).expect(404);
    await admin.delete(`/v1/admin/zones/${outer.id}`).expect(200);
  });
});
