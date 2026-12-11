import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { isRussianNumber, otpRoute } from "../src/auth/otp";
import { setupApp } from "./helpers";

describe("which provider sends a code", () => {
  it("tells Russian numbers from Kazakh ones", () => {
    expect(isRussianNumber("+79161234567")).toBe(true);
    expect(isRussianNumber("+74951234567")).toBe(true);
    expect(isRussianNumber("+77011234567")).toBe(false); // Kazakhstan
    expect(isRussianNumber("+76001234567")).toBe(false); // Kazakhstan
    expect(isRussianNumber("+998901234567")).toBe(false);
  });

  it("sends every country but Russia through Prelude once it has a key", () => {
    const env = { NODE_ENV: "production", PRELUDE_API_KEY: "k" };
    for (const phone of ["+998901234567", "+992901234567", "+93701234567", "+905321234567", "+77011234567"]) expect(otpRoute(phone, env)).toBe("prelude");
    expect(otpRoute("+79161234567", env)).toBe("off");
    expect(otpRoute("+79161234567", { ...env, OTP_PROVIDER_RU: "prelude" })).toBe("prelude");
  });

  it("never logs codes in production", () => {
    expect(otpRoute("+998901234567", { NODE_ENV: "production" })).toBe("off");
    expect(otpRoute("+998901234567", { NODE_ENV: "production", OTP_PROVIDER: "log" })).toBe("off");
    expect(otpRoute("+79161234567", { NODE_ENV: "production", OTP_PROVIDER_RU: "log" })).toBe("off");
    // Development logs codes unless told otherwise.
    expect(otpRoute("+998901234567", {})).toBe("log");
    expect(otpRoute("+79161234567", {})).toBe("log");
    expect(otpRoute("+998901234567", { OTP_PROVIDER: "off" })).toBe("off");
  });
});

