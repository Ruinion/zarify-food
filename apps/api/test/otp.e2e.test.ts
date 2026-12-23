import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { fixedOtpCode, isRussianNumber, otpRoute, preferredChannel, readHistory, reviewOtpCode, verificationIdIn, type PreludeHistory } from "../src/auth/otp";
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

  it("sends OTP_PRELUDE_PHONES through Prelude even from Russia, and no other Russian number", () => {
    const env = { NODE_ENV: "production", PRELUDE_API_KEY: "k", OTP_PRELUDE_PHONES: "+79161234567" };
    expect(otpRoute("+79161234567", env)).toBe("prelude");
    expect(otpRoute("+79161234568", env)).toBe("off");
    expect(otpRoute("+79161234567", { ...env, PRELUDE_API_KEY: "" })).toBe("off");
    expect(otpRoute("+79161234568", { ...env, OTP_PRELUDE_PHONES: "" })).toBe("off");
  });

  it("asks for WhatsApp first in Afghanistan, or what OTP_PREFERRED_CHANNELS says", () => {
    expect(preferredChannel("+93701234567", {})).toBe("whatsapp");
    expect(preferredChannel("+998901234567", {})).toBeUndefined();
    const env = { OTP_PREFERRED_CHANNELS: "+99=viber, +992=telegram,+93=pigeon,junk" };
    expect(preferredChannel("+992901234567", env)).toBe("telegram");
    expect(preferredChannel("+998901234567", env)).toBe("viber");
    expect(preferredChannel("+93701234567", env)).toBeUndefined();
    expect(preferredChannel("+93701234567", { OTP_PREFERRED_CHANNELS: "" })).toBeUndefined();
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

  it("logs codes in production for OTP_LOG_PHONES only, and only until Prelude has a key", () => {
    const env = { NODE_ENV: "production", OTP_LOG_PHONES: "+998000000000, +79160000000" };
    expect(otpRoute("+998000000000", env)).toBe("log");
    expect(otpRoute("+79160000000", env)).toBe("log");
    expect(otpRoute("+998901234567", env)).toBe("off");
    expect(otpRoute("+99800000000", env)).toBe("off");
    expect(otpRoute("+998000000000", { ...env, PRELUDE_API_KEY: "k" })).toBe("prelude");
  });

  it("gives OTP_LOG_PHONES the fixed OTP_FIXED_CODE, and nobody else", () => {
    const env = { NODE_ENV: "production", OTP_LOG_PHONES: "+998000000000", OTP_FIXED_CODE: "7391" };
    expect(fixedOtpCode("+998000000000", env)).toBe("7391");
    expect(fixedOtpCode("+998901234567", env)).toBeUndefined();
    expect(fixedOtpCode("+998000000000", { ...env, PRELUDE_API_KEY: "k" })).toBeUndefined();
    expect(fixedOtpCode("+998000000000", { ...env, NODE_ENV: "development" })).toBeUndefined();
    expect(fixedOtpCode("+998000000000", { ...env, OTP_FIXED_CODE: "35" })).toBeUndefined();
    expect(fixedOtpCode("+998000000000", { ...env, OTP_FIXED_CODE: "" })).toBeUndefined();
  });
});

describe("the operator's fixed code before Prelude", () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const http = () => request(app.getHttpServer());
  const saved = { ...process.env };
  const phone = "+998000000000";

  beforeAll(async () => {
    ({ app, prisma } = await setupApp());
    delete process.env.OTP_DEV_CODE;
    delete process.env.PRELUDE_API_KEY;
    Object.assign(process.env, { NODE_ENV: "production", OTP_LOG_PHONES: phone, OTP_FIXED_CODE: "7391" });
  });
  afterAll(async () => {
    process.env = saved;
    await app.close();
    await prisma.$disconnect();
  });

  it("signs the operator's number in with it in production, while other numbers get no code", async () => {
    await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
    expect((await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(400)).body.code).toBe("otp_invalid");
    const ok = await http().post("/v1/auth/otp/verify").send({ phone, code: "7391" }).expect(200);
    expect(ok.body.token).toBeTruthy();
    expect((await http().post("/v1/auth/otp/request").send({ phone: "+998901112255" }).expect(503)).body.code).toBe("otp_unavailable");
  });
});

