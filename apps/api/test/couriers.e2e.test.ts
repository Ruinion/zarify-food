import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localTime, WEEKDAYS } from "@zarify/shared";
import { DEMO } from "../prisma/seed";
import { FilesService } from "../src/files/files.service";
import { PushService } from "../src/push/push.service";
import { login, setupApp } from "./helpers";

/**
 * Courier documents, bonuses and payouts, and road routes from a fake OSRM server.
 */
let app: INestApplication;
let prisma: PrismaClient;
let osrm: Server;
const osrmCalls: string[] = [];
let osrmDown = false;
const ADDRESS = { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 };

beforeAll(async () => {
  // A router that answers with a road bending through one extra point.
  osrm = createServer((req, res) => {
    osrmCalls.push(req.url ?? "");
    if (osrmDown) return void res.writeHead(502).end();
    // Travel times to one destination, for dispatch: 3 minutes and 1.5 km from every source.
    const t = /\/table\/v1\/\w+\/([^?]+)\?sources=([^&]+)/.exec(req.url ?? "");
    if (t) {
      const n = t[2]!.split(";").length;
      return void res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ code: "Ok", durations: Array.from({ length: n }, () => [180]), distances: Array.from({ length: n }, () => [1500]) }));
    }
    const m = /\/route\/v1\/(\w+)\/([^?]+)/.exec(req.url ?? "");
    const pts = m![2]!.split(";").map((p) => p.split(",").map(Number) as [number, number]);
    const [a, b] = [pts[0]!, pts.at(-1)!];
    if (a[0] === 0 && a[1] === 0) return void res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ code: "NoRoute", routes: [] }));
    const coordinates = [a, [a[0], b[1]], b];
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ code: "Ok", routes: [{ distance: 2345, duration: 420, geometry: { type: "LineString", coordinates } }] }));
  });
  await new Promise<void>((ok) => osrm.listen(0, "127.0.0.1", ok));
  process.env.ROUTING = "on";
  process.env.OSRM_URL = `http://127.0.0.1:${(osrm.address() as AddressInfo).port}`;
  ({ app, prisma } = await setupApp());
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  osrm?.close();
});

const jpeg = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "#7a8" } }).jpeg().toBuffer();
const upload = (who: { token: string }, path: string, data: Buffer) => request(app.getHttpServer()).post(path).set("Authorization", `Bearer ${who.token}`).attach("file", data, "doc.jpg");
const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));

/** A delivery order of Platan accepted by the venue, waiting for a Shaeen Adolt courier. */
async function acceptedOrder(phone: string, tip = 0) {
  const customer = await login(app, phone);
  const store = await prisma.store.findUniqueOrThrow({ where: { slug: "platan" }, include: { items: true } });
  const item = store.items.find((i) => i.available && i.unit === "pcs")!;
  const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: item.id, quantity: 2 }], address: ADDRESS, tip }).expect(201)).body;
  await (await login(app, DEMO.partner)).post(`/v1/partner/orders/${order.id}/accept`).expect(200);
  return { order, customer, store };
}

/** Deliver an order the courier holds (the venue marks it ready on the way). */
async function deliver(courier: { post: (u: string, b?: object) => request.Test }, id: string) {
  await courier.post(`/v1/courier/orders/${id}/arrived`).expect(200);
  await (await login(app, DEMO.partner)).post(`/v1/partner/orders/${id}/ready`).expect(200);
  await courier.post(`/v1/courier/orders/${id}/pickup`).expect(200);
  await courier.post(`/v1/courier/orders/${id}/deliver`).expect(200);
}

