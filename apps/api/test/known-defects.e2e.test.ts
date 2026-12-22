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

/**
 * Defects found in the QA pass, by the ids of docs/QA-FINDINGS.md: each fixed one has a test here that keeps it
 * fixed. A new one still open is a `knownDefect` (known-defect.ts), which states the correct behaviour.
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
  const res = await customer.post("/v1/orders", { storeId: s.id, items: [{ menuItemId: item.id, quantity: Math.max(1, Math.ceil(s.minOrder / (item.price * (1 - s.discountPercent / 100)))) }], address: ADDRESS, ...extra });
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
/** The same order handed over by a Shaeen Adolt courier an admin assigned. */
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

  it("SEC-03: adding a courier takes nobody's account away and skips no check", async () => {
    const phone = newPhone();
    const second = await login(app, phone);
    await admin.patch(`/v1/admin/users/${second.user.id}`, { role: "admin" }).expect(200);
    for (const taken of [phone, DEMO.partner]) {
      const res = await admin.post("/v1/admin/couriers", { phone: taken, name: "Typo", cityId: "samarkand" });
      expect([res.status, res.body.code]).toEqual([400, "user_has_other_role"]);
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { phone } })).role).toBe("admin");

    // A new Shaeen Adolt courier waits for their documents, and cannot be let past them.
    const fresh = { phone: newPhone(), name: "Fresh", vehicle: "bike", cityId: "samarkand" };
    expect((await admin.post("/v1/admin/couriers", { ...fresh, status: "active" }).expect(400)).body.code).toBe("courier_documents_missing");
    const { userId, status } = (await admin.post("/v1/admin/couriers", fresh).expect(201)).body;
    expect(status).toBe("pending");
    expect((await admin.patch(`/v1/admin/couriers/${userId}`, { status: "active" }).expect(400)).body.code).toBe("courier_documents_missing");
    // Nor by blocking and unblocking them.
    await admin.patch(`/v1/admin/couriers/${userId}`, { status: "blocked" }).expect(200);
    expect((await admin.patch(`/v1/admin/couriers/${userId}`, { status: "active" }).expect(400)).body.code).toBe("courier_documents_missing");
    await admin.patch(`/v1/admin/couriers/${userId}`, { status: "pending" }).expect(200);
    // Nor by way of a venue: from its courier to Shaeen Adolt's.
    const s = await store("kyzyl");
    const theirs = (await admin.post("/v1/admin/couriers", { phone: newPhone(), name: "Venue's", kind: "store", storeId: s.id }).expect(201)).body;
    expect(theirs.status).toBe("active");
    expect((await admin.patch(`/v1/admin/couriers/${theirs.userId}`, { kind: "platform", storeId: null, cityId: "samarkand" }).expect(400)).body.code).toBe("courier_documents_missing");
    // Saving them again changes only what was sent.
    await admin.post("/v1/admin/couriers", { phone: fresh.phone, name: "Renamed" }).expect(201);
    expect(await prisma.courier.findUniqueOrThrow({ where: { userId }, include: { user: true } })).toMatchObject({ vehicle: "bike", status: "pending", cityId: "samarkand", user: { name: "Renamed" } });
  });

  it("SEC-04: a venue owner cannot turn an admin back into a customer by removing them from staff", async () => {
    const s = await store("platan");
    const phone = newPhone();
    await owner.post(`/v1/partner/stores/${s.id}/staff`, { phone, name: "Promoted", role: "manager" }).expect(201);
    const u = await prisma.user.findUniqueOrThrow({ where: { phone } });
    await admin.patch(`/v1/admin/users/${u.id}`, { role: "admin" }).expect(200);
    await owner.delete(`/v1/partner/stores/${s.id}/staff/${u.id}`).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { phone } })).role).toBe("admin");
    // The same from the admin panel; a plain member of staff becomes a customer again.
    await prisma.storeStaff.create({ data: { userId: u.id, storeId: s.id, role: "manager" } });
    await admin.delete(`/v1/admin/stores/${s.id}/staff/${u.id}`).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { phone } })).role).toBe("admin");
    const cashier = (await owner.post(`/v1/partner/stores/${s.id}/staff`, { phone: newPhone(), name: "Cashier" }).expect(201)).body;
    await owner.delete(`/v1/partner/stores/${s.id}/staff/${cashier.userId}`).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: cashier.userId } })).role).toBe("customer");
  });

  it("SEC-05: the public venue page and a customer's orders leave out internal review notes and the venue's phone", async () => {
    const { order, customer, store: s } = await placeOrder("platan");
    await prisma.store.update({ where: { id: s.id }, data: { verificationNote: "INTERNAL NOTE", phone: "+998900000000" } });
    const page = (await http().get("/v1/stores/platan").expect(200)).body;
    const [one, list] = [(await customer.get(`/v1/orders/${order.id}`).expect(200)).body, (await customer.get("/v1/orders").expect(200)).body];
    const cancelled = (await customer.post(`/v1/orders/${order.id}/cancel`).expect(200)).body;
    const cities = (await http().get("/v1/cities").expect(200)).body;
    await prisma.store.update({ where: { id: s.id }, data: { verificationNote: s.verificationNote, phone: s.phone } });
    expect(page).toMatchObject({ id: s.id, name: s.name, partner: { type: "restaurant" }, city: { id: "samarkand" } });
    for (const venue of [page, order as unknown as { store: object }, one, list[0], cancelled].map((x) => ("store" in x ? x.store : x))) {
      expect(venue.name).toBe(s.name);
      for (const inside of ["verificationNote", "review", "partnerId", "phone", "platformFallback"]) expect(venue).not.toHaveProperty(inside);
    }
    for (const c of [page.city, ...cities]) for (const inside of ["newCustomerCashMax", "noShowsToBlockCash", "courierCashLimit"]) expect(c).not.toHaveProperty(inside);
  });

  it("SEC-06: an order cannot be given to a blocked courier", async () => {
    await rider.post("/v1/courier/online", { online: true }).expect(200);
    const { order } = await placeOrder("platan");
    await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    await admin.patch(`/v1/admin/users/${rider.user.id}`, { blocked: true }).expect(200);
    const res = await admin.post(`/v1/admin/orders/${order.id}/assign`, { courierId: rider.user.id });
    const { online } = await prisma.courier.findUniqueOrThrow({ where: { userId: rider.user.id } });
    const held = await prisma.courierOffer.count({ where: { courierId: rider.user.id, status: "offered" } });
    await admin.patch(`/v1/admin/users/${rider.user.id}`, { blocked: false }).expect(200);
    await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "test" }).expect(200);
    expect([res.status, res.body.code, online, held]).toEqual([400, "courier_not_active", false, 0]);
    // The venue's own the same.
    const own = await placeOrder("kyzyl");
    await owner.post(`/v1/partner/orders/${own.order.id}/accept`).expect(200);
    await admin.patch(`/v1/admin/users/${ownRider.user.id}`, { blocked: true }).expect(200);
    const theirs = await owner.post(`/v1/partner/orders/${own.order.id}/assign`, { courierId: ownRider.user.id });
    await admin.patch(`/v1/admin/users/${ownRider.user.id}`, { blocked: false }).expect(200);
    await admin.post(`/v1/admin/orders/${own.order.id}/cancel`, { reason: "test" }).expect(200);
    expect(theirs.status).toBe(400);
  });

  it("SEC-07: changing a user's role always leaves a working account", async () => {
    const roleOf = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).role;
    const set = (id: string, role: string) => admin.patch(`/v1/admin/users/${id}`, { role });
    const u = await login(app, newPhone());
    // Couriers and venue staff need more than a role: they are added on their own pages.
    for (const role of ["courier", "store_staff"]) await set(u.user.id, role).expect(400);
    expect(await roleOf(u.user.id)).toBe("customer");
    await set(u.user.id, "admin").expect(200);
    await set(u.user.id, "customer").expect(200);
    expect(await roleOf(u.user.id)).toBe("customer");
    // Nor does it take a courier's or a venue's own part of the app away.
    for (const [id, role] of [[rider.user.id, "customer"], [rider.user.id, "admin"], [owner.user.id, "customer"]] as const) {
      const res = await set(id, role);
      expect([res.status, res.body.code]).toEqual([400, "user_has_other_role"]);
    }
    await rider.get("/v1/courier/me").expect(200);
    // An admin who is on a venue's staff goes back to that.
    const s = await store("platan");
    const { userId } = (await owner.post(`/v1/partner/stores/${s.id}/staff`, { phone: newPhone(), name: "Up and down", role: "manager" }).expect(201)).body;
    await set(userId, "admin").expect(200);
    await set(userId, "customer").expect(200);
    expect(await roleOf(userId)).toBe("store_staff");
    await owner.delete(`/v1/partner/stores/${s.id}/staff/${userId}`).expect(200);
    await set("nobody", "admin").expect(404);
  });

  it("SEC-08: the audit log records support assignments and changes admins make to a venue or an order", async () => {
    const customer = await login(app, newPhone());
    await customer.post("/v1/me/support", { body: "help" }).expect(201);
    const thread = await prisma.chatThread.findFirstOrThrow({ where: { userId: customer.user.id } });
    const s = await store("platan");
    const { order } = await placeOrder("platan");
    const since = new Date();
    await admin.patch(`/v1/admin/support/${thread.id}`, { assigneeId: admin.user.id }).expect(200);
    await admin.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { price: s.items[0]!.price }).expect(200);
    await admin.post(`/v1/orders/${order.id}/cancel`, { reason: "asked by phone" }).expect(200);
    // Not what an admin does for themselves, nor a venue's own changes, nor what was refused.
    await admin.post("/v1/me/addresses", ADDRESS).expect(201);
    await owner.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { price: s.items[0]!.price }).expect(200);
    await admin.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { price: -1 }).expect(400);
    await new Promise((r) => setTimeout(r, 200)); // entries are written after the answer
    const log = await prisma.auditEntry.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: "asc" } });
    expect(log.map((e) => [e.action, e.entityId, e.actorId])).toEqual([
      ["PATCH /admin/support/:threadId", thread.id, admin.user.id],
      ["PUT /partner/stores/:storeId/items/:id", s.id, admin.user.id],
      ["POST /orders/:id/cancel", order.id, admin.user.id],
    ]);
  });

  it("UI-07: asked for a code too soon, the API says how many seconds are left", async () => {
    const phone = newPhone();
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    await prisma.otpCode.updateMany({ where: { phone }, data: { createdAt: new Date(Date.now() - 20_000) } });
    const { body } = await http().post("/v1/auth/otp/request").send({ phone }).expect(429);
    expect(body.code).toBe("otp_too_soon");
    expect(body.resendAfterSec).toBeGreaterThan(30);
    expect(body.resendAfterSec).toBeLessThanOrEqual(40);
  });

  it("SEC-09: an older sign-in code stops working once a newer one was used", async () => {
    const phone = newPhone();
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    await prisma.otpCode.updateMany({ where: { phone }, data: { createdAt: new Date(Date.now() - 61_000) } });
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(200);
    const again = await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" });
    expect(again.status).toBe(400);
  });

  it("SEC-10: guesses sent at the same time count towards the five tries", async () => {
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
    expect(checked).toBe(5);
    // The right code is too late now.
    expect((await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(400)).body.code).toBe("otp_expired");
  });

  it("SEC-11: somebody with an account joins a venue's staff only by accepting, and keeps their name", async () => {
    const stranger = await login(app, newPhone());
    await stranger.patch("/v1/me", { name: "Real Name" }).expect(200);
    const { phone } = await prisma.user.findUniqueOrThrow({ where: { id: stranger.user.id } });
    const s = await store("platan");
    const base = `/v1/partner/stores/${s.id}`;
    const account = () => prisma.user.findUniqueOrThrow({ where: { id: stranger.user.id }, include: { staff: true } });
    await withPhone(stranger);
    const invite = () => owner.post(`${base}/staff`, { phone, name: "Prank", role: "cashier" }).expect(201);
    expect((await invite()).body).toMatchObject({ invited: true, role: "cashier" });
    expect(await account()).toMatchObject({ name: "Real Name", role: "customer", staff: [] });
    await vi.waitFor(() => expect(kinds(stranger.user.id)).toEqual(["staff_invite"]));
    expect((await owner.get(`${base}/staff-invites`).expect(200)).body).toMatchObject([{ userId: stranger.user.id, role: "cashier", user: { phone } }]);
    // Declined, or withdrawn by the owner: nothing to accept any more.
    await stranger.delete(`/v1/me/staff-invites/${s.id}`).expect(200);
    await stranger.post(`/v1/me/staff-invites/${s.id}/accept`).expect(404);
    await invite();
    await owner.delete(`${base}/staff-invites/${stranger.user.id}`).expect(200);
    expect((await stranger.get("/v1/me/staff-invites").expect(200)).body).toEqual([]);
    expect(await account()).toMatchObject({ role: "customer", staff: [] });
    // Accepted.
    await invite();
    expect((await stranger.get("/v1/me/staff-invites").expect(200)).body).toMatchObject([{ storeId: s.id, role: "cashier", store: { name: s.name } }]);
    expect((await stranger.post(`/v1/me/staff-invites/${s.id}/accept`).expect(200)).body).toMatchObject({ name: "Real Name", role: "store_staff" });
    await stranger.get(`${base}/orders`).expect(200);
    expect(await account()).toMatchObject({ staff: [{ storeId: s.id, role: "cashier" }] });
    expect((await owner.get(`${base}/staff-invites`).expect(200)).body).toEqual([]);
    // Adding them again only changes what they do here.
    expect((await owner.post(`${base}/staff`, { phone, role: "manager" }).expect(201)).body).toMatchObject({ role: "manager" });
    await owner.delete(`${base}/staff/${stranger.user.id}`).expect(200);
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

  it("PAY-04: a percent promo code created without a cap gives its percent", async () => {
    await admin.post("/v1/admin/promos", { code: "NOCAP20", title: { ru: "−20%", en: "−20%" }, kind: "percent", percent: 20 }).expect(201);
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const q = await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "NOCAP20" }).expect(200);
    expect(q.body.discount).toBe(Math.round(q.body.subtotal * 0.2));
  });

  it("PAY-05: a venue that delivers itself is still paid the delivery fee under a Shaeen Adolt free-delivery code", async () => {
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
      // What the venue keeps: the cash its courier hands in, less what it owes Shaeen Adolt, plus what Shaeen Adolt owes it.
      return sum("cash_collected") + rows.filter((e) => e.fromParty === "platform" && e.toParty === "store").reduce((a, e) => a + e.amount, 0) - rows.filter((e) => e.fromParty === "store").reduce((a, e) => a + e.amount, 0);
    };
    const [normal, withPromo] = [await share(plain.order.id), await share(promo.order.id)];
    expect(withPromo).toBe(normal);
    // A big order is delivered free anyway: the code waives nothing, and nothing is owed for it.
    const big = await placeOrder("kyzyl", { items: [{ menuItemId: cheap.id, quantity: Math.ceil(3000 / cheap.price) }], promoCode: "DOSTAVKA" });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: big.order.id } })).waivedDeliveryFee).toBe(0);
  });

  it("PAY-06: a customer uses a first-order promo code once", async () => {
    const customer = await login(app, newPhone());
    const a = await placeOrder("platan", { promoCode: "SHAEEN10" }, customer);
    await deliverPlatform(a.order.id);
    const s = await store("platan");
    const again = await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "SHAEEN10" });
    expect([again.status, again.body.code]).toEqual([400, "promo_first_order"]);

    // Two at once are not both the first; one that came to nothing does not count.
    const other = await login(app, newPhone());
    const body = { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "SHAEEN10" };
    const both = await Promise.all([other.post("/v1/orders", body), other.post("/v1/orders", body)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 400]);
    await other.post(`/v1/orders/${both.find((r) => r.status === 201)!.body.id}/cancel`).expect(200);
    await other.post("/v1/orders/quote", body).expect(200);
  });

  it("PAY-06: a promo code works as many times per customer as the admin set", async () => {
    await admin.post("/v1/admin/promos", { code: "TWICE", title: { ru: "−5%", en: "−5%" }, kind: "percent", percent: 5, perCustomer: 2 }).expect(201);
    const customer = await login(app, newPhone());
    await placeOrder("platan", { promoCode: "TWICE" }, customer);
    await placeOrder("platan", { promoCode: "TWICE" }, customer);
    const s = await store("platan");
    const quote = (by: Session) => by.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "TWICE" });
    expect((await quote(customer).expect(400)).body.code).toBe("promo_used_up");
    await quote(await login(app, newPhone())).expect(200);
    await admin.patch("/v1/admin/promos/TWICE", { perCustomer: 0 }).expect(200);
    await quote(customer).expect(200);
  });

  it("UI-04: only promo codes that work for the customer are suggested", async () => {
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const codes = async () => ((await customer.get(`/v1/orders/promos?storeId=${s.id}`).expect(200)).body as { code: string }[]).map((p) => p.code);
    const friday = new Date().toLocaleDateString("en-US", { timeZone: "Asia/Samarkand", weekday: "short" }) === "Fri";
    expect(await codes()).toEqual(["DOSTAVKA", ...(friday ? ["JUMA15"] : []), "SHAEEN10"]);
    await placeOrder("platan", {}, customer);
    await admin.patch("/v1/admin/promos/DOSTAVKA", { active: false }).expect(200);
    expect(await codes()).toEqual(friday ? ["JUMA15"] : []);
    // The home screen advertises what is on, and never a code the admin keeps to themselves.
    const home = (await http().get("/v1/promos").expect(200)).body.map((p: { code: string }) => p.code);
    await admin.patch("/v1/admin/promos/DOSTAVKA", { active: true }).expect(200);
    expect(home).toEqual(["JUMA15", "SHAEEN10"]);
  });

  it("PAY-07: a courier's cash is counted, and handed in, one currency at a time", async () => {
    // A venue abroad and a delivery there by a courier with no city of their own (an older account).
    const { userId } = await prisma.courier.create({ data: { userId: (await login(app, newPhone())).user.id, status: "active", cashLimit: 10_000_000 } });
    const collect = async (slug: string, address: object) => {
      const { order } = await placeOrder(slug, { address });
      await prisma.ledgerEntry.create({ data: { orderId: order.id, currency: (await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).currency, fromParty: "courier", fromId: userId, toParty: "platform", amount: order.total, reason: "cash_collected" } });
      await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "test" }).expect(200);
      return order.total;
    };
    const usd = await collect("platan", ADDRESS);
    const afn = await collect("karimbek", { ...ADDRESS, lat: 34.556, lng: 69.21 });
    const cash = app.get(CashService);
    expect([await cash.cashOnHand(userId, "USD"), await cash.cashOnHand(userId, "AFN")]).toEqual([usd, afn]);
    for (const [currency, amount] of [["USD", usd], ["AFN", afn]]) {
      expect((await admin.get(`/v1/admin/couriers/${userId}/cash`).expect(200)).body).toMatchObject({ currency, amount });
      expect((await admin.post(`/v1/admin/couriers/${userId}/hand-in`, { amount }).expect(201)).body).toMatchObject({ currency, amount });
    }
    await admin.post(`/v1/admin/couriers/${userId}/hand-in`, { amount: 1 }).expect(400);
  });

  it("PAY-07: a courier of one city is not given an order in another currency", async () => {
    const s = await store("karimbek"); // moved to Kabul above
    expect(s.cityId).toBe("kabul");
    const customer = await login(app, newPhone());
    const res = await customer.post("/v1/orders", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 1 }], address: { ...ADDRESS, lat: 34.556, lng: 69.21 } }).expect(201);
    await admin.post(`/v1/partner/orders/${res.body.id}/accept`).expect(200);
    const given = await admin.post(`/v1/admin/orders/${res.body.id}/assign`, { courierId: rider.user.id });
    await admin.post(`/v1/admin/orders/${res.body.id}/cancel`, { reason: "test" }).expect(200);
    expect([given.status, given.body.code]).toEqual([400, "courier_other_city"]);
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

  it("ORD-03: a venue courier given two orders sees both", async () => {
    const a = await placeOrder("kyzyl");
    const b = await placeOrder("kyzyl");
    const got: number[] = [];
    for (const { order } of [a, b]) {
      await owner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
      got.push((await owner.post(`/v1/partner/orders/${order.id}/assign`, { courierId: ownRider.user.id })).status);
    }
    const me = await ownRider.get("/v1/courier/me").expect(200);
    for (const { order } of [a, b]) await admin.post(`/v1/admin/orders/${order.id}/cancel`, { reason: "test" }).expect(200);
    expect(got).toEqual([200, 200]);
    expect(me.body.activeOrders.map((o: { id: string }) => o.id)).toEqual([a.order.id, b.order.id]);
    expect(me.body.activeOrder.id).toBe(a.order.id); // for app versions that show one
  });

  it("ORD-04: an address farther than the city's limit is refused", async () => {
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const q = await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: { street: "Tverskaya 1, Moscow", lat: 55.7558, lng: 37.6173 } });
    expect([q.status, q.body.code]).toEqual([400, "out_of_delivery_zone"]);
    // About 11 km north of the venue: within the usual 15 km, too far once the admin lowers it.
    const far = { street: "Far 1", lat: s.lat + 0.1, lng: s.lng };
    const quote = () => customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: far });
    const delivers = async () => [
      (await http().get(`/v1/stores/platan?lat=${far.lat}&lng=${far.lng}`).expect(200)).body.delivers,
      (await http().get(`/v1/stores?lat=${far.lat}&lng=${far.lng}`).expect(200)).body.find((x: { id: string }) => x.id === s.id).delivers,
    ];
    await quote().expect(200);
    expect(await delivers()).toEqual([true, true]);
    await admin.patch("/v1/admin/cities/samarkand", { maxDeliveryKm: 10 }).expect(200);
    expect((await quote()).body.code).toBe("out_of_delivery_zone");
    expect(await delivers()).toEqual([false, false]);
    // Collecting it is still possible.
    await customer.post("/v1/orders/quote", { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], fulfillment: "pickup" }).expect(200);
    await admin.patch("/v1/admin/cities/samarkand", { maxDeliveryKm: 15 }).expect(200);
  });

  it("ORD-05: an admin can look an order up by the customer's phone digits", async () => {
    const { customer } = await placeOrder("platan");
    const { phone } = await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } });
    const res = await admin.get(`/v1/admin/orders?q=${phone.slice(1)}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
  });

  it("ORD-06: the same order sent twice at once (a double tap or a retry) is placed once", async () => {
    const s = await store("platan");
    const customer = await login(app, newPhone());
    const body = { storeId: s.id, items: [{ menuItemId: s.items[0]!.id, quantity: 2 }], address: ADDRESS, promoCode: "SHAEEN10", key: "checkout-1" };
    const answers = await Promise.all([1, 2, 3].map(() => customer.post("/v1/orders", body)));
    // A retry later, even once the venue has closed, still finds it.
    await prisma.store.update({ where: { id: s.id }, data: { isOpen: false } });
    answers.push(await customer.post("/v1/orders", body));
    await prisma.store.update({ where: { id: s.id }, data: { isOpen: true } });
    expect(answers.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(answers.map((r) => r.body.id)).size).toBe(1);
    expect(await prisma.order.count({ where: { customerId: customer.user.id } })).toBe(1);
    // Another checkout is another order, and keys of different customers do not meet.
    await customer.post("/v1/orders", { ...body, promoCode: undefined, key: "checkout-2" }).expect(201);
    const other = await (await login(app, newPhone())).post("/v1/orders", body).expect(201);
    expect(other.body.id).not.toBe(answers[0]!.body.id);
    await prisma.order.updateMany({ where: { customerId: customer.user.id }, data: { status: "cancelled" } });
  });

  it("ORD-07: an amount too large to store is refused with a message, not a server error", async () => {
    const s = await store("platan");
    const price = await owner.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { price: 3_000_000_000 });
    const minOrder = await admin.patch(`/v1/admin/stores/${s.id}`, { minOrder: 3_000_000_000 });
    const promo = await admin.post("/v1/admin/promos", { code: "HUGE", title: { ru: "x", en: "x" }, kind: "percent", percent: 5, maxDiscount: 3_000_000_000 });
    const card = await admin.patch(`/v1/admin/stores/${s.id}/profile`, { minOrder: 3_000_000_000 });
    const place = await owner.put(`/v1/partner/stores/${s.id}/items/${s.items[0]!.id}`, { sort: 3_000_000_000 });
    expect([price, minOrder, promo, card, place].map((r) => [r.status, r.body.code])).toEqual(Array(5).fill([400, "validation_error"]));
    // Nor can allowed prices add up to more than an order can hold.
    const item = s.items[0]!;
    const customer = await login(app, newPhone());
    await withPhone(customer);
    await prisma.menuItem.update({ where: { id: item.id }, data: { price: 1_000_000_000 } });
    const order = (quantity: number, path = "") => customer.post(`/v1/orders${path}`, { storeId: s.id, items: [{ menuItemId: item.id, quantity }], address: ADDRESS });
    const [quoted, placed, one] = [await order(3, "/quote"), await order(3), await order(1, "/quote")];
    await prisma.menuItem.update({ where: { id: item.id }, data: { price: item.price } });
    expect([quoted, placed].map((r) => [r.status, r.body.code])).toEqual(Array(2).fill([400, "order_too_large"]));
    expect(one.status).toBe(200);
  });

  it("ORD-08: opening hours that overlap after midnight are refused", async () => {
    const s = await store("platan");
    const save = (day: string[][]) => owner.put(`/v1/partner/stores/${s.id}/hours`, { hours: Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, day])) });
    const answers = [await save([["18:00", "02:00"], ["20:00", "23:00"]]), await save([["01:00", "03:00"], ["18:00", "02:00"]]), await save([["09:00", "14:00"], ["18:00", "02:00"]])];
    await owner.put(`/v1/partner/stores/${s.id}/hours`, { hours: null }).expect(200);
    expect(answers.map((r) => r.body.code ?? r.status)).toEqual(["hours_overlap", "hours_overlap", 200]);
  });

  it("ORD-09: asking for venues without free delivery does not list only those with it", async () => {
    const all = await http().get("/v1/stores").expect(200);
    const off = await http().get("/v1/stores?freeDelivery=false").expect(200);
    expect(off.body.length).toBe(all.body.length);
    const on = (await http().get("/v1/stores?freeDelivery=true").expect(200)).body as { freeDelivery: boolean }[];
    expect(on.length).toBe(all.body.filter((s: { freeDelivery: boolean }) => s.freeDelivery).length);
    await http().get("/v1/stores?freeDelivery=maybe").expect(400);
  });

  it("ORD-10: an order the venue does not answer: a reminder, then the admins, then it is cancelled", async () => {
    await prisma.order.updateMany({ where: { status: "placed" }, data: { status: "cancelled" } });
    await Promise.all([withPhone(owner), withPhone(admin)]);
    const { order, customer } = await placeOrder("platan");
    const answered = await placeOrder("platan");
    await owner.post(`/v1/partner/orders/${answered.order.id}/accept`).expect(200);
    const about = (userId: string) => pushes(userId).filter((m) => (m.title + m.body).includes(String(order.number))).map((m) => m.data.kind);
    const at = (min: number) => app.get(OrdersService).chaseUnanswered(new Date(Date.now() + min * 60_000));
    const now = () => prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { events: { orderBy: { createdAt: "asc" } } } });
    await vi.waitFor(() => expect(about(owner.user.id)).toEqual(["store_new_order"]));
    await at(2);
    expect((await now()).unanswered).toBe(0);
    // Each step once, however often and on however many servers the clock ticks.
    await Promise.all([at(4), at(4), at(5)]);
    await vi.waitFor(() => expect(about(owner.user.id)).toEqual(["store_new_order", "store_order_waiting"]));
    expect(about(admin.user.id)).toEqual([]);
    await Promise.all([at(8), at(8), at(14)]);
    await vi.waitFor(() => expect(about(admin.user.id)).toEqual(["admin_order_unanswered"]));
    expect((await admin.get("/v1/admin/summary").expect(200)).body.unanswered).toBe(1);
    expect((await now()).status).toBe("placed");
    await Promise.all([at(15), at(16)]);
    expect(await now()).toMatchObject({ status: "cancelled", cancelCode: "unanswered", events: [{ to: "placed" }, { to: "cancelled", actor: "system", actorUserId: null }] });
    await vi.waitFor(() => {
      expect(about(customer.user.id)).toEqual(["order_unanswered"]);
      expect(about(owner.user.id)).toEqual(["store_new_order", "store_order_waiting", "order_cancelled"]);
    });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: answered.order.id } })).status).toBe("cooking");
  });

  it("ORD-10: an order for later is waited for from when the venue gets it", async () => {
    const { order } = await placeOrder("platan", { scheduledFor: new Date(Date.now() + 6 * 3600_000).toISOString() });
    const orders = app.get(OrdersService);
    const now = () => prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    await orders.chaseUnanswered(new Date(Date.now() + 3600_000));
    expect(await now()).toMatchObject({ status: "placed", unanswered: 0, venueAt: null });
    const released = new Date((await now()).releaseAt!.getTime() + 1000);
    await orders.releaseDue(released);
    await orders.chaseUnanswered(new Date(released.getTime() + 2 * 60_000));
    expect(await now()).toMatchObject({ status: "placed", unanswered: 0, venueAt: released });
    await orders.chaseUnanswered(new Date(released.getTime() + 15 * 60_000));
    expect((await now()).status).toBe("cancelled");
  });

  it("UI-09: the reason an order was closed comes with a code the app can translate", async () => {
    const reject = async (body: object) => {
      const { order, customer } = await placeOrder("platan");
      const res = await owner.post(`/v1/partner/orders/${order.id}/reject`, body);
      return res.status === 200 ? (await customer.get(`/v1/orders/${order.id}`).expect(200)).body : res.status;
    };
    expect(await reject({ reason: "Закончились продукты", code: "noItems" })).toMatchObject({ status: "rejected", cancelReason: "Закончились продукты", cancelCode: "noItems" });
    expect(await reject({ reason: "No gas today" })).toMatchObject({ cancelReason: "No gas today", cancelCode: null });
    expect(await reject({ reason: "x", code: "unanswered" })).toBe(400); // the server's own
  });

  it("ORD-11: a popular venue's rating follows its new ratings", async () => {
    const { order, customer, store: s } = await placeOrder("platan");
    await prisma.store.update({ where: { id: s.id }, data: { rating: 4.8, ratingCount: 1888 } });
    const { id: _id, number: _number, address, tariff, route, clientKey: _key, ...rest } = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    void [_id, _number, address, tariff, route, _key];
    await prisma.order.createMany({ data: Array.from({ length: 200 }, () => ({ ...rest, status: "delivered" as const })) });
    const rated = await prisma.order.findMany({ where: { customerId: customer.user.id, status: "delivered" }, select: { id: true } });
    // Some of them at the same moment: every one counts.
    for (let i = 0; i < rated.length; i += 5) await Promise.all(rated.slice(i, i + 5).map((o) => customer.post(`/v1/orders/${o.id}/rating`, { food: 1 }).expect(201)));
    const after = await prisma.store.findUniqueOrThrow({ where: { id: s.id } });
    expect(after.ratingCount).toBe(2088);
    // 200 one-star ratings: (4.8 × 1888 + 200) / 2088 = 4.4
    expect(after.rating).toBeCloseTo((4.8 * 1888 + 200) / 2088, 6);
    // Shown with one decimal.
    expect((await http().get("/v1/stores/platan").expect(200)).body.rating).toBe(4.4);
    expect((await http().get("/v1/stores").expect(200)).body.find((x: { id: string }) => x.id === s.id).rating).toBe(4.4);
  });
});