describe("store review accounts", () => {
  it("give OTP_REVIEW_PHONES the OTP_REVIEW_CODE in production, also once Prelude has a key", () => {
    const env = { NODE_ENV: "production", OTP_REVIEW_PHONES: "+998000000001, +998000000002", OTP_REVIEW_CODE: "4242" };
    expect(reviewOtpCode("+998000000001", env)).toBe("4242");
    expect(reviewOtpCode("+998000000002", { ...env, PRELUDE_API_KEY: "k" })).toBe("4242");
    expect(reviewOtpCode("+998901234567", env)).toBeUndefined();
    expect(reviewOtpCode("+998000000001", { ...env, NODE_ENV: "development" })).toBeUndefined();
    expect(reviewOtpCode("+998000000001", { ...env, OTP_REVIEW_CODE: "42" })).toBeUndefined();
    expect(reviewOtpCode("+998000000001", { ...env, OTP_REVIEW_CODE: "" })).toBeUndefined();
  });

  describe("signing in", () => {
    let app: INestApplication;
    let prisma: PrismaClient;
    const http = () => request(app.getHttpServer());
    const saved = { ...process.env };
    const phone = "+998000000001";

    beforeAll(async () => {
      ({ app, prisma } = await setupApp());
      delete process.env.OTP_DEV_CODE;
      delete process.env.PRELUDE_API_KEY;
      delete process.env.OTP_LOG_PHONES;
      Object.assign(process.env, { NODE_ENV: "production", OTP_REVIEW_PHONES: `${phone},${DEMO.admin}`, OTP_REVIEW_CODE: "4242" });
    });
    afterAll(async () => {
      process.env = saved;
      await app.close();
      await prisma.$disconnect();
    });

    it("signs a review number in with the review code, and never an admin's number", async () => {
      await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
      expect((await http().post("/v1/auth/otp/verify").send({ phone, code: "1234" }).expect(400)).body.code).toBe("otp_invalid");
      expect((await http().post("/v1/auth/otp/verify").send({ phone, code: "4242" }).expect(200)).body.token).toBeTruthy();
      // The admin's number gets the normal route, which here (no Prelude) sends nothing.
      expect((await http().post("/v1/auth/otp/request").send({ phone: DEMO.admin }).expect(503)).body.code).toBe("otp_unavailable");
    });

    it("lets reviewers share a number: more codes a day than anyone else, but not without end", async () => {
      const earlier = (n: number) => prisma.otpCode.createMany({ data: Array.from({ length: n }, () => ({ phone, provider: "local", expiresAt: new Date(), createdAt: new Date(Date.now() - 3600_000) })) });
      await prisma.otpCode.deleteMany({ where: { phone } });
      await earlier(39);
      await http().post("/v1/auth/otp/request").send({ phone }).expect(200);
      await prisma.otpCode.deleteMany({ where: { phone, createdAt: { gt: new Date(Date.now() - 60_000) } } });
      await earlier(1);
      expect((await http().post("/v1/auth/otp/request").send({ phone }).expect(429)).body.code).toBe("otp_daily_limit");
    });
  });
});

/** One message of a verification's history, as Prelude's history API lists it. */
const attempt = (channel: string, delivery: string, at = "2026-12-12T10:00:05Z") => ({
  type: "attempt",
  attempt: { id: `att_${channel}`, created_at: "2026-12-12T10:00:00Z", channel, status: "succeeded", delivery_status: delivery, delivery_events: [{ received_at: at, status: delivery }] },
});

