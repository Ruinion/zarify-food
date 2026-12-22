import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { callRoute, CallsService } from "../src/calls/calls.service";
import { login, setupApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaClient;
const ADDRESS = { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 };
const CUSTOMER = "+998905558001";

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
  // The app started without its per-IP limits; the limit on calls is read on each call, and is tested here.
  process.env.RATE_LIMITS = "on";
});
afterAll(async () => {
  for (const k of ["CALLS", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "CALLS_FROM", "TWILIO_API_URL"]) delete process.env[k];
  process.env.RATE_LIMITS = "off";
  await app?.close();
  await prisma?.$disconnect();
});

/** An order of the demo venue, accepted by the venue and taken by the demo courier. */
async function orderOnItsWay() {
  const customer = await login(app, CUSTOMER);
  const partner = await login(app, DEMO.partner);
  const courier = await login(app, DEMO.courier);
  const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore }, include: { items: { where: { unit: "pcs" }, take: 1 } } });
  const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
  // Room for the cash of every test's order.
  await prisma.courier.update({ where: { userId: courier.user.id }, data: { cashLimit: 1_000_000 } });
  await courier.post("/v1/courier/online", { online: true }).expect(200);
  await partner.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
  return { customer, courier, partner, id: order.id as string };
}

describe("calls between the customer, the courier and the venue", () => {
  it("pick their route from the settings", () => {
    expect(callRoute({ NODE_ENV: "development" })).toBe("log");
    expect(callRoute({ NODE_ENV: "production" })).toBe("off");
    expect(callRoute({ NODE_ENV: "production", TWILIO_ACCOUNT_SID: "AC1" })).toBe("twilio");
    expect(callRoute({ NODE_ENV: "production", CALLS: "log" })).toBe("off");
    expect(callRoute({ CALLS: "off", TWILIO_ACCOUNT_SID: "AC1" })).toBe("off");
  });

  it("go through Shaeen Adolt's number, so neither sees the other's", async () => {
    const calls = app.get(CallsService);
    const { customer, courier, partner, id } = await orderOnItsWay();
    const stranger = await login(app, "+998905558002");

    // No courier yet: nobody to call.
    expect((await customer.get(`/v1/orders/${id}`).expect(200)).body.canCall).toBe(false);
    expect((await customer.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_not_available");
    await courier.post(`/v1/courier/orders/${id}/accept`).expect(200);

    // The courier sees the customer's name, not their number.
    const me = (await courier.get("/v1/courier/me").expect(200)).body;
    expect(me.activeOrder).toMatchObject({ id, canCall: true });
    expect(me.activeOrder.customer.phone).toBeUndefined();
    expect((await customer.get(`/v1/orders/${id}`).expect(200)).body.canCall).toBe(true);

    await customer.post(`/v1/orders/${id}/call`).expect(200);
    expect(calls.outbox.at(-1)).toEqual({ from: CUSTOMER, to: DEMO.courier });
    await courier.post(`/v1/orders/${id}/call`).expect(200);
    expect(calls.outbox.at(-1)).toEqual({ from: DEMO.courier, to: CUSTOMER });
    await stranger.post(`/v1/orders/${id}/call`).expect(404);
    // The venue calls the customer through Shaeen Adolt too.
    await partner.post(`/v1/orders/${id}/call`).expect(200);
    expect(calls.outbox.at(-1)).toEqual({ from: DEMO.partner, to: CUSTOMER });

    // A few calls in a row, then a pause.
    await customer.post(`/v1/orders/${id}/call`).expect(200);
    await customer.post(`/v1/orders/${id}/call`).expect(200);
    expect((await customer.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_too_often");
    await courier.post(`/v1/orders/${id}/call`).expect(200);

    // Admins see who called when.
    const admin = await login(app, DEMO.admin);
    const o = (await admin.get(`/v1/admin/orders/${id}`).expect(200)).body;
    expect(o.calls.map((c: { fromUserId: string }) => c.fromUserId === customer.user.id)).toEqual([true, false, false, true, true, false]);

    // Once delivered there is nothing more to call about.
    await partner.post(`/v1/partner/orders/${id}/ready`).expect(200);
    await courier.post(`/v1/courier/orders/${id}/arrived`).expect(200);
    await courier.post(`/v1/courier/orders/${id}/pickup`).expect(200);
    // The courier has it: the venue has no more reason to call.
    expect((await partner.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_not_available");
    await courier.post(`/v1/courier/orders/${id}/deliver`).expect(200);
    expect((await customer.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_not_available");
  });

  it("let the venue call the customer without seeing their number", async () => {
    const calls = app.get(CallsService);
    const customer = await login(app, CUSTOMER);
    const partner = await login(app, DEMO.partner);
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore }, include: { items: { where: { unit: "pcs" }, take: 1 } } });
    const { id } = (await customer.post("/v1/orders", { storeId: store.id, fulfillment: "pickup", items: [{ menuItemId: store.items[0]!.id, quantity: 4 }] }).expect(201)).body;

    // The new order's row has the customer's name and no number, and a way to call.
    const row = (await partner.get(`/v1/partner/stores/${store.id}/orders?tab=new`).expect(200)).body.find((o: { id: string }) => o.id === id);
    expect(row).toMatchObject({ canCall: true, customer: { name: expect.any(String) } });
    expect(row.customer.phone).toBeUndefined();
    expect((await partner.get(`/v1/orders/${id}`).expect(200)).body.canCall).toBe(true);
    await partner.post(`/v1/orders/${id}/call`).expect(200);
    expect(calls.outbox.at(-1)).toEqual({ from: DEMO.partner, to: CUSTOMER });
    expect(await prisma.callLog.findFirst({ where: { orderId: id }, select: { fromUserId: true, toUserId: true } })).toEqual({ fromUserId: partner.user.id, toUserId: customer.user.id });

    // Ready for pickup: the venue can still call ("your order is waiting").
    await partner.post(`/v1/partner/orders/${id}/accept`).expect(200);
    await partner.post(`/v1/partner/orders/${id}/ready`).expect(200);
    await partner.post(`/v1/orders/${id}/call`).expect(200);

    // Calls off: the venue sees the number again and calls it itself.
    process.env.CALLS = "off";
    try {
      const shown = (await partner.get(`/v1/partner/stores/${store.id}/orders?tab=ready`).expect(200)).body.find((o: { id: string }) => o.id === id);
      expect(shown).toMatchObject({ canCall: false, customer: { phone: CUSTOMER } });
      expect((await partner.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_not_available");
    } finally {
      delete process.env.CALLS;
    }

    // Handed over: nothing more to call about.
    await partner.post(`/v1/partner/orders/${id}/handover`).expect(200);
    expect((await partner.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_not_available");
  });

  it("use Twilio when it is set up, and show numbers as before when calls are off", async () => {
    let seen: { url?: string; auth?: string; form?: URLSearchParams } = {};
    let fail = false;
    const twilio: Server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        seen = { url: req.url, auth: req.headers.authorization, form: new URLSearchParams(body) };
        res.writeHead(fail ? 500 : 201, { "content-type": "application/json" });
        res.end(JSON.stringify(fail ? { message: "busy" } : { sid: "CA123" }));
      });
    });
    await new Promise<void>((r) => twilio.listen(0, "127.0.0.1", r));
    Object.assign(process.env, {
      CALLS: "twilio",
      TWILIO_ACCOUNT_SID: "AC1",
      TWILIO_AUTH_TOKEN: "secret",
      CALLS_FROM: "+15550001111",
      TWILIO_API_URL: `http://127.0.0.1:${(twilio.address() as AddressInfo).port}`,
    });
    try {
      const { customer, courier, id } = await orderOnItsWay();
      await courier.post(`/v1/courier/orders/${id}/accept`).expect(200);
      await customer.post(`/v1/orders/${id}/call`).expect(200);
      expect(seen.url).toBe("/2010-04-01/Accounts/AC1/Calls.json");
      expect(seen.auth).toBe(`Basic ${Buffer.from("AC1:secret").toString("base64")}`);
      expect(seen.form?.get("To")).toBe(CUSTOMER);
      expect(seen.form?.get("From")).toBe("+15550001111");
      expect(seen.form?.get("Twiml")).toContain(`<Number>${DEMO.courier}</Number>`);
      expect(await prisma.callLog.findFirst({ where: { orderId: id }, select: { provider: true, providerId: true } })).toEqual({ provider: "twilio", providerId: "CA123" });
      fail = true;
      expect((await customer.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_failed");

      // Calls off: the courier sees the number and calls it themselves.
      process.env.CALLS = "off";
      const me = (await courier.get("/v1/courier/me").expect(200)).body;
      expect(me.activeOrder).toMatchObject({ canCall: false, customer: { phone: CUSTOMER } });
      expect((await customer.post(`/v1/orders/${id}/call`).expect(400)).body.code).toBe("call_not_available");
    } finally {
      for (const k of ["CALLS", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "CALLS_FROM", "TWILIO_API_URL"]) delete process.env[k];
      twilio.close();
    }
  });
});
