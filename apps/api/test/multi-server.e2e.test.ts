import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import Redis from "ioredis";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { createApp } from "../src/main";
import { DispatchService } from "../src/orders/dispatch.service";
import { login, redisUp, setupApp, TEST_REDIS as REDIS } from "./helpers";

/**
 * Two API servers side by side, as behind a load balancer: one database, one Redis (TEST_REDIS_URL, default
 * redis://127.0.0.1:6379/15) and one S3-compatible bucket (a fake one here). Skipped without Redis, except on CI.
 */
let hasRedis = false;
const PREFIX = `zt${Date.now()}:`;

let a: INestApplication;
let b: INestApplication;
let prisma: PrismaClient;
let s3: Server;
let nominatim: Server;
const bucket = new Map<string, { body: Buffer; type: string }>();
/** Requests the stand-in Nominatim got, with when they arrived. */
const lookups: { at: number; lat: string }[] = [];
const GAP = 150;
const ADDRESS = { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 };

describe("several API servers", () => {
  beforeAll(async () => {
    hasRedis = await redisUp();
    if (!hasRedis) return;
    // Path-style S3: PUT, GET, HEAD and DELETE of /<bucket>/<key>; the signature is not checked.
    s3 = createServer((req, res) => {
      const key = decodeURIComponent(new URL(req.url ?? "", "http://x").pathname);
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        const obj = bucket.get(key);
        if (req.method === "PUT") {
          bucket.set(key, { body: Buffer.concat(chunks), type: String(req.headers["content-type"] ?? "") });
          return void res.writeHead(200, { ETag: '"x"' }).end();
        }
        if (req.method === "DELETE") return void (bucket.delete(key), res.writeHead(204).end());
        if (!obj) return void res.writeHead(404, { "Content-Type": "application/xml" }).end(req.method === "HEAD" ? undefined : "<Error><Code>NoSuchKey</Code><Message>none</Message></Error>");
        res.writeHead(200, { "Content-Type": obj.type, "Content-Length": obj.body.length });
        res.end(req.method === "HEAD" ? undefined : obj.body);
      });
    });
    await new Promise<void>((ok) => s3.listen(0, "127.0.0.1", ok));
    nominatim = createServer((req, res) => {
      const url = new URL(req.url ?? "", "http://x");
      lookups.push({ at: Date.now(), lat: url.searchParams.get("lat") ?? "" });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ lat: url.searchParams.get("lat"), lon: url.searchParams.get("lon"), display_name: "5, улица Пушкина, Самарканд", address: { road: "улица Пушкина", house_number: "5", city: "Самарканд" } }));
    });
    await new Promise<void>((ok) => nominatim.listen(0, "127.0.0.1", ok));
    Object.assign(process.env, {
      NOMINATIM_URL: `http://127.0.0.1:${(nominatim.address() as AddressInfo).port}`,
      NOMINATIM_MIN_GAP_MS: String(GAP),
      REDIS_URL: REDIS,
      REDIS_PREFIX: PREFIX,
      STORAGE: "s3",
      S3_BUCKET: "zarify",
      S3_PREFIX: "uploads/",
      S3_ENDPOINT: `http://127.0.0.1:${(s3.address() as AddressInfo).port}`,
      S3_FORCE_PATH_STYLE: "1",
      S3_REGION: "us-east-1",
      S3_ACCESS_KEY_ID: "test",
      S3_SECRET_ACCESS_KEY: "test",
    });
    ({ app: a, prisma } = await setupApp());
    b = await createApp();
    b.useLogger(["error"]);
    await b.init();
    await Promise.all([a.listen(0), b.listen(0)]);
    // Both servers ready on Redis.
    for (let i = 0; i < 50; i++) await new Promise((r) => setTimeout(r, 20));
  });
  afterAll(async () => {
    await Promise.all([a?.close(), b?.close()]);
    await prisma?.$disconnect();
    s3?.close();
    nominatim?.close();
    if (!hasRedis) return;
    const r = new Redis(REDIS);
    const keys = await r.keys(`${PREFIX}*`);
    if (keys.length) await r.del(...keys);
    await r.quit();
    for (const k of ["NOMINATIM_URL", "NOMINATIM_MIN_GAP_MS", "REDIS_URL", "REDIS_PREFIX", "STORAGE", "S3_BUCKET", "S3_PREFIX", "S3_ENDPOINT", "S3_FORCE_PATH_STYLE", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) delete process.env[k];
  });

  it("serve a picture uploaded through the other server, from the shared bucket", async (ctx) => {
    if (!hasRedis) return ctx.skip();
    const partner = await login(a, DEMO.partner);
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore } });
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#f00" } }).png().toBuffer();
    const up = await request(a.getHttpServer()).post(`/v1/partner/stores/${store.id}/uploads`).set("Authorization", `Bearer ${partner.token}`).attach("file", png, "x.png").expect(201);
    const path = new URL(up.body.url).pathname;
    const name = path.split("/").pop()!;
    expect(bucket.get(`/zarify/uploads/${name}`)?.type).toBe("image/png");
    const got = await request(b.getHttpServer()).get(path).expect(200);
    expect(got.headers["content-type"]).toBe("image/png");
    expect(await sharp(got.body as Buffer).metadata()).toMatchObject({ format: "png", width: 2 });
    await request(b.getHttpServer()).get("/v1/files/0123456789abcdef0123456789abcdef.png").expect(404);

    // A courier's document goes to the private part of the bucket; the link made by one server works on the other.
    const u = await login(a, "+998907770101");
    await u.post("/v1/me/courier-application", { name: "Азиз", vehicle: "foot" }).expect(200);
    const jpg = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#0f0" } }).jpeg().toBuffer();
    await request(a.getHttpServer()).post("/v1/courier/documents/id_card").set("Authorization", `Bearer ${u.token}`).attach("file", jpg, "id.jpg").expect(200);
    expect([...bucket.keys()].some((k) => k.startsWith("/zarify/uploads/private/"))).toBe(true);
    const link = new URL((await u.get("/v1/courier/documents").expect(200)).body.documents[0].url);
    await request(b.getHttpServer()).get(link.pathname + link.search).expect(200);

    // A chat photo sent through one server can be attached to a message on the other.
    const chat = await request(a.getHttpServer()).post("/v1/chat/uploads").set("Authorization", `Bearer ${u.token}`).attach("file", jpg, "p.jpg").expect(201);
    await request(b.getHttpServer()).post("/v1/me/support").set("Authorization", `Bearer ${u.token}`).send({ image: chat.body.name }).expect(201);
  });

  it("share address lookups and keep to Nominatim's pace together", async (ctx) => {
    if (!hasRedis) return ctx.skip();
    lookups.length = 0;
    const one = "/v1/geo/reverse?lat=39.6522&lng=66.9605&lang=ru";
    await request(a.getHttpServer()).get(one).expect(200);
    // The other server answers the same point from Redis, without asking Nominatim again.
    expect((await request(b.getHttpServer()).get(one).expect(200)).body.street).toBe("улица Пушкина, 5");
    expect(lookups).toHaveLength(1);

    // Four other points asked at once through both servers go out one gap apart, as from one server.
    await Promise.all([a, b, a, b].map((s, i) => request(s.getHttpServer()).get(`/v1/geo/reverse?lat=39.66${i}&lng=66.96&lang=ru`).expect(200)));
    const at = lookups.slice(1).map((l) => l.at).sort((x, y) => x - y);
    expect(at).toHaveLength(4);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(GAP - 20);
  });

  it("tell clients of one server about changes made on the other", async (ctx) => {
    if (!hasRedis) return ctx.skip();
    const { WebSocket } = await import("ws");
    const portB = (b.getHttpServer().address() as AddressInfo).port;
    const partner = await login(a, DEMO.partner);
    const venue = await new Promise<{ ws: InstanceType<typeof WebSocket>; events: { id?: string }[] }>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${portB}/v1/live`);
      const events: { id?: string }[] = [];
      ws.on("open", () => ws.send(JSON.stringify({ type: "auth", token: partner.token })));
      ws.on("message", (m) => {
        const e = JSON.parse(String(m));
        if (e.type === "ready") resolve({ ws, events });
        else events.push(e);
      });
      ws.on("close", (code) => reject(new Error(`closed ${code}`)));
    });
    // The order is placed through server A; the venue's screen is connected to server B.
    const customer = await login(a, "+998907770102");
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore }, include: { items: true } });
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
    for (let i = 0; i < 50 && !venue.events.some((e) => e.id === order.id); i++) await new Promise((r) => setTimeout(r, 40));
    expect(venue.events).toContainEqual({ type: "changed", scope: "order", id: order.id });
    // Exactly once, though both servers publish through Redis.
    await new Promise((r) => setTimeout(r, 200));
    expect(venue.events.filter((e) => e.id === order.id)).toHaveLength(1);
    venue.ws.close();
  });

  it("never offer one order twice, whichever server runs dispatch", async (ctx) => {
    if (!hasRedis) return ctx.skip();
    const courier = await login(a, DEMO.courier);
    await courier.post("/v1/courier/online", { online: true }).expect(200);
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore }, include: { items: true } });
    await courier.post("/v1/courier/location", { lat: store.lat, lng: store.lng }).expect(200);
    // Clear what earlier steps left waiting, then one order for the courier to be offered.
    await prisma.courierOffer.updateMany({ where: { status: "offered" }, data: { status: "cancelled" } });
    await prisma.order.updateMany({ where: { status: { in: ["placed", "cooking", "ready"] } }, data: { status: "cancelled" } });
    const customer = await login(a, "+998907770103");
    const order = (await customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: store.items[0]!.id, quantity: 4 }], address: ADDRESS }).expect(201)).body;
    await prisma.order.update({ where: { id: order.id }, data: { status: "cooking" } });
    // Both servers' dispatch at the same moment, a few times over.
    await Promise.all([1, 2, 3].flatMap(() => [a.get(DispatchService).tick(), b.get(DispatchService).tick(), a.get(DispatchService).offer(order.id), b.get(DispatchService).offer(order.id)]));
    expect(await prisma.courierOffer.count({ where: { orderId: order.id, status: "offered" } })).toBe(1);
    await courier.post("/v1/courier/online", { online: false }).expect(200);
  });
});
