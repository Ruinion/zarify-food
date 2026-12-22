import type { INestApplication } from "@nestjs/common";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import Redis from "ioredis";
import request from "supertest";
import { seed } from "../prisma/seed";
import { createApp } from "../src/main";

export const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://zarify:zarify@localhost:5432/zarify_test?schema=public";

export async function setupApp() {
  if (!/_test\b|zarify_test/.test(TEST_DB)) throw new Error("setupApp truncates tables: use a test database");
  process.env.DATABASE_URL = TEST_DB;
  process.env.JWT_SECRET = "test-secret";
  process.env.OTP_DEV_CODE = "1234";
  process.env.RATE_LIMITS = "off"; // one IP signs in hundreds of test users; limits have their own test
  process.env.PUSH = "log"; // keep notifications in PushService.outbox
  process.env.UPLOAD_DIR = join(tmpdir(), "zarify-test-uploads");
  process.env.BACKGROUND_TICKS = "off"; // tests call dispatch and scheduled-order ticks themselves
  process.env.ROUTING ??= "off"; // no road routes unless a test brings its own router
  const prisma = new PrismaClient({ datasourceUrl: TEST_DB });
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await seed(prisma);
  // Tests run at any hour: venues are always open unless a test sets hours itself.
  // They also count with the menu's full prices, unless a test sets a discount.
  await prisma.store.updateMany({ data: { hours: Prisma.DbNull, discountPercent: 0 } });
  sessions.clear();
  const app = await createApp();
  app.useLogger(["error"]);
  await app.init();
  return { app, prisma };
}

const sessions = new Map<string, { token: string; user: { id: string } }>();

/**
 * Sign in through the real OTP flow (dev code) and return an authorized request helper.
 * Sessions are reused per phone, as an app would, because codes can be re-sent only once a minute.
 */
export async function login(app: INestApplication, phone: string) {
  let session = sessions.get(phone);
  if (!session) {
    await request(app.getHttpServer()).post("/v1/auth/otp/request").send({ phone }).expect(200);
    const res = await request(app.getHttpServer()).post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(200);
    session = { token: res.body.token, user: res.body.user };
    sessions.set(phone, session);
  }
  const { token } = session;
  const server = app.getHttpServer();
  return {
    token,
    user: session.user,
    get: (url: string) => request(server).get(url).set("Authorization", `Bearer ${token}`),
    post: (url: string, body: object = {}) => request(server).post(url).set("Authorization", `Bearer ${token}`).send(body),
    put: (url: string, body: object = {}) => request(server).put(url).set("Authorization", `Bearer ${token}`).send(body),
    patch: (url: string, body: object = {}) => request(server).patch(url).set("Authorization", `Bearer ${token}`).send(body),
    delete: (url: string) => request(server).delete(url).set("Authorization", `Bearer ${token}`),
  };
}

/** A Shaeen Adolt courier an admin added and approved, with the documents that takes. */
export async function zarifyCourier(admin: Awaited<ReturnType<typeof login>>, prisma: PrismaClient, body: object) {
  const { userId } = (await admin.post("/v1/admin/couriers", body).expect(201)).body as { userId: string };
  await prisma.courierDocument.createMany({ data: (["id_card", "selfie"] as const).map((kind) => ({ courierId: userId, kind, file: `${kind}.jpg`, status: "approved" as const })) });
  await admin.patch(`/v1/admin/couriers/${userId}`, { status: "active" }).expect(200);
  return userId;
}

export const TEST_REDIS = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6379/15";

/** Whether the test Redis answers. On CI it must: a missing Redis fails instead of skipping its tests. */
export async function redisUp(): Promise<boolean> {
  const r = new Redis(TEST_REDIS, { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null });
  r.on("error", () => undefined); // answered below
  try {
    await r.connect();
    return (await r.ping()) === "PONG";
  } catch {
    if (process.env.CI) throw new Error(`Redis is needed at ${TEST_REDIS} (TEST_REDIS_URL)`);
    return false;
  } finally {
    r.disconnect();
  }
}
