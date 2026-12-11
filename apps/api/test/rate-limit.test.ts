import type { NextFunction, Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { defaultRules, RateLimiter, rateLimit } from "../src/common/rate-limit";
import { RedisService } from "../src/common/redis";

import { redisUp, TEST_REDIS as REDIS } from "./helpers";

/** Call a rate-limit middleware like Express would; answers what it did. */
async function call(mw: ReturnType<typeof rateLimit>, ip: string, path = "/v1/auth/otp/request") {
  const out: { status?: number; body?: unknown; headers: Record<string, string>; next: boolean } = { headers: {}, next: false };
  const res = {
    setHeader: (k: string, v: string) => void (out.headers[k] = v),
    status(s: number) {
      out.status = s;
      return this;
    },
    json: (b: unknown) => void (out.body = b),
  } as unknown as Response;
  await mw({ method: "POST", path, ip } as Request, res, (() => void (out.next = true)) as NextFunction);
  return out;
}

describe("rate limits", () => {
  it("counts per key in fixed windows", () => {
    const l = new RateLimiter(2, 1000);
    expect(l.hit("a", 0).ok).toBe(true);
    expect(l.hit("a", 10).ok).toBe(true);
    const third = l.hit("a", 20);
    expect(third).toEqual({ ok: false, retryAfterSec: 1 });
    expect(l.hit("b", 20).ok).toBe(true);
    expect(l.hit("a", 1000).ok).toBe(true); // new window
  });

  it("limits code requests per IP and answers 429 rate_limited with Retry-After", async () => {
    const mw = rateLimit(defaultRules());
    for (let i = 0; i < 5; i++) expect((await call(mw, "1.1.1.1")).next).toBe(true);
    const blocked = await call(mw, "1.1.1.1");
    expect(blocked.next).toBe(false);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: "rate_limited" });
    expect(Number(blocked.headers["Retry-After"])).toBeGreaterThan(800);
    expect((await call(mw, "2.2.2.2")).next).toBe(true); // other IPs are not affected
    expect((await call(mw, "1.1.1.1", "/v1/stores")).next).toBe(true); // nor other endpoints
  });

  it("are shared by all API servers through Redis, and fall back to memory without it", async (ctx) => {
    if (!(await redisUp())) return ctx.skip();
    const env = { url: process.env.REDIS_URL, prefix: process.env.REDIS_PREFIX };
    process.env.REDIS_URL = REDIS;
    process.env.REDIS_PREFIX = `rl${Date.now()}:`;
    // Two servers: their own rules (and memory), one Redis.
    const [ra, rb] = [new RedisService(), new RedisService()];
    try {
      for (let i = 0; i < 50 && !(ra.ready && rb.ready); i++) await new Promise((r) => setTimeout(r, 20));
      const [a, b] = [rateLimit(defaultRules(), ra), rateLimit(defaultRules(), rb)];
      for (let i = 0; i < 5; i++) expect((await call(i % 2 ? a : b, "3.3.3.3")).next).toBe(true);
      // The sixth code request is refused whichever server it reaches.
      expect((await call(a, "3.3.3.3")).status).toBe(429);
      const onB = await call(b, "3.3.3.3");
      expect(onB.status).toBe(429);
      expect(Number(onB.headers["Retry-After"])).toBeLessThanOrEqual(15 * 60);
      expect((await call(b, "4.4.4.4")).next).toBe(true);

      // Redis goes away: each server counts on its own instead of refusing or failing requests.
      ra.client!.disconnect();
      for (let i = 0; i < 5; i++) expect((await call(a, "5.5.5.5")).next).toBe(true);
      expect((await call(a, "5.5.5.5")).status).toBe(429);
    } finally {
      await Promise.all([ra.onModuleDestroy(), rb.onModuleDestroy()]);
      process.env.REDIS_URL = env.url;
      process.env.REDIS_PREFIX = env.prefix;
      if (env.url === undefined) delete process.env.REDIS_URL;
      if (env.prefix === undefined) delete process.env.REDIS_PREFIX;
    }
  });
});
