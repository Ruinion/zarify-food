import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CURRENCIES } from "@zarify/shared";
import { DEMO } from "../prisma/seed";
import { PrismaService } from "../src/common/prisma.service";
import { CashService } from "../src/orders/cash.service";
import { DispatchService } from "../src/orders/dispatch.service";
import { OrdersService } from "../src/orders/orders.service";
import { PushService } from "../src/push/push.service";
import { login, setupApp } from "./helpers";
import { knownDefect } from "./known-defect";

/**
 * Defects found in the QA pass, by the ids of docs/QA-FINDINGS.md. Each test states the correct behaviour:
 * `knownDefect` ones are still open, ordinary ones are fixed and stay fixed.
 */

let app: INestApplication;
let prisma: PrismaClient;
type Session = Awaited<ReturnType<typeof login>>;
let admin: Session, owner: Session, rider: Session, ownRider: Session;
const ADDRESS = { street: "Registan 1", lat: 39.6522, lng: 66.9605, entrance: "2", floor: "4", flat: "17" };

let lastPhone = 1000;
const newPhone = () => `+99890777${lastPhone++}`;
const http = () => request(app.getHttpServer());
const store = (slug: string) => prisma.store.findUniqueOrThrow({ where: { slug }, include: { items: { where: { unit: "pcs", available: true, optionGroups: { none: {} } }, orderBy: { price: "desc" } } } });

/** A new customer with an order at the venue for at least its minimum. */
async function placeOrder(slug: string, extra: object = {}, by?: Session) {
  const s = await store(slug);
  const customer = by ?? (await login(app, newPhone()));
  await withPhone(customer);
  const item = s.items[0]!;
  const res = await customer.post("/v1/orders", { storeId: s.id, items: [{ menuItemId: item.id, quantity: Math.ceil(s.minOrder / (item.price * (1 - s.discountPercent / 100))) }], address: ADDRESS, ...extra });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { customer, store: s, order: res.body as { id: string; number: number; total: number; deliveryFee: number } };
}
/** An own-delivery order carried to the customer by the venue's courier. */
async function deliverOwn(id: string) {
  await owner.post(`/v1/partner/orders/${id}/accept`).expect(200);
  await owner.post(`/v1/partner/orders/${id}/assign`, { courierId: ownRider.user.id }).expect(200);
  await owner.post(`/v1/partner/orders/${id}/ready`).expect(200);
  await ownRider.post(`/v1/courier/orders/${id}/pickup`).expect(200);
  await ownRider.post(`/v1/courier/orders/${id}/deliver`).expect(200);
}
/** The same order handed over by a Zarify courier an admin assigned. */
async function deliverPlatform(id: string) {
  await owner.post(`/v1/partner/orders/${id}/accept`).expect(200);
  await admin.post(`/v1/admin/orders/${id}/assign`, { courierId: rider.user.id }).expect(200);
  await owner.post(`/v1/partner/orders/${id}/ready`).expect(200);
  await rider.post(`/v1/courier/orders/${id}/pickup`).expect(200);
  await rider.post(`/v1/courier/orders/${id}/deliver`).expect(200);
}
const phoneOf = (userId: string) => `ExponentPushToken[${userId}]`;
const withPhone = (s: Session) => s.post("/v1/me/push-token", { token: phoneOf(s.user.id), platform: "ios" });
/** Notifications sent to someone's phone (one given by `withPhone`). */
const pushes = (userId: string) => app.get(PushService).outbox.filter((m) => m.to === phoneOf(userId));
/** The kinds of them, in the order they came. */
const kinds = (userId: string) => pushes(userId).map((m) => m.data.kind);

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
  [admin, owner, rider, ownRider] = await Promise.all([login(app, DEMO.admin), login(app, DEMO.partner), login(app, DEMO.courier), login(app, DEMO.ownCourier)]);
  await prisma.courier.updateMany({ data: { cashLimit: 10_000_000 } });
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