describe("Prelude's delivery reports", () => {
  it("count a code delivered once any message arrived, and undeliverable only when the last did not", () => {
    const h = (events: object[], status = "sent"): PreludeHistory => ({ id: "vrf_1", status, lifecycle: { events: [{ type: "create", create: {} }, ...events] as never, total_cost: { amount: "0.0123", currency: "EUR" } } });
    expect(readHistory(h([attempt("telegram", "undeliverable"), attempt("sms", "delivered", "2026-12-12T10:01:00Z")], "converted"))).toEqual({
      delivery: "delivered",
      deliveredAt: new Date("2026-12-12T10:01:00Z"),
      channel: "sms",
      sends: 2,
      outcome: "converted",
      cost: "0.0123",
      costCurrency: "EUR",
    });
    expect(readHistory(h([attempt("telegram", "undeliverable"), attempt("sms", "in_transit")]))).toMatchObject({ delivery: "pending", channel: "sms", sends: 2, deliveredAt: null });
    expect(readHistory(h([attempt("telegram", "read"), attempt("sms", "undeliverable")]))).toMatchObject({ delivery: "delivered", channel: "telegram" });
    expect(readHistory(h([attempt("whatsapp", "undeliverable")]))).toMatchObject({ delivery: "undeliverable", channel: "whatsapp", sends: 1 });
    // A message that failed to go out, with no delivery report yet; the finer delivery events when the report is "unknown".
    expect(readHistory(h([{ type: "attempt", attempt: { channel: "sms", status: "failed" } }]))).toMatchObject({ delivery: "undeliverable" });
    expect(readHistory(h([{ type: "attempt", attempt: { channel: "sms", delivery_status: "unknown", delivery_events: [{ received_at: "2026-12-12T10:00:09Z", status: "expired" }] } }]))).toMatchObject({ delivery: "undeliverable" });
    // Nothing sent yet: nothing to say.
    expect(readHistory({ id: "vrf_1", status: "sent" })).toMatchObject({ delivery: null, sends: 0, channel: null, cost: null });
  });

  it("find the verification in a webhook whatever its shape", () => {
    expect(verificationIdIn({ id: "evt_1", type: "verify.delivery_status", payload: { verification_id: "vrf_01jc0t6fwwfgfsq1md24mhyztj", status: "delivered" } })).toBe("vrf_01jc0t6fwwfgfsq1md24mhyztj");
    expect(verificationIdIn({ data: { verification: { id: "vrf_abc" } } })).toBe("vrf_abc");
    expect(verificationIdIn({ id: "evt_1", payload: { note: "vrf_ is a prefix" } })).toBeNull();
    expect(verificationIdIn(null)).toBeNull();
  });
});

