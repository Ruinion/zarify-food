import type { INestApplication } from "@nestjs/common";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { login, setupApp } from "./helpers";

/** What the stand-in for Expo answers about each message, by the phone's token. */
const TICKETS: Record<string, object> = {
  "ExponentPushToken[good]": { status: "ok", id: "r-good" },
  "ExponentPushToken[slow]": { status: "ok", id: "r-slow" },
  "ExponentPushToken[nokey]": { status: "ok", id: "r-nokey" },
  "ExponentPushToken[gone]": { status: "error", details: { error: "DeviceNotRegistered" } },
};
const RECEIPTS = { "r-good": { status: "ok" }, "r-nokey": { status: "error", details: { error: "InvalidCredentials" } } };

describe("a test notification to one's own phones", () => {
  let app: INestApplication;
  let expo: Server;
  const saved = { ...process.env };

  beforeAll(async () => {
    expo = createServer(async (req, res) => {
      let raw = "";
      for await (const c of req) raw += c;
      const body = JSON.parse(raw);
      const data = req.url === "/send" ? body.map((m: { to: string }) => TICKETS[m.to]) : RECEIPTS;
      res.setHeader("content-type", "application/json").end(JSON.stringify({ data }));
    });
    await new Promise<void>((r) => expo.listen(0, r));
    process.env.PUSH_RECEIPT_WAIT_MS = "10";
    ({ app } = await setupApp());
    delete process.env.PUSH;
    process.env.EXPO_PUSH_URL = `http://localhost:${(expo.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    process.env = saved;
    await app.close();
    expo.close();
  });

  it("says how far it got on each phone, and forgets one that is gone", async () => {
    const u = await login(app, "+998901110077");
    const test = async () => (await u.post("/v1/me/push-token/test").expect(200)).body as { phones: number; results: string[] };
    expect(await test()).toEqual({ phones: 0, results: [] });
    for (const token of Object.keys(TICKETS)) await u.post("/v1/me/push-token", { token, platform: "android" }).expect(200);
    const first = await test();
    expect(first.phones).toBe(4);
    expect([...first.results].sort()).toEqual(["DeviceNotRegistered", "InvalidCredentials", "delivered", "pending"]);
    expect((await test()).phones).toBe(3);
  });

  it("says when Expo cannot be reached", async () => {
    process.env.EXPO_PUSH_URL = "http://localhost:1";
    const u = await login(app, "+998901110078");
    await u.post("/v1/me/push-token", { token: "ExponentPushToken[other]", platform: "android" }).expect(200);
    expect((await u.post("/v1/me/push-token/test").expect(200)).body).toEqual({ phones: 1, results: ["expo_unreachable"] });
  });
});