describe("access and privacy", () => {
  it("SEC-01: a venue does not get its couriers' bank account or cash limit with an order", async () => {
    await rider.put("/v1/courier/payout-account", { kind: "bank", holder: "Azamat Test", bank: "Kapitalbank", account: "20208000123456789012", bankCode: "00974" }).expect(200);
    const { order, store: s } = await placeOrder("platan");
    await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: rider.user.id }).expect(200);
    const list = await owner.get(`/v1/partner/stores/${s.id}/orders?tab=work`).expect(200);
    const one = await owner.get(`/v1/orders/${order.id}`).expect(200);
    await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "test" }).expect(200);
    expect(list.body.find((o: { id: string }) => o.id === order.id).courier.user.name).toBe("Azamat");
    expect(JSON.stringify(list.body)).not.toContain("20208000123456789012");
    expect(JSON.stringify(one.body)).not.toContain("20208000123456789012");
    // Only who brings the order.
    for (const o of [list.body.find((x: { id: string }) => x.id === order.id), one.body]) expect(o.courier).toEqual({ userId: rider.user.id, vehicle: expect.any(String), user: { name: "Azamat", phone: DEMO.courier } });
    const own = await store("kyzyl");
    const [mate] = (await owner.get(`/v1/partner/stores/${own.id}/couriers`).expect(200)).body;
    expect(Object.keys(mate).sort()).toEqual(["online", "openCash", "status", "user", "userId", "vehicle"]);
  });

  it("SEC-02: a cashier cannot change prices", async () => {
    const s = await store("platan");
    const phone = newPhone();
    await owner.post(`/v1/partner/stores/${s.id}/staff`, { phone, name: "Cashier", role: "cashier" }).expect(201);
    const cashier = await login(app, phone);
    const item = s.items[0]!;
    await cashier.put(`/v1/partner/stores/${s.id}/items/${item.id}`, { price: 1 }).expect(403); // the full edit is refused
    await cashier.patch(`/v1/partner/stores/${s.id}/items/${item.id}`, { price: 1 }).expect(400);
    await cashier.patch(`/v1/partner/stores/${s.id}/items/${item.id}`, { available: true, price: 1 }).expect(200); // the stop-list only
    const after = await prisma.menuItem.findUniqueOrThrow({ where: { id: item.id } });
    await prisma.menuItem.update({ where: { id: item.id }, data: { price: item.price } });
    expect(after.price).toBe(item.price);
  });

  knownDefect("SEC-03", "adding a courier with an admin's phone does not take the admin's rights away", async () => {
    const phone = newPhone();
    const second = await login(app, phone);
    await admin.patch(`/v1/admin/users/${second.user.id}`, { role: "admin" }).expect(200);
    await admin.post("/v1/admin/couriers", { phone, name: "Typo", cityId: "samarkand" });
    const u = await prisma.user.findUniqueOrThrow({ where: { phone } });
    return () => expect(u.role).toBe("admin");
  });

  knownDefect("SEC-04", "a venue owner cannot turn an admin back into a customer by removing them from staff", async () => {
    const s = await store("platan");
    const phone = newPhone();
    await owner.post(`/v1/partner/stores/${s.id}/staff`, { phone, name: "Promoted", role: "manager" }).expect(201);
    const u = await prisma.user.findUniqueOrThrow({ where: { phone } });
    await admin.patch(`/v1/admin/users/${u.id}`, { role: "admin" }).expect(200);
    await owner.delete(`/v1/partner/stores/${s.id}/staff/${u.id}`).expect(200);
    const after = await prisma.user.findUniqueOrThrow({ where: { phone } });
    return () => expect(after.role).toBe("admin");
  });

  knownDefect("SEC-05", "the public venue page leaves out internal review notes and the partner's phone", async () => {
    const s = await store("platan");
    await prisma.store.update({ where: { id: s.id }, data: { verificationNote: "INTERNAL NOTE", phone: "+998900000000" } });
    const page = await http().get("/v1/stores/platan").expect(200);
    await prisma.store.update({ where: { id: s.id }, data: { verificationNote: s.verificationNote, phone: s.phone } });
    return () => {
      expect(page.body).not.toHaveProperty("verificationNote");
      expect(page.body).not.toHaveProperty("review");
      expect(page.body).not.toHaveProperty("partnerId");
    };
  });

  knownDefect("SEC-06", "an order cannot be given to a blocked courier", async () => {
    const { order } = await placeOrder("platan");
    await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await admin.patch(`/v1/admin/users/${rider.user.id}`, { blocked: true }).expect(200);
    const res = await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: rider.user.id });
    await admin.patch(`/v1/admin/users/${rider.user.id}`, { blocked: false }).expect(200);
    await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "test" }).expect(200);
    return () => expect(res.status).toBe(400);
  });

  knownDefect("SEC-07", "changing a user's role leaves a working account", async () => {
    const u = await login(app, newPhone());
    const res = await admin.patch(`/v1/admin/users/${u.user.id}`, { role: "courier" });
    const me = await u.get("/v1/courier/me");
    return () => expect([res.status, me.status]).toEqual([200, 200]);
  });

  knownDefect("SEC-08", "the audit log records support assignments and changes admins make to a venue", async () => {
    const customer = await login(app, newPhone());
    await customer.post("/v1/me/support", { body: "help" }).expect(201);
    const thread = await prisma.chatThread.findFirstOrThrow({ where: { userId: customer.user.id } });
    const s = await store("platan");
    const before = await prisma.auditEntry.count();
    await admin.patch(`/v1/admin/support/${thread.id}`, { assigneeId: admin.user.id }).expect(200);
    await admin.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { price: s.items[0]!.price }).expect(200);
    await new Promise((r) => setTimeout(r, 200)); // entries are written after the answer
    const after = await prisma.auditEntry.count();
    return () => expect(after - before).toBe(2);
  });

  knownDefect("SEC-09", "an older sign-in code stops working once a newer one was used", async () => {
    const phone = newPhone();
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    await prisma.otpCode.updateMany({ where: { phone }, data: { createdAt: new Date(Date.now() - 61_000) } });
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(200);
    const again = await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" });
    return () => expect(again.status).toBe(400);
  });

  knownDefect("SEC-10", "guesses sent at the same time count towards the five tries", async () => {
    // Reading the code takes a moment, so that the guesses really overlap on any machine.
    const codes = app.get(PrismaService).otpCode;
    const read = codes.findFirst.bind(codes);
    const phone = newPhone();
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    Object.assign(codes, {
      findFirst: async (args: Parameters<typeof read>[0]) => {
        const otp = await read(args);
        await new Promise((r) => setTimeout(r, 300));
        return otp;
      },
    });
    const answers = await Promise.all(Array.from({ length: 10 }, (_, i) => http().post("/v1/auth/otp/verify").send({ phone, code: String(2000 + i) })));
    Object.assign(codes, { findFirst: read });
    const checked = answers.filter((r) => r.body.code === "otp_invalid").length;
    return () => expect(checked).toBeLessThanOrEqual(5);
  });

  knownDefect("SEC-11", "a venue owner adding staff does not rename or convert somebody else's account", async () => {
    const stranger = await login(app, newPhone());
    await stranger.patch("/v1/me", { name: "Real Name" }).expect(200);
    const { phone } = await prisma.user.findUniqueOrThrow({ where: { id: stranger.user.id } });
    const s = await store("platan");
    await owner.post(`/v1/partner/stores/${s.id}/staff`, { phone, name: "Prank", role: "cashier" });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: stranger.user.id } });
    return () => expect(after.name).toBe("Real Name");
  });
});

