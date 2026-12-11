import type { NextFunction, Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { defaultRules, RateLimiter, rateLimit } from "../src/common/rate-limit";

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

  it("limits code requests per IP and answers 429 rate_limited with Retry-After", () => {
    const mw = rateLimit(defaultRules());
    const call = (ip: string, path = "/v1/auth/otp/request") => {
      const out: { status?: number; body?: unknown; headers: Record<string, string>; next: boolean } = { headers: {}, next: false };
      const res = {
        setHeader: (k: string, v: string) => void (out.headers[k] = v),
        status(s: number) {
          out.status = s;
          return this;
        },
        json: (b: unknown) => void (out.body = b),
      } as unknown as Response;
      mw({ method: "POST", path, ip } as Request, res, (() => void (out.next = true)) as NextFunction);
      return out;
    };
    for (let i = 0; i < 5; i++) expect(call("1.1.1.1").next).toBe(true);
    const blocked = call("1.1.1.1");
    expect(blocked.next).toBe(false);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: "rate_limited" });
    expect(Number(blocked.headers["Retry-After"])).toBeGreaterThan(800);
    expect(call("2.2.2.2").next).toBe(true); // other IPs are not affected
    expect(call("1.1.1.1", "/v1/stores").next).toBe(true); // nor other endpoints
  });
});