describe("courier documents", () => {
  it("are uploaded by the courier, checked by an admin, and private to them", async () => {
    const push = app.get(PushService);
    const admin = await login(app, DEMO.admin);
    const u = await login(app, "+998906660001");
    await u.post("/v1/me/push-token", { token: "ExponentPushToken[docs]", platform: "android" }).expect(200);
    await u.post("/v1/me/courier-application", { name: "Шахзод", vehicle: "scooter" }).expect(200);

    // A scooter needs a driving licence on top of the ID and the selfie.
    let docs = (await u.get("/v1/courier/documents").expect(200)).body;
    expect(docs).toMatchObject({ required: ["id_card", "selfie", "driver_license"], missing: ["id_card", "selfie", "driver_license"], documents: [] });
    expect((await u.get("/v1/courier/me").expect(200)).body.documents).toEqual({ missing: ["id_card", "selfie", "driver_license"], expired: [], rejected: [], pending: [] });

    for (const kind of ["id_card", "selfie", "driver_license"]) expect((await upload(u, `/v1/courier/documents/${kind}`, await jpeg()).expect(200)).body).toEqual({ kind, status: "pending" });
    expect((await upload(u, "/v1/courier/documents/passport_of_cat", await jpeg()).expect(400)).body.code).toBe("validation_error");
    expect((await u.post("/v1/courier/documents/id_card").expect(400)).body.code).toBe("file_required");
    expect((await upload(u, "/v1/courier/documents/id_card", Buffer.from("not a picture")).expect(400)).body.code).toBe("file_type_not_allowed");

    // The photo is reachable only through the signed link, for a while.
    docs = (await u.get("/v1/courier/documents").expect(200)).body;
    const link = new URL(docs.documents.find((d: { kind: string }) => d.kind === "id_card").url);
    expect(link.pathname).toMatch(/^\/v1\/files\/private\/[a-f0-9]{32}\.jpg$/);
    const server = app.getHttpServer();
    const got = await request(server).get(link.pathname + link.search).expect(200);
    expect(got.headers["content-type"]).toBe("image/jpeg");
    expect(got.headers["cache-control"]).toMatch(/^private/);
    const name = link.pathname.split("/").pop()!;
    await request(server).get(`/v1/files/${name}`).expect(404); // not among public pictures
    await request(server).get(link.pathname).expect(404); // no signature
    await request(server).get(`${link.pathname}?exp=${link.searchParams.get("exp")}&sig=${"A".repeat(43)}`).expect(404);
    await request(server).get(`${link.pathname}?exp=${Number(link.searchParams.get("exp")) + 60}&sig=${link.searchParams.get("sig")}`).expect(404);
    await request(server).get(`${link.pathname}?exp=${Math.floor(Date.now() / 1000) - 1}&sig=${link.searchParams.get("sig")}`).expect(404);
    // Other people can't list someone else's documents.
    const stranger = await login(app, "+998906660002");
    await stranger.get("/v1/courier/documents").expect(403);

    // The admin sees the application with its documents waiting.
    const row = ((await admin.get("/v1/admin/couriers").expect(200)).body as { userId: string; documents: unknown }[]).find((c) => c.userId === u.user.id);
    expect(row?.documents).toEqual({ missing: 3, pending: 3, expired: 0 });
    const detail = (await admin.get(`/v1/admin/couriers/${u.user.id}`).expect(200)).body;
    expect(detail.documents.documents).toHaveLength(3);
    await request(server).get(new URL(detail.documents.documents[0].url).pathname + new URL(detail.documents.documents[0].url).search).expect(200);

    // Approve two; send the licence back. The courier is told and can't be approved yet.
    push.outbox.length = 0;
    await admin.post(`/v1/admin/couriers/${u.user.id}/documents/id_card/review`, { status: "approved" }).expect(200);
    await admin.post(`/v1/admin/couriers/${u.user.id}/documents/selfie/review`, { status: "approved" }).expect(200);
    expect((await admin.post(`/v1/admin/couriers/${u.user.id}/documents/driver_license/review`, { status: "rejected" }).expect(400)).body.code).toBe("validation_error"); // a reason is needed
    await admin.post(`/v1/admin/couriers/${u.user.id}/documents/driver_license/review`, { status: "rejected", reason: "Фото размыто" }).expect(200);
    await wait();
    expect(push.outbox.find((m) => m.to === "ExponentPushToken[docs]")?.data).toEqual({ kind: "courier_document_rejected", path: "/courier/documents" });
    expect((await u.get("/v1/courier/me").expect(200)).body.documents).toEqual({ missing: ["driver_license"], expired: [], rejected: ["driver_license"], pending: [] });
    expect((await admin.patch(`/v1/admin/couriers/${u.user.id}`, { status: "active" }).expect(400)).body).toMatchObject({ code: "courier_documents_missing", missing: ["driver_license"] });
    expect((await admin.post(`/v1/admin/couriers/${u.user.id}/documents/vehicle_registration/review`, { status: "approved" }).expect(404)).body.code).toBe("document_not_found");

    // A new photo goes back to review; the old file is gone. Approved with an expiry date, the courier can start.
    const oldFile = (await prisma.courierDocument.findFirstOrThrow({ where: { courierId: u.user.id, kind: "driver_license" } })).file;
    await upload(u, "/v1/courier/documents/driver_license", await jpeg()).expect(200);
    expect(await app.get(FilesService).read(oldFile)).toBeNull();
    expect((await u.get("/v1/courier/documents").expect(200)).body.documents.find((d: { kind: string }) => d.kind === "driver_license")).toMatchObject({ status: "pending", rejectReason: null });
    const expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
    await admin.post(`/v1/admin/couriers/${u.user.id}/documents/driver_license/review`, { status: "approved", expiresAt }).expect(200);
    await admin.patch(`/v1/admin/couriers/${u.user.id}`, { status: "active" }).expect(200);

    // An expired licence shows in the admin list.
    await prisma.courierDocument.updateMany({ where: { courierId: u.user.id, kind: "driver_license" }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await u.get("/v1/courier/me").expect(200)).body.documents).toEqual({ missing: ["driver_license"], expired: ["driver_license"], rejected: [], pending: [] });
    expect(((await admin.get("/v1/admin/couriers").expect(200)).body as { userId: string; documents: unknown }[]).find((c) => c.userId === u.user.id)?.documents).toEqual({ missing: 1, pending: 0, expired: 1 });
  });

  it("are deleted with a withdrawn application", async () => {
    const u = await login(app, "+998906660003");
    await u.post("/v1/me/courier-application", { name: "Камол", vehicle: "foot" }).expect(200);
    await upload(u, "/v1/courier/documents/id_card", await jpeg()).expect(200);
    const file = (await prisma.courierDocument.findFirstOrThrow({ where: { courierId: u.user.id } })).file;
    await u.delete("/v1/me/courier-application").expect(200);
    expect(await prisma.courierDocument.count({ where: { courierId: u.user.id } })).toBe(0);
    expect(await app.get(FilesService).read(file)).toBeNull();
  });
});