describe("money", () => {
  it("PAY-01: the same venue payout sent twice at once is recorded once", async () => {
    const { order, store: s } = await placeOrder("platan");
    await deliverPlatform(order.id);
    const owed = (await owner.get(`/v1/partner/stores/${s.id}/balance`).expect(200)).body.USD as number;
    expect(owed).toBeGreaterThan(0);
    const pay = () => admin.post(`/v1/admin/stores/${s.id}/settlements`, { direction: "to_store", amount: owed, currency: "USD" });
    // The balance takes a moment to read, so that the payments really overlap on any machine.
    const cash = app.get(CashService);
    const read = cash.storeBalance.bind(cash);
    const slow = vi.spyOn(cash, "storeBalance").mockImplementation(async (id, db) => {
      const balance = await read(id, db);
      await new Promise((r) => setTimeout(r, 300));
      return balance;
    });
    const answers = await Promise.all([pay(), pay(), pay(), pay()]);
    slow.mockRestore();
    const left = (await owner.get(`/v1/partner/stores/${s.id}/balance`).expect(200)).body.USD as number;
    await prisma.ledgerEntry.deleteMany({ where: { reason: "payout_paid" } });
    expect(answers.map((r) => r.status).sort()).toEqual([201, 400, 400, 400]);
    expect(left).toBe(0);
  });

  it("PAY-02: an approved courier in a city with small-value currency is offered an ordinary cash order", async () => {
    // A Kabul-like city: 100 minor units are one afghani, and lunch costs a few hundred.
    await admin.post("/v1/admin/cities", {
      id: "kabul", name: { ru: "Кабул", en: "Kabul" }, currency: "AFN", timezone: "Asia/Kabul", phoneCode: "+93", lat: 34.5553, lng: 69.2075,
      tariff: { baseDeliveryFee: 5000, includedKm: 2, perKmFee: 1000, freeDeliveryFrom: 0, serviceFee: 1000, courierBasePay: 6000, courierPerKm: 500 },
    }).expect(201);
    const s = await store("karimbek");
    await prisma.store.update({ where: { id: s.id }, data: { cityId: "kabul", lat: 34.5553, lng: 69.2075, minOrder: 0 } });
    await prisma.menuItem.update({ where: { id: s.items[0]!.id }, data: { price: 35_000 } }); // 350 AFN, about $5
    const applicant = await login(app, newPhone());
    await applicant.post("/v1/me/courier-application", { name: "Karim", vehicle: "bike", cityId: "kabul" }).expect(200);
    for (const kind of ["id_card", "selfie"] as const)
      await prisma.courierDocument.create({ data: { courierId: applicant.user.id, kind, file: `${kind}.jpg`, status: "approved" } });
    await admin.patch(`/v1/admin/couriers/${applicant.user.id}`, { status: "active" }).expect(200);
    await applicant.post("/v1/courier/online", { online: true }).expect(200);
    const customer = await login(app, newPhone());
    const res = await customer.post("/v1/orders", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 1 }], address: { ...ADDRESS, lat: 34.556, lng: 69.21 } }).expect(201);
    await admin.post(`/v1/partner/orders/${res.body.id}/accept`).expect(200);
    await app.get(DispatchService).tick();
    const offers = await applicant.get("/v1/courier/offers").expect(200);
    await admin.post(`/v1/admin/orders/${res.body.id}/cancel`, { reason: "test" }).expect(200);
    expect(offers.body.map((o: { id: string }) => o.id)).toEqual([res.body.id]);
    // Their limit is the currency's usual one, then the city's once it has one, then their own.
    const limit = async () => (await applicant.get("/v1/courier/me").expect(200)).body.cashLimit;
    expect(await limit()).toBe(CURRENCIES.AFN.courierCashLimit);
    await admin.patch("/v1/admin/cities/kabul", { courierCashLimit: 500_000 }).expect(200);
    expect(await limit()).toBe(500_000);
    await admin.patch(`/v1/admin/couriers/${applicant.user.id}`, { cashLimit: 40_000 }).expect(200);
    expect(await limit()).toBe(40_000);
    const listed = (await admin.get("/v1/admin/couriers").expect(200)).body.find((c: { userId: string }) => c.userId === applicant.user.id);
    expect(listed).toMatchObject({ cashLimit: 40_000, ownCashLimit: 40_000 });
    await admin.patch(`/v1/admin/couriers/${applicant.user.id}`, { cashLimit: null }).expect(200);
    expect(await limit()).toBe(500_000);
  });

  it("PAY-03: a venue's discount shown in the menu is the discount the customer gets", async () => {
    await prisma.store.update({ where: { slug: "platan" }, data: { discountPercent: 15 } });
    type Page = { id: string; discountPercent: number; categories: { items: { id: string; price: number; oldPrice: number | null }[] }[] };
    const page = (await http().get("/v1/stores/platan").expect(200)).body as Page;
    expect(page.discountPercent).toBe(15);
    const s = await store("platan");
    const item = s.items[0]!;
    const shown = page.categories.flatMap((c) => c.items).find((i) => i.id === item.id)!;
    expect(shown).toMatchObject({ oldPrice: item.price, price: Math.round(item.price * 0.85) });
    // Paid by the customer as the menu says, and the venue's commission is on what it sold for.
    const { order } = await placeOrder("platan", { items: [{ menuItemId: item.id, quantity: 2 }] });
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true, store: { select: { partner: { select: { commissionPercent: true } } } } } });
    expect(saved).toMatchObject({ subtotal: shown.price * 2, discount: 0, items: [{ unitPrice: shown.price }] });
    await deliverPlatform(order.id);
    const fees = await prisma.ledgerEntry.findMany({ where: { orderId: order.id, toParty: "store" } });
    expect(fees.reduce((a, e) => a + e.amount, 0)).toBe(saved.subtotal - Math.round((saved.subtotal * saved.store.partner.commissionPercent) / 100));
    // The venue's own editor keeps the full price.
    const menu = (await owner.get(`/v1/partner/stores/${s.id}/menu`).expect(200)).body as { items: { id: string; price: number }[] }[];
    expect(menu.flatMap((c) => c.items).find((i) => i.id === item.id)!.price).toBe(item.price);
    // A venue without a discount crosses nothing out.
    const plain = (await http().get("/v1/stores/kyzyl").expect(200)).body as Page;
    expect(plain.categories.flatMap((c) => c.items).filter((i) => i.oldPrice != null)).toEqual([]);
    await prisma.store.update({ where: { slug: "platan" }, data: { discountPercent: 0 } });
  });

  knownDefect("PAY-04", "a percent promo code created without a cap gives its percent", async () => {
    await admin.post("/v1/admin/promos", { code: "NOCAP20", title: { ru: "−20%", en: "−20%" }, kind: "percent", percent: 20 }).expect(201);
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const q = await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "NOCAP20" }).expect(200);
    return () => expect(q.body.discount).toBe(Math.round(q.body.subtotal * 0.2));
  });

  knownDefect("PAY-05", "a venue that delivers itself is still paid the delivery fee under a Zarify free-delivery code", async () => {
    // Below the free-delivery threshold, so there is a fee to waive.
    const s = await store("kyzyl");
    const cheap = s.items.find((i) => i.price < 2000)!;
    const quantity = Math.max(1, Math.ceil(s.minOrder / cheap.price));
    const plain = await placeOrder("kyzyl", { items: [{ menuItemId: cheap.id, quantity }] });
    expect(plain.order.deliveryFee).toBeGreaterThan(0);
    const promo = await placeOrder("kyzyl", { items: [{ menuItemId: cheap.id, quantity }], promoCode: "DOSTAVKA" });
    const share = async (id: string) => {
      await deliverOwn(id);
      const rows = await prisma.ledgerEntry.findMany({ where: { orderId: id } });
      const sum = (r: string) => rows.filter((e) => e.reason === r).reduce((a, e) => a + e.amount, 0);
      // What the venue keeps: the cash its courier hands in, less what it owes Zarify, plus what Zarify owes it.
      return sum("cash_collected") + rows.filter((e) => e.fromParty === "platform" && e.toParty === "store").reduce((a, e) => a + e.amount, 0) - rows.filter((e) => e.fromParty === "store").reduce((a, e) => a + e.amount, 0);
    };
    const [normal, withPromo] = [await share(plain.order.id), await share(promo.order.id)];
    return () => expect(withPromo).toBe(normal);
  });

  knownDefect("PAY-06", "a customer uses a first-order promo code once", async () => {
    const customer = await login(app, newPhone());
    const a = await placeOrder("platan", { promoCode: "ZARIFY10" }, customer);
    await deliverPlatform(a.order.id);
    const s = await store("platan");
    const again = await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "ZARIFY10" });
    return () => expect(again.status).toBe(400);
  });

  knownDefect("PAY-07", "a courier of one city is not given an order in another currency", async () => {
    const s = await store("karimbek"); // moved to Kabul above
    expect(s.cityId).toBe("kabul");
    const customer = await login(app, newPhone());
    const res = await customer.post("/v1/orders", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 1 }], address: { ...ADDRESS, lat: 34.556, lng: 69.21 } }).expect(201);
    await admin.post(`/v1/partner/orders/${res.body.id}/accept`).expect(200);
    const given = await admin.post(`/v1/admin/orders/${res.body.id}/assign`, { courierId: rider.user.id });
    await admin.post(`/v1/admin/orders/${res.body.id}/cancel`, { reason: "test" }).expect(200);
    return () => expect(given.status).toBe(400);
  });
});