/** A stand-in for Prelude's Verify API: the code for every number is 4321. */
function fakePrelude() {
  const calls: { path: string; auth?: string; body: any }[] = [];
  /** History by verification id; one that is not set answers 404. */
  const history = new Map<string, object>();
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
      const h = req.method === "GET" && req.url?.startsWith("/v2/verification/phone/history/") ? history.get(decodeURIComponent(req.url.slice(31))) : undefined;
      if (h) return send(200, h);
      send(404, { code: "not_found" });
    });
  });
  return {
    calls,
    history,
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
    const r = await http().post("/v1/auth/otp/request").set("User-Agent", "ShaeenAdoltTest/1.0").send({ phone, locale: "uz", platform: "android" }).expect(200);
    expect(r.body).toEqual({ resendAfterSec: 60, channel: "telegram", requestId: expect.any(String) });
    const start = prelude.calls[0]!;
    expect(start.path).toBe("/v2/verification");
    expect(start.auth).toBe("Bearer test-key");
    expect(start.body.target).toEqual({ type: "phone_number", value: phone });
    expect(start.body.options).toMatchObject({ code_size: 4, locale: "uz" });
    expect(start.body.signals).toMatchObject({ device_platform: "android", user_agent: "ShaeenAdoltTest/1.0", existing_user: false });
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

  it("signs an Afghan number in however it is typed, WhatsApp first", async () => {
    await http().post("/v1/auth/otp/request").send({ phone: "+93 070 111 2233", locale: "fa" }).expect(200);
    expect(prelude.calls[0]!.body.target.value).toBe("+93701112233");
    expect(prelude.calls[0]!.body.options).toMatchObject({ preferred_channel: "whatsapp", locale: "fa" });
    const ok = await http().post("/v1/auth/otp/verify").send({ phone: "+۹۳۷۰۱۱۱۲۲۳۳", code: "4321" }).expect(200);
    expect(ok.body.user.phone).toBe("+93701112233");
    // Elsewhere Prelude picks the channel.
    await http().post("/v1/auth/otp/request").send({ phone: "+992901112233" }).expect(200);
    expect(prelude.calls.at(-1)!.body.options.preferred_channel).toBeUndefined();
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

  it("follows the message's delivery: asked by the app, then told by Prelude's webhook", async () => {
    const phone = "+998901113344";
    const vrf = `vrf_${phone}`;
    const { requestId } = (await http().post("/v1/auth/otp/request").send({ phone }).expect(200)).body;
    const pulls = () => prelude.calls.filter((c) => c.path.startsWith("/v2/verification/phone/history/")).length;

    // No webhook yet: the app's check asks Prelude itself, at most every 10 seconds.
    prelude.history.set(vrf, { id: vrf, status: "sent", lifecycle: { events: [attempt("telegram", "in_transit")] } });
    expect((await http().get(`/v1/auth/otp/${requestId}`).expect(200)).body).toEqual({ delivery: "pending", channel: "telegram" });
    expect((await http().get(`/v1/auth/otp/${requestId}`).expect(200)).body.delivery).toBe("pending");
    expect(pulls()).toBe(1);
    await http().get("/v1/auth/otp/nope").expect(404);

    // The webhook needs its token, configured.
    const event = { id: "evt_1", type: "verify.delivery_status", payload: { verification_id: vrf, channel: "sms", status: "delivered" } };
    await http().post("/v1/webhooks/prelude?token=t0k3n").send(event).expect(404);
    process.env.PRELUDE_WEBHOOK_TOKEN = "t0k3n";
    try {
      await http().post("/v1/webhooks/prelude?token=wrong").send(event).expect(403);
      await http().post("/v1/webhooks/prelude").send(event).expect(403);
      // Telegram could not deliver it; Prelude moved on to SMS, which arrived. What is kept comes from Prelude's history, not the event.
      prelude.history.set(vrf, { id: vrf, status: "pending_check", lifecycle: { events: [attempt("telegram", "undeliverable"), attempt("sms", "delivered", "2026-12-12T10:02:00Z")], total_cost: { amount: "0.031", currency: "EUR" } } });
      expect((await http().post("/v1/webhooks/prelude?token=t0k3n").send(event).expect(200)).body).toEqual({ ok: true, matched: true });
      expect(await prisma.otpCode.findFirstOrThrow({ where: { phone } })).toMatchObject({ delivery: "delivered", channel: "sms", sends: 2, outcome: "pending_check", cost: "0.031", costCurrency: "EUR", deliveredAt: new Date("2026-12-12T10:02:00Z") });
      // Events about verifications that are not ours are fine and change nothing.
      expect((await http().post("/v1/webhooks/prelude?token=t0k3n").send({ payload: { verification_id: "vrf_other" } }).expect(200)).body).toEqual({ ok: true, matched: false });
      expect((await http().post("/v1/webhooks/prelude?token=t0k3n").send({ type: "ping" }).expect(200)).body.matched).toBe(false);
    } finally {
      delete process.env.PRELUDE_WEBHOOK_TOKEN;
    }
    const before = pulls();
    expect((await http().get(`/v1/auth/otp/${requestId}`).expect(200)).body).toEqual({ delivery: "delivered", channel: "sms" });
    expect(pulls()).toBe(before);

    // A number whose messages all fail: the app says so.
    const lost = "+998901113355";
    const second = (await http().post("/v1/auth/otp/request").send({ phone: lost }).expect(200)).body.requestId;
    prelude.history.set(`vrf_${lost}`, { id: `vrf_${lost}`, status: "sent", lifecycle: { events: [attempt("telegram", "undeliverable"), attempt("sms", "undeliverable")] } });
    expect((await http().get(`/v1/auth/otp/${second}`).expect(200)).body).toEqual({ delivery: "undeliverable", channel: "sms" });

    // Admins see how codes fare per channel.
    const admin = "+998111111111";
    await http().post("/v1/auth/otp/request").send({ phone: admin }).expect(200);
    const token = (await http().post("/v1/auth/otp/verify").send({ phone: admin, code: "4321" }).expect(200)).body.token;
    const stats = (await http().get("/v1/admin/sign-in-codes?days=1").set("Authorization", `Bearer ${token}`).expect(200)).body;
    expect(stats.days).toBe(1);
    expect(stats.channels.find((c: { channel: string }) => c.channel === "sms")).toEqual({ channel: "sms", sent: 2, delivered: 1, undeliverable: 1, pending: 0, signedIn: 0 });
    expect(stats.cost).toEqual([{ currency: "EUR", amount: 0.031 }]);
    await http().get("/v1/admin/sign-in-codes").expect(401);
  });

  it("rejects an unknown language or platform", async () => {
    await http().post("/v1/auth/otp/request").send({ phone: "+998901119900", locale: "de" }).expect(400);
    await http().post("/v1/auth/otp/request").send({ phone: "+998901119900", platform: "symbian" }).expect(400);
  });
});