describe("courier bonuses and payouts", () => {
  it("fixes the bonus when the courier takes the order, pays it with the delivery, and lets admins pay couriers out", async () => {
    const push = app.get(PushService);
    const admin = await login(app, DEMO.admin);
    const courier = await login(app, DEMO.courier);
    await courier.post("/v1/me/push-token", { token: "ExponentPushToken[courier]", platform: "android" }).expect(200);
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: "platan" }, include: { city: true } });
    const cityId = store.cityId;

    // Peak hours running now (city time), and one that isn't.
    const { day, time } = localTime(new Date(), store.city.timezone);
    const d = WEEKDAYS.indexOf(day);
    const now = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    expect((await admin.post(`/v1/admin/cities/${cityId}/bonuses`, { kind: "peak", amount: 300, weekdays: [d], fromMin: 600, toMin: 600 }).expect(400)).body.code).toBe("bonus_hours_invalid");
    const peak = (await admin.post(`/v1/admin/cities/${cityId}/bonuses`, { kind: "peak", amount: 300, weekdays: [d], fromMin: now, toMin: (now + 60) % 1440 || 1440 }).expect(201)).body;
    await admin.post(`/v1/admin/cities/${cityId}/bonuses`, { kind: "peak", amount: 999, weekdays: [(d + 3) % 7], fromMin: 0, toMin: 1440 }).expect(201);

    // Bad weather for two hours: every Shaeen Adolt courier of the city hears about it, in their language and currency.
    push.outbox.length = 0;
    const rain = (await admin.post(`/v1/admin/cities/${cityId}/bonuses`, { kind: "weather", amount: 200, hours: 2 }).expect(201)).body;
    await wait();
    const told = push.outbox.find((m) => m.to === "ExponentPushToken[courier]");
    expect(told?.data).toEqual({ kind: "courier_weather_bonus", path: "/courier" });
    expect(told?.body).toContain("$2,00"); // Russian writes a decimal comma

    const list = (await admin.get(`/v1/admin/cities/${cityId}/bonuses`).expect(200)).body;
    expect(list.bonuses.filter((b: { live: boolean }) => b.live).map((b: { id: string }) => b.id).sort()).toEqual([peak.id, rain.id].sort());
    const me = (await courier.get("/v1/courier/me").expect(200)).body;
    expect(me.bonuses.map((b: { kind: string; amount: number }) => [b.kind, b.amount]).sort()).toEqual([["peak", 300], ["weather", 200]]);
    expect(new Date(me.bonuses.find((b: { kind: string }) => b.kind === "weather").until).getTime()).toBeGreaterThan(Date.now() + 3600_000);

    // The offer shows the bonus; taking it fixes the bonus on the order, even if the weather clears before delivery.
    await courier.post("/v1/courier/online", { online: true }).expect(200);
    await courier.post("/v1/courier/location", { lat: store.lat, lng: store.lng }).expect(200);
    const { order } = await acceptedOrder("+998906661001", 100);
    const offer = ((await courier.get("/v1/courier/offers").expect(200)).body as { id: string; bonus: number }[]).find((o) => o.id === order.id);
    expect(offer?.bonus).toBe(500);
    await courier.post(`/v1/courier/orders/${order.id}/accept`).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).courierBonus).toBe(500);
    await admin.patch(`/v1/admin/bonuses/${rain.id}`, { end: true }).expect(200);
    expect((await courier.get("/v1/courier/me").expect(200)).body.bonuses.map((b: { kind: string }) => b.kind)).toEqual(["peak"]);
    await deliver(courier, order.id);

    const earning = ((await courier.get("/v1/courier/earnings").expect(200)).body as { id: string }[]).find((e) => e.id === order.id);
    expect(earning).toMatchObject({ pay: 150, bonus: 500, tip: 100, total: 750 });
    const ledger = await prisma.ledgerEntry.findMany({ where: { orderId: order.id, toParty: "courier" }, orderBy: { reason: "asc" } });
    expect(ledger.map((e) => [e.reason, e.amount])).toEqual([["courier_bonus", 500], ["courier_pay", 150]]);

    // Shaeen Adolt owes the courier pay and bonus (the cash tip is already theirs), plus whatever earlier tests delivered.
    const before = (await courier.get("/v1/courier/payouts").expect(200)).body;
    const owed = before.balance.USD as number;
    expect(owed).toBeGreaterThanOrEqual(650);
    expect((await admin.post(`/v1/admin/couriers/${courier.user.id}/payouts`, { currency: "USD", amount: owed + 1, method: "cash" }).expect(400)).body).toMatchObject({ code: "amount_exceeds_balance", max: owed });
    expect((await admin.post(`/v1/admin/couriers/${courier.user.id}/payouts`, { currency: "USD", amount: 100, method: "bitcoin" }).expect(400)).body.code).toBe("validation_error");
    push.outbox.length = 0;
    await admin.post(`/v1/admin/couriers/${courier.user.id}/payouts`, { currency: "USD", amount: 400, method: "transfer", note: "Карта *1234" }).expect(201);
    await wait();
    expect(push.outbox.find((m) => m.to === "ExponentPushToken[courier]")).toMatchObject({ data: { kind: "courier_payout", path: "/courier/earnings" }, body: expect.stringContaining("$4,00") });
    const after = (await courier.get("/v1/courier/payouts").expect(200)).body;
    expect(after.balance.USD).toBe(owed - 400);
    expect(after.payouts[0]).toMatchObject({ amount: 400, method: "transfer", note: "Карта *1234", currency: "USD" });

    // The rest is kept from the cash the courier hands in: both are recorded at once.
    const cash = (await courier.get("/v1/courier/me").expect(200)).body.cashToHandIn as number;
    expect(cash).toBeGreaterThan(0);
    expect((await admin.post(`/v1/admin/couriers/${courier.user.id}/hand-in`, { amount: cash, payout: owed }).expect(400)).body.code).toBe("amount_exceeds_balance");
    expect((await courier.get("/v1/courier/me").expect(200)).body.cashToHandIn).toBe(cash); // nothing recorded
    await admin.post(`/v1/admin/couriers/${courier.user.id}/hand-in`, { amount: cash, payout: owed - 400 }).expect(201);
    expect((await courier.get("/v1/courier/me").expect(200)).body.cashToHandIn).toBe(0);
    const settled = (await courier.get("/v1/courier/payouts").expect(200)).body;
    expect(settled.balance.USD).toBe(0);
    expect(settled.payouts[0]).toMatchObject({ amount: owed - 400, method: "from_cash" });
    const detail = (await admin.get(`/v1/admin/couriers/${courier.user.id}`).expect(200)).body;
    expect(detail).toMatchObject({ balance: { USD: 0 }, openCash: { amount: 0 } });
    expect(detail.deliveries.find((o: { id: string }) => o.id === order.id)).toMatchObject({ courierPay: 150, courierBonus: 500 });

    // Admins switch bonuses off and delete them; venue couriers never get bonuses.
    await admin.patch(`/v1/admin/bonuses/${peak.id}`, { active: false }).expect(200);
    expect((await courier.get("/v1/courier/me").expect(200)).body.bonuses).toEqual([]);
    await admin.delete(`/v1/admin/bonuses/${peak.id}`).expect(200);
    await admin.delete(`/v1/admin/bonuses/${peak.id}`).expect(404);
    expect((await (await login(app, DEMO.ownCourier)).get("/v1/courier/me").expect(200)).body).toMatchObject({ bonuses: [], documents: null });
    await courier.post("/v1/courier/online", { online: false }).expect(200);
  });
});

