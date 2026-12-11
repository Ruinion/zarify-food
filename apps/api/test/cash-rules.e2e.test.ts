import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { login, setupApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaClient;
const ADDRESS = { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 };

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

async function demo() {
  const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore }, include: { city: true, items: { where: { unit: "pcs", optionGroups: { none: {} } }, orderBy: { price: "asc" }, take: 1 } } });
  const item = store.items[0]!;
  const partner = await login(app, DEMO.partner);
  const courier = await login(app, DEMO.courier);
  await prisma.courier.update({ where: { userId: courier.user.id }, data: { cashLimit: 100_000_000 } });
  await courier.post("/v1/courier/online", { online: true }).expect(200);
  // Enough of the cheapest dish for the venue's minimum order, and twice that.
  const n = Math.ceil(store.minOrder / item.price) + 1;
  return { store, item, partner, courier, n };
}

describe("cash orders by the customer's record", () => {
  it("are limited for new customers and after a missed delivery, and closed after two", async () => {
    const { store, item, partner, courier, n } = await demo();
    const admin = await login(app, DEMO.admin);
    const customer = await login(app, "+998905559001");
    const order = (quantity: number, extra: object = {}) => ({ storeId: store.id, items: [{ menuItemId: item.id, quantity }], address: ADDRESS, ...extra });

    // Without a limit set, anything goes; the quote says so.
    expect((await customer.post("/v1/orders/quote", order(n)).expect(200)).body.cash).toEqual({ blocked: false, limit: null, reason: null });

    const small = (await customer.post("/v1/orders/quote", order(n)).expect(200)).body.total as number;
    const limit = small + 1;
    await admin.patch(`/v1/admin/cities/${store.cityId}`, { newCustomerCashMax: limit, noShowsToBlockCash: 2 }).expect(200);
    expect((await admin.get("/v1/admin/cities").expect(200)).body.find((c: { id: string }) => c.id === store.cityId)).toMatchObject({ newCustomerCashMax: limit, noShowsToBlockCash: 2 });

    // A new customer: up to the limit.
    const quote = (await customer.post("/v1/orders/quote", order(2 * n)).expect(200)).body;
    expect(quote.cash).toEqual({ blocked: false, limit, reason: "new" });
    const over = (await customer.post("/v1/orders", order(2 * n)).expect(400)).body;
    expect(over).toMatchObject({ code: "cash_order_limit", limit, reason: "new", currency: store.city.currency });
    const first = (await customer.post("/v1/orders", order(n)).expect(201)).body;

    // Once an order reaches them, no limit.
    const deliver = async (id: string, fail?: string) => {
      await partner.post(`/v1/partner/orders/${id}/accept`).expect(200);
      await courier.post(`/v1/courier/orders/${id}/accept`).expect(200);
      await partner.post(`/v1/partner/orders/${id}/ready`).expect(200);
      await courier.post(`/v1/courier/orders/${id}/pickup`).expect(200);
      if (fail) await courier.post(`/v1/courier/orders/${id}/fail`, { reason: "Не отвечает", code: fail }).expect(200);
      else await courier.post(`/v1/courier/orders/${id}/deliver`).expect(200);
    };
    await deliver(first.id);
    expect((await customer.post("/v1/orders/quote", order(2 * n)).expect(200)).body.cash).toEqual({ blocked: false, limit: null, reason: null });

    // A wrong address is not the customer's no-show; no answer is.
    const wrong = (await customer.post("/v1/orders", order(n)).expect(201)).body;
    await deliver(wrong.id, "wrongAddress");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: wrong.id } })).noShowAt).toBeNull();
    const missed = (await customer.post("/v1/orders", order(2 * n)).expect(201)).body;
    await deliver(missed.id, "noAnswer");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: missed.id } })).noShowAt).not.toBeNull();
    expect((await customer.post("/v1/orders/quote", order(2 * n)).expect(200)).body.cash).toEqual({ blocked: false, limit, reason: "no_show" });
    expect((await customer.post("/v1/orders", order(2 * n)).expect(400)).body).toMatchObject({ code: "cash_order_limit", reason: "no_show" });

    // A second no-show (refused at the door) closes cash, also for pickup.
    const refused = (await customer.post("/v1/orders", order(n)).expect(201)).body;
    await deliver(refused.id, "refused");
    expect((await customer.post("/v1/orders/quote", order(n)).expect(200)).body.cash).toEqual({ blocked: true, noShows: 2 });
    expect((await customer.post("/v1/orders", order(n)).expect(400)).body.code).toBe("cash_blocked");
    expect((await customer.post("/v1/orders", order(n, { fulfillment: "pickup", address: undefined })).expect(400)).body.code).toBe("cash_blocked");

    // Admins see the no-shows and can forgive them.
    const users = (await admin.get("/v1/admin/users?q=905559001").expect(200)).body.rows;
    expect(users[0]).toMatchObject({ id: customer.user.id, noShows: 2 });
    await admin.post(`/v1/admin/users/${customer.user.id}/cash-reset`).expect(200);
    expect((await admin.get("/v1/admin/users?q=905559001").expect(200)).body.rows[0].noShows).toBe(0);
    expect((await admin.get(`/v1/admin/audit?entityId=${customer.user.id}`).expect(200)).body.rows[0]).toMatchObject({ action: "POST /admin/users/:id/cash-reset" });
    expect((await customer.post("/v1/orders/quote", order(2 * n)).expect(200)).body.cash).toEqual({ blocked: false, limit: null, reason: null });
    await admin.post("/v1/admin/users/nobody/cash-reset").expect(404);

    // Only admins forgive, and the city settings are checked.
    await customer.post(`/v1/admin/users/${customer.user.id}/cash-reset`).expect(403);
    await admin.patch(`/v1/admin/cities/${store.cityId}`, { noShowsToBlockCash: -1 }).expect(400);
  });

  it("count a pickup order never collected as a no-show", async () => {
    const { store, item, partner, n } = await demo();
    const customer = await login(app, "+998905559002");
    const pickup = { storeId: store.id, items: [{ menuItemId: item.id, quantity: n }], fulfillment: "pickup" };
    const o = (await customer.post("/v1/orders", pickup).expect(201)).body;
    await partner.post(`/v1/partner/orders/${o.id}/accept`).expect(200);
    // Only once it is ready, and only pickup orders.
    await partner.post(`/v1/partner/orders/${o.id}/no-show`).expect(400);
    await partner.post(`/v1/partner/orders/${o.id}/ready`).expect(200);
    const stranger = await login(app, "+998905559003");
    await stranger.post(`/v1/partner/orders/${o.id}/no-show`).expect(403);
    const done = (await partner.post(`/v1/partner/orders/${o.id}/no-show`, { reason: "Не пришёл" }).expect(200)).body;
    expect(done).toMatchObject({ status: "failed_delivery", cancelReason: "Не пришёл" });
    expect(done.noShowAt).toBeTruthy();

    const delivery = (await customer.post("/v1/orders", { ...pickup, fulfillment: "delivery", address: ADDRESS }).expect(201)).body;
    await partner.post(`/v1/partner/orders/${delivery.id}/accept`).expect(200);
    await partner.post(`/v1/partner/orders/${delivery.id}/ready`).expect(200);
    expect((await partner.post(`/v1/partner/orders/${delivery.id}/no-show`).expect(400)).body.code).toBe("invalid_transition");
  });
});