/** A stand-in for Prelude's Verify API: the code for every number is 4321. */
function fakePrelude() {
  const calls: { path: string; auth?: string; body: any }[] = [];
  let down = false;
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      calls.push({ path: req.url ?? "", auth: req.headers.authorization, body });
      const send = (status: number, json: object) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(json));
      if (down) return send(502, { code: "internal_error", message: "upstream" });
      const phone: string = body.target?.value ?? "";
      if (req.url === "/v2/verification") {
        if (phone.endsWith("0000")) return send(400, { code: "invalid_phone_number", message: "not a phone number" });
        if (phone.endsWith("6666")) return send(200, { id: "vrf_b", status: "blocked", reason: "suspicious", method: "message" });
        if (phone.endsWith("7777")) return send(200, { id: "vrf_r", status: "blocked", reason: "repeated_attempts", method: "message" });
        return send(200, { id: `vrf_${phone}`, status: "success", method: "message", channels: phone.startsWith("+90") ? ["whatsapp", "sms"] : ["telegram", "sms"] });
      }
      if (req.url === "/v2/verification/check") {
        if (phone.endsWith("5555")) return send(200, { status: "expired_or_not_found" });
        return send(200, { id: `vrf_${phone}`, status: body.code === "4321" ? "success" : "failure" });
      }
      send(404, { code: "not_found" });
    });
  });
  return {
    calls,
    setDown: (v: boolean) => (down = v),
    listen: () => new Promise<string>((ok) => server.listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${(server.address() as AddressInfo).port}`))),
    close: () => new Promise<void>((ok) => (server as Server).close(() => ok())),
  };
}

describe("sign-in codes through Prelude", () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const prelude = fakePrelude();
  const http = () => request(app.getHttpServer());
  const saved = { ...process.env };

  beforeAll(async () => {
    ({ app, prisma } = await setupApp());
    const url = await prelude.listen();
    delete process.env.OTP_DEV_CODE;
    Object.assign(process.env, { PRELUDE_API_KEY: "test-key", PRELUDE_API_URL: url, OTP_PROVIDER_RU: "off" });
  });
  afterAll(async () => {
    process.env = saved;
    await prelude.close();
    await app.close();
    await prisma.$disconnect();
  });
  beforeEach(() => {
    prelude.calls.length = 0;
    prelude.setDown(false);
  });

  it("sends the code through Prelude, says where it went and checks it there", async () => {
    const phone = "+998901112233";
    const r = await http().post("/v1/auth/otp/request").set("User-Agent", "ZarifyTest/1.0").send({ phone, locale: "uz", platform: "android" }).expect(200);
    expect(r.body).toEqual({ resendAfterSec: 60, channel: "telegram" });
    const start = prelude.calls[0]!;
    expect(start.path).toBe("/v2/verification");
    expect(start.auth).toBe("Bearer test-key");
    expect(start.body.target).toEqual({ type: "phone_number", value: phone });
    expect(start.body.options).toMatchObject({ code_size: 4, locale: "uz" });
    expect(start.body.signals).toMatchObject({ device_platform: "android", user_agent: "ZarifyTest/1.0", existing_user: false });
    expect(start.body.signals.ip).toBeTruthy();
    // No code of ours is stored: Prelude keeps it.
    const row = await prisma.otpCode.findFirstOrThrow({ where: { phone } });
    expect(row).toMatchObject({ provider: "prelude", codeHash: null, channel: "telegram", externalId: `vrf_${phone}` });

    const wrong = await http().post("/v1/auth/otp/verify").send({ phone, code: "1111" }).expect(400);
    expect(wrong.body).toMatchObject({ code: "otp_invalid", attemptsLeft: 4 });
    expect(prelude.calls[1]).toMatchObject({ path: "/v2/verification/check", body: { target: { value: phone }, code: "1111" } });
    const ok = await http().post("/v1/auth/otp/verify").send({ phone, code: "4321" }).expect(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.isNew).toBe(true);
    // The code is used up.
    await http().post("/v1/auth/otp/verify").send({ phone, code: "4321" }).expect(400);
  });

  it("tells Prelude a known number signs in again", async () => {
    const phone = "+998901112244";
    await prisma.user.create({ data: { phone, name: "Dilnoza" } });
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    expect(prelude.calls[0]!.body.signals.existing_user).toBe(true);
    expect(prelude.calls[0]!.body.options.locale).toBeUndefined();
  });

  it("uses Prelude for Turkey and Kazakhstan too", async () => {
    const tr = await http().post("/v1/auth/otp/request").send({ phone: "+905321112233", locale: "tr" }).expect(200);
    expect(tr.body.channel).toBe("whatsapp");
    await http().post("/v1/auth/otp/request").send({ phone: "+77011112233" }).expect(200);
    expect(prelude.calls).toHaveLength(2);
  });

  it("keeps Russian numbers away from Prelude", async () => {
    const r = await http().post("/v1/auth/otp/request").send({ phone: "+79161112233" }).expect(503);
    expect(r.body.code).toBe("otp_unavailable");
    expect(prelude.calls).toHaveLength(0);
    expect(await prisma.otpCode.count({ where: { phone: "+79161112233" } })).toBe(0);
  });

  it("turns Prelude's refusals into codes the apps translate", async () => {
    expect((await http().post("/v1/auth/otp/request").send({ phone: "+998901110000" }).expect(400)).body.code).toBe("phone_invalid");
    expect((await http().post("/v1/auth/otp/request").send({ phone: "+998901116666" }).expect(400)).body.code).toBe("otp_blocked");
    expect((await http().post("/v1/auth/otp/request").send({ phone: "+998901117777" }).expect(429)).body.code).toBe("rate_limited");
    // Nothing was sent, so nothing counts towards the resend wait.
    expect(await prisma.otpCode.count({ where: { phone: { in: ["+998901110000", "+998901116666", "+998901117777"] } } })).toBe(0);
  });

  it("lets the user try again at once when Prelude is down", async () => {
    const phone = "+998901118899";
    prelude.setDown(true);
    expect((await http().post("/v1/auth/otp/request").send({ phone }).expect(503)).body.code).toBe("otp_provider_error");
    prelude.setDown(false);
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    prelude.setDown(true);
    expect((await http().post("/v1/auth/otp/verify").send({ phone, code: "4321" }).expect(503)).body.code).toBe("otp_provider_error");
    prelude.setDown(false);
    await http().post("/v1/auth/otp/verify").send({ phone, code: "4321" }).expect(200);
  });

  it("answers otp_expired when Prelude no longer knows the code", async () => {
    const phone = "+998901115555";
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    expect((await http().post("/v1/auth/otp/verify").send({ phone, code: "4321" }).expect(400)).body.code).toBe("otp_expired");
  });

  it("rejects an unknown language or platform", async () => {
    await http().post("/v1/auth/otp/request").send({ phone: "+998901119900", locale: "de" }).expect(400);
    await http().post("/v1/auth/otp/request").send({ phone: "+998901119900", platform: "symbian" }).expect(400);
  });
});