describe("payout requests", () => {
  it("let couriers ask for transfers to their account, which admins send in bank files and mark paid or failed", async () => {
    const push = app.get(PushService);
    const admin = await login(app, DEMO.admin);
    const courier = await login(app, DEMO.courier);
    await courier.post("/v1/me/push-token", { token: "ExponentPushToken[courier]", platform: "android" }).expect(200);
    const id = courier.user.id;
    const earn = (currency: "USD" | "RUB", amount: number) =>
      prisma.ledgerEntry.create({ data: { currency, amount, fromParty: "platform", toParty: "courier", toId: id, reason: "courier_pay" } });
    await earn("USD", 5000);
    const owed = (await courier.get("/v1/courier/payouts").expect(200)).body.balance.USD as number;
    expect(owed).toBeGreaterThanOrEqual(5000);

    // A payout account first; numbers lose their spaces and dashes. Venue couriers are paid by their venue.
    expect((await courier.post("/v1/courier/payout-requests", { currency: "USD", amount: 1000 }).expect(400)).body.code).toBe("payout_account_required");
    expect((await courier.put("/v1/courier/payout-account", { kind: "bank", holder: "Rustam", bank: "Alif", account: "12" }).expect(400)).body.code).toBe("validation_error");
    const bank = { kind: "bank", holder: "=Rustam, Karimov", bank: "Alif Bank", account: "2020 8000-1234 5678 9012", bankCode: "35 01 01" };
    expect((await courier.put("/v1/courier/payout-account", bank).expect(200)).body.payoutAccount).toEqual({ ...bank, account: "20208000123456789012", bankCode: "350101" });
    expect((await (await login(app, DEMO.ownCourier)).put("/v1/courier/payout-account", bank).expect(403)).body.code).toBe("not_platform_courier");

    // A request holds its money: no second one in that currency, and admins cannot pay it out another way.
    expect((await courier.post("/v1/courier/payout-requests", { currency: "USD", amount: owed + 1 }).expect(400)).body).toMatchObject({ code: "amount_exceeds_balance", max: owed });
    const r1 = (await courier.post("/v1/courier/payout-requests", { currency: "USD", amount: 3000 }).expect(201)).body;
    expect(r1).toMatchObject({ status: "requested", amount: 3000, account: { account: "20208000123456789012" } });
    expect((await courier.post("/v1/courier/payout-requests", { currency: "USD", amount: 100 }).expect(400)).body.code).toBe("payout_request_open");
    expect((await courier.get("/v1/courier/payouts").expect(200)).body).toMatchObject({ balance: { USD: owed }, available: { USD: owed - 3000 } });
    expect((await admin.post(`/v1/admin/couriers/${id}/payouts`, { currency: "USD", amount: owed, method: "cash" }).expect(400)).body).toMatchObject({ code: "amount_exceeds_balance", max: owed - 3000 });

    // Taken back while waiting, then asked again; a later account change does not redirect it.
    await courier.post(`/v1/courier/payout-requests/${r1.id}/cancel`).expect(200);
    expect((await courier.post(`/v1/courier/payout-requests/${r1.id}/cancel`).expect(400)).body.code).toBe("payout_request_not_waiting");
    const r2 = (await courier.post("/v1/courier/payout-requests", { currency: "USD", amount: 3000 }).expect(201)).body;
    await courier.put("/v1/courier/payout-account", { kind: "phone", holder: "Rustam Karimov", bank: "Payme", phone: "+998 (90) 123-45-67" }).expect(200);

    // The admin queue, then a bank file: the request can no longer be withdrawn or put into another file.
    const queue = (await admin.get("/v1/admin/payout-requests?view=requested&currency=USD").expect(200)).body as { id: string; courier: { user: { phone: string } } }[];
    expect(queue.find((r) => r.id === r2.id)?.courier.user.phone).toBe(DEMO.courier);
    expect((await admin.get("/v1/admin/payout-requests?view=requested&currency=RUB").expect(200)).body).toEqual([]);
    const file = (await admin.post("/v1/admin/payout-requests/export", { ids: [r2.id, r1.id] }).expect(200)).body;
    expect(file).toMatchObject({ currency: "USD", count: 1, total: 3000 });
    const lines = (file.csv as string).replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(lines[0]).toBe("batch,request,courier_phone,holder,bank,bank_code,account,phone,currency,amount,purpose");
    expect(lines[1]).toBe(`${file.batchId},${r2.id},${DEMO.courier},"'=Rustam, Karimov",Alif Bank,350101,20208000123456789012,,USD,30.00,Shaeen Adolt payout ${r2.id}`);
    expect((await admin.get(`/v1/admin/payout-batches/${file.batchId}`).expect(200)).body.csv).toBe(file.csv);
    expect((await courier.post(`/v1/courier/payout-requests/${r2.id}/cancel`).expect(400)).body.code).toBe("payout_request_not_waiting");
    expect((await admin.post("/v1/admin/payout-requests/export", { ids: [r2.id] }).expect(400)).body.code).toBe("payout_requests_none");
    expect((await admin.get("/v1/admin/payout-requests?view=sending").expect(200)).body.map((r: { batchId: string }) => r.batchId)).toEqual([file.batchId]);

    // The bank paid the file: a transfer payout is recorded and the courier hears about it.
    push.outbox.length = 0;
    expect((await admin.post(`/v1/admin/payout-batches/${file.batchId}/paid`).expect(200)).body).toEqual({ paid: 1, failed: [] });
    await wait();
    expect(push.outbox.find((m) => m.to === "ExponentPushToken[courier]")).toMatchObject({ data: { kind: "courier_payout" }, body: expect.stringContaining("$30,00") });
    let pay = (await courier.get("/v1/courier/payouts").expect(200)).body;
    expect(pay.balance.USD).toBe(owed - 3000);
    expect(pay.payouts[0]).toMatchObject({ amount: 3000, method: "transfer", note: `Bank file ${file.batchId}` });
    expect(pay.requests[0]).toMatchObject({ id: r2.id, status: "paid" });
    expect((await admin.post(`/v1/admin/payout-requests/${r2.id}/paid`).expect(400)).body.code).toBe("payout_request_closed");

    // One file per currency; a returned transfer gives its money back with the reason.
    await earn("RUB", 100000);
    const r3 = (await courier.post("/v1/courier/payout-requests", { currency: "RUB", amount: 50000 }).expect(201)).body;
    const r4 = (await courier.post("/v1/courier/payout-requests", { currency: "USD", amount: 1000 }).expect(201)).body;
    expect(r4.account).toMatchObject({ kind: "phone", phone: "+998901234567" });
    expect((await admin.post("/v1/admin/payout-requests/export", { ids: [r3.id, r4.id] }).expect(400)).body.code).toBe("payout_currencies_mixed");
    push.outbox.length = 0;
    await admin.post(`/v1/admin/payout-requests/${r3.id}/fail`, { reason: "Счёт закрыт" }).expect(200);
    await wait();
    expect(push.outbox.find((m) => m.to === "ExponentPushToken[courier]")).toMatchObject({ data: { kind: "courier_payout_failed" }, body: expect.stringContaining("Счёт закрыт") });
    pay = (await courier.get("/v1/courier/payouts").expect(200)).body;
    expect(pay.available.RUB).toBe(100000);
    expect(pay.requests.find((r: { id: string }) => r.id === r3.id)).toMatchObject({ status: "failed", failReason: "Счёт закрыт" });
    expect((await admin.post(`/v1/admin/payout-requests/${r3.id}/fail`, { reason: "again" }).expect(400)).body.code).toBe("payout_request_closed");

    // A waiting request can be paid straight from the queue; admins see the account and requests on the courier's page.
    await admin.post(`/v1/admin/payout-requests/${r4.id}/paid`).expect(200);
    const detail = (await admin.get(`/v1/admin/couriers/${id}`).expect(200)).body;
    expect(detail.payoutAccount).toMatchObject({ kind: "phone", bank: "Payme" });
    expect(detail.requests.map((r: { id: string; status: string }) => [r.id, r.status]).slice(0, 2)).toEqual([[r4.id, "paid"], [r3.id, "failed"]]);
    expect(detail.balance.USD).toBe(owed - 4000);
    const done = (await admin.get("/v1/admin/payout-requests?view=done").expect(200)).body.map((r: { id: string }) => r.id);
    expect(done).toEqual(expect.arrayContaining([r1.id, r2.id, r3.id, r4.id]));
  });
});