describe("orders and dispatch", () => {
  it("ORD-01: the customer is told when the venue rejects the order", async () => {
    const { order, customer } = await placeOrder("platan");
    await owner.post(`/v1/partner/orders/${order.id}/reject`, { reason: "Busy" }).expect(200);
    await vi.waitFor(() => expect(kinds(customer.user.id)).toEqual(["order_rejected"]));
  });

  it("ORD-01: the customer is told when the order could not be handed over", async () => {
    const { order, customer } = await placeOrder("platan");
    await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: rider.user.id }).expect(200);
    await owner.post(`/v1/partner/orders/${order.id}/ready`).expect(200);
    await rider.post(`/v1/courier/orders/${order.id}/pickup`).expect(200);
    await rider.post(`/v1/courier/orders/${order.id}/fail`, { reason: "no_answer" }).expect(200);
    await vi.waitFor(() => expect(kinds(customer.user.id)).toContain("order_failed"));
  });

  it("ORD-02: a venue can give its order to another of its couriers", async () => {
    const s = await store("kyzyl");
    const phone = newPhone();
    await admin.post("/v1/admin/couriers", { phone, name: "Second", kind: "store", storeId: s.id, cashLimit: 10_000_000 }).expect(201);
    const theirs = await login(app, phone);
    const second = theirs.user;
    await Promise.all([withPhone(theirs), withPhone(ownRider)]);
    const { order } = await placeOrder("kyzyl");
    await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await owner.post(`/v1/partner/orders/${order.id}/assign`, { courierId: ownRider.user.id }).expect(200);
    await prisma.order.update({ where: { id: order.id }, data: { courierArrivedAt: new Date() } });
    const res = await owner.post(`/v1/partner/orders/${order.id}/assign`, { courierId: second.id });
    const moved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    await vi.waitFor(() => {
      expect(kinds(ownRider.user.id)).toEqual(["courier_assigned", "courier_unassigned"]);
      expect(kinds(second.id)).toEqual(["courier_assigned"]);
    });
    // Too late once it is on its way.
    await owner.post(`/v1/partner/orders/${order.id}/ready`).expect(200);
    await theirs.post(`/v1/courier/orders/${order.id}/pickup`).expect(200);
    const late = await owner.post(`/v1/partner/orders/${order.id}/assign`, { courierId: ownRider.user.id });
    await theirs.post(`/v1/courier/orders/${order.id}/fail`, { reason: "test" }).expect(200);
    expect(res.status).toBe(200);
    expect(moved).toMatchObject({ courierId: second.id, courierArrivedAt: null });
    expect(late.body.code).toBe("order_not_assignable");
  });

  knownDefect("ORD-03", "a venue courier given two orders sees both", async () => {
    const a = await placeOrder("kyzyl");
    const b = await placeOrder("kyzyl");
    const got: number[] = [];
    for (const { order } of [a, b]) {
      await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
      got.push((await owner.post(`/v1/partner/orders/${order.id}/assign`, { courierId: ownRider.user.id })).status);
    }
    const me = await ownRider.get("/v1/courier/me").expect(200);
    for (const { order } of [a, b]) await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "test" }).expect(200);
    // Either the second is refused, or the courier's app gets both.
    return () => expect(got[1] === 400 || JSON.stringify(me.body).includes(a.order.id) === JSON.stringify(me.body).includes(b.order.id)).toBe(true);
  });

  knownDefect("ORD-04", "an order thousands of kilometres away is refused", async () => {
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const q = await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: { street: "Tverskaya 1, Moscow", lat: 55.7558, lng: 37.6173 } });
    return () => expect(q.status).toBe(400);
  });

  it("ORD-05: an admin can look an order up by the customer's phone digits", async () => {
    const { customer } = await placeOrder("platan");
    const { phone } = await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } });
    const res = await admin.get(`/v1/admin/orders?q=${phone.slice(1)}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
  });

  knownDefect("ORD-06", "the same order sent twice at once (a double tap or a retry) is placed once", async () => {
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const body = { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS };
    await Promise.all([customer.post("/v1/orders", body), customer.post("/v1/orders", body)]);
    const n = await prisma.order.count({ where: { customerId: customer.user.id } });
    await prisma.order.updateMany({ where: { customerId: customer.user.id }, data: { status: "cancelled" } });
    return () => expect(n).toBe(1);
  });

  knownDefect("ORD-07", "an amount too large to store is refused with a message, not a server error", async () => {
    const s = await store("platan");
    const price = await owner.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { price: 3_000_000_000 });
    const minOrder = await admin.patch(`/v1/admin/stores/${s.id}`, { minOrder: 3_000_000_000 });
    const promo = await admin.post("/v1/admin/promos", { code: "HUGE", title: { ru: "x", en: "x" }, kind: "percent", percent: 5, maxDiscount: 3_000_000_000 });
    return () => expect([price.status, minOrder.status, promo.status]).toEqual([400, 400, 400]);
  });

  knownDefect("ORD-08", "opening hours that overlap after midnight are refused", async () => {
    const s = await store("platan");
    const day = [["18:00", "02:00"], ["20:00", "23:00"]];
    const hours = Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, day]));
    const res = await owner.put(`/v1/partner/stores/${s.id}/hours`, { hours });
    await owner.put(`/v1/partner/stores/${s.id}/hours`, { hours: null }).expect(200);
    return () => expect(res.status).toBe(400);
  });

  knownDefect("ORD-09", "asking for venues without free delivery does not list only those with it", async () => {
    const all = await http().get("/v1/stores").expect(200);
    const off = await http().get("/v1/stores?freeDelivery=false").expect(200);
    return () => expect(off.body.filter((s: { freeDelivery: boolean }) => !s.freeDelivery).length).toBe(all.body.filter((s: { freeDelivery: boolean }) => !s.freeDelivery).length);
  });

  knownDefect("ORD-10", "an order the venue never answers is closed or escalated", async () => {
    const { order, customer } = await placeOrder("platan");
    await prisma.order.update({ where: { id: order.id }, data: { createdAt: new Date(Date.now() - 6 * 3600_000) } });
    await app.get(OrdersService).releaseDue();
    await app.get(DispatchService).tick();
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    const told = pushes(customer.user.id).length;
    await prisma.order.update({ where: { id: order.id }, data: { status: "cancelled" } });
    return () => expect(after.status !== "placed" || told > 0).toBe(true);
  });

  knownDefect("ORD-11", "a popular venue's rating follows its new ratings", async () => {
    const { order, customer, store: s } = await placeOrder("platan");
    await prisma.store.update({ where: { id: s.id }, data: { rating: 4.8, ratingCount: 1888 } });
    const { id: _id, number: _number, address, tariff, route, ...rest } = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    void [_id, _number, address, tariff, route];
    await prisma.order.createMany({ data: Array.from({ length: 200 }, () => ({ ...rest, status: "delivered" as const })) });
    const rated = await prisma.order.findMany({ where: { customerId: customer.user.id, status: "delivered" }, select: { id: true } });
    for (const o of rated) await customer.post(`/v1/orders/${o.id}/rating`, { food: 1 }).expect(201);
    const after = await prisma.store.findUniqueOrThrow({ where: { id: s.id } });
    expect(after.ratingCount).toBe(2088);
    // 200 one-star ratings: (4.8 × 1888 + 200) / 2088 = 4.4
    return () => expect(after.rating).toBeCloseTo(4.4, 1);
  });
});
