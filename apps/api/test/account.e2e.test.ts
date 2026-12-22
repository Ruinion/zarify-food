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

describe("deleting an account", () => {
  it("waits for running orders, then removes the customer's personal data and keeps the order", async () => {
    const phone = "+998901230001";
    const customer = await login(app, phone);
    await customer.patch("/v1/me", { name: "Dilnoza" }).expect(200);
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: "platan" }, include: { items: true } });
    await customer.post("/v1/me/addresses", { ...ADDRESS, label: "Home" }).expect(201);
    await customer.put(`/v1/me/favorites/${store.id}`).expect(200);
    await prisma.pushToken.create({ data: { token: "ExponentPushToken[account-test]", userId: customer.user.id, platform: "android" } });
    const thread = await prisma.chatThread.create({ data: { kind: "support", userId: customer.user.id } });
    await prisma.chatMessage.create({ data: { threadId: thread.id, senderId: customer.user.id, side: "customer", body: "Hello" } });
    await prisma.staffInvite.create({ data: { userId: customer.user.id, storeId: store.id } });
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 1 }], address: ADDRESS, comment: "Ring twice" }).expect(201)).body;

    expect((await customer.get("/v1/me/deletion").expect(200)).body).toEqual({ allowed: false, reason: "account_delete_active_order" });
    expect((await customer.delete("/v1/me").expect(409)).body.code).toBe("account_delete_active_order");

    await prisma.order.update({ where: { id: order.id }, data: { status: "delivered" } });
    expect((await customer.get("/v1/me/deletion").expect(200)).body).toEqual({ allowed: true });
    expect((await customer.delete("/v1/me").expect(200)).body).toEqual({ deleted: true });

    await customer.get("/v1/me").expect(401);
    const gone = await prisma.user.findUniqueOrThrow({ where: { id: customer.user.id } });
    expect(gone).toMatchObject({ phone: `deleted:${customer.user.id}`, name: "", blocked: true });
    expect(await prisma.address.count({ where: { userId: gone.id } })).toBe(0);
    expect(await prisma.favorite.count({ where: { userId: gone.id } })).toBe(0);
    expect(await prisma.pushToken.count({ where: { userId: gone.id } })).toBe(0);
    expect(await prisma.chatThread.count({ where: { userId: gone.id } })).toBe(0);
    expect(await prisma.staffInvite.count({ where: { userId: gone.id } })).toBe(0);
    expect(await prisma.chatMessage.count({ where: { senderId: gone.id } })).toBe(0);
    expect(await prisma.otpCode.count({ where: { phone } })).toBe(0);
    const kept = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(kept).toMatchObject({ customerId: gone.id, address: null, comment: "", total: order.total });

    // The number can sign up again, as a new account.
    const again = (await request(app.getHttpServer()).post("/v1/auth/otp/request").send({ phone }), await request(app.getHttpServer()).post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(200));
    expect(again.body.user.id).not.toBe(gone.id);
    expect(again.body.isNew).toBe(true);
  });

  it("removes a courier's documents and takes them off the map", async () => {
    const courier = await login(app, DEMO.ownCourier);
    await prisma.courier.update({ where: { userId: courier.user.id }, data: { online: true, lat: 39.65, lng: 66.96, payoutAccount: { kind: "phone", holder: "B", bank: "X", phone: "+998" } } });
    await prisma.courierDocument.create({ data: { courierId: courier.user.id, kind: "id_card", file: "private/0123456789abcdef0123456789abcdef.jpg" } });
    await courier.delete("/v1/me").expect(200);
    const c = await prisma.courier.findUniqueOrThrow({ where: { userId: courier.user.id } });
    expect(c).toMatchObject({ online: false, status: "blocked", lat: null, lng: null, payoutAccount: null });
    expect(await prisma.courierDocument.count({ where: { courierId: courier.user.id } })).toBe(0);
  });

  it("refuses admins and venue owners, and couriers holding cash", async () => {
    const admin = await login(app, DEMO.admin);
    expect((await admin.delete("/v1/me").expect(403)).body.code).toBe("account_delete_admin");
    const owner = await login(app, DEMO.partner);
    expect((await owner.delete("/v1/me").expect(409)).body.code).toBe("account_delete_store_owner");

    const courier = await login(app, DEMO.courier);
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: "platan" }, include: { items: true } });
    const customer = await login(app, "+998901230002");
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 1 }], address: ADDRESS }).expect(201)).body;
    await prisma.order.update({ where: { id: order.id }, data: { courierId: courier.user.id, status: "picked_up" } });
    expect((await courier.delete("/v1/me").expect(409)).body.code).toBe("account_delete_active_order");
    await prisma.order.update({ where: { id: order.id }, data: { status: "delivered" } });
    await prisma.ledgerEntry.create({
      data: { orderId: order.id, fromParty: "courier", fromId: courier.user.id, toParty: "platform", amount: order.total, currency: order.currency, reason: "cash_collected" },
    });
    expect((await courier.get("/v1/me/deletion").expect(200)).body).toEqual({ allowed: false, reason: "account_delete_cash" });
    // Also when it is in the money of another city.
    await prisma.ledgerEntry.updateMany({ where: { fromId: courier.user.id, reason: "cash_collected" }, data: { currency: "AFN" } });
    expect((await courier.get("/v1/me/deletion").expect(200)).body).toEqual({ allowed: false, reason: "account_delete_cash" });
    await courier.get("/v1/me").expect(200);
  });
});