describe("road routes", () => {
  it("price delivery by road, are stored on orders and drawn for couriers, with a straight line when the router is down", async () => {
    const { order, customer, store } = await acceptedOrder("+998906662001");
    // Priced by the road route's length (the fake router's roads are all 2.345 km), which the order keeps.
    expect(order).toMatchObject({ distanceKm: 2.35, distanceByRoad: true });
    expect(order.route).toHaveLength(3);
    const item = store.items.find((i) => i.available && i.unit === "pcs")!;
    const quote = (await customer.post("/v1/orders/quote", { storeId: store.id, items: [{ menuItemId: item.id, quantity: 2 }], address: ADDRESS }).expect(200)).body;
    expect(quote).toMatchObject({ distanceKm: 2.35, distanceByRoad: true, deliveryFee: order.deliveryFee });
    const seen = (await customer.get(`/v1/orders/${order.id}`).expect(200)).body;
    expect(seen.route).toHaveLength(3);
    expect(seen.route[0]).toEqual([expect.closeTo(seen.store.lat, 4), expect.closeTo(seen.store.lng, 4)]);
    expect(seen.route.at(-1)).toEqual([ADDRESS.lat, ADDRESS.lng]);
    expect(osrmCalls.some((u) => u.startsWith("/route/v1/driving/"))).toBe(true);
    // Dispatch timed the free couriers to the venue by road, one request per way of travelling.
    expect(osrmCalls.some((u) => /^\/table\/v1\/driving\/.+\?sources=0(;\d+)*&destinations=\d+&annotations=duration,distance$/.test(u))).toBe(true);

    // The admin's live map gets it too.
    const admin = await login(app, DEMO.admin);
    const map = (await admin.get(`/v1/admin/map?city=${seen.cityId}`).expect(200)).body;
    expect(map.orders.find((o: { id: string }) => o.id === order.id).route).toHaveLength(3);

    // A courier asks for their way to the venue, by their vehicle.
    const courier = await login(app, DEMO.courier);
    const leg = (await courier.get("/v1/geo/route?from=39.65,66.95&to=39.66,66.97&vehicle=bike").expect(200)).body;
    expect(leg).toMatchObject({ road: true, distanceKm: 2.35, minutes: 7 });
    expect(osrmCalls.at(-1)).toMatch(/^\/route\/v1\/cycling\/66\.95000,39\.65000;66\.97000,39\.66000\?/);
    await request(app.getHttpServer()).get("/v1/geo/route?from=39.65,66.95&to=39.66,66.97").expect(401);
    expect((await courier.get("/v1/geo/route?from=x&to=39.66,66.97").expect(400)).body.code).toBe("validation_error");
    // No road (e.g. at sea): a straight line.
    expect((await courier.get("/v1/geo/route?from=0,0&to=0.01,0.01").expect(200)).body).toMatchObject({ road: false, points: [[0, 0], [0.01, 0.01]] });

    // The router stops answering: straight lines, and it is left alone for a while.
    osrmDown = true;
    const calls = osrmCalls.length;
    expect((await courier.get("/v1/geo/route?from=39.6,66.9&to=39.7,67").expect(200)).body).toMatchObject({ road: false, points: [[39.6, 66.9], [39.7, 67]], minutes: null });
    expect((await courier.get("/v1/geo/route?from=39.61,66.9&to=39.7,67").expect(200)).body.road).toBe(false);
    expect(osrmCalls.length).toBe(calls + 1);
    const { order: later } = await acceptedOrder("+998906662002");
    await wait(200);
    const straight = await prisma.order.findUniqueOrThrow({ where: { id: later.id } });
    expect(straight).toMatchObject({ route: null, distanceByRoad: false });
    expect(straight.distanceKm).not.toBe(2.35);
    osrmDown = false;
  });
});
