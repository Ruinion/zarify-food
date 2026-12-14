import type { NextFunction, Request, Response } from "express";
import type { RedisService } from "./redis";

type Hit = { ok: boolean; retryAfterSec: number };

/** Fixed-window counters per key, kept in this server's memory. */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  private lastSweep = 0;

  constructor(
    readonly limit: number,
    readonly windowMs: number,
  ) {}

  /** Count one request for `key`; `ok` is false once the window's limit is passed. */
  hit(key: string, now = Date.now()): Hit {
    this.sweep(now);
    let h = this.hits.get(key);
    if (!h || h.resetAt <= now) {
      h = { count: 0, resetAt: now + this.windowMs };
      this.hits.set(key, h);
    }
    h.count++;
    return { ok: h.count <= this.limit, retryAfterSec: Math.max(1, Math.ceil((h.resetAt - now) / 1000)) };
  }

  private sweep(now: number) {
    if (now - this.lastSweep < this.windowMs) return;
    this.lastSweep = now;
    for (const [k, h] of this.hits) if (h.resetAt <= now) this.hits.delete(k);
  }
}

/**
 * The same counters in Redis, shared by every API server. Windows are aligned to the clock
 * (a key per window), so all servers count into the same one. If Redis does not answer, the
 * server counts in its own memory until it does.
 */
export async function redisHit(redis: RedisService, fallback: RateLimiter, key: string, now = Date.now()): Promise<Hit> {
  if (!redis.ready) return fallback.hit(key, now);
  const { limit, windowMs } = fallback;
  const window = Math.floor(now / windowMs);
  const k = redis.key(`rl:${key}:${window}`);
  try {
    const res = await redis.client!.multi().incr(k).pexpire(k, windowMs).exec();
    const count = Number(res?.[0]?.[1]);
    if (!Number.isFinite(count)) throw new Error("no count");
    return { ok: count <= limit, retryAfterSec: Math.max(1, Math.ceil(((window + 1) * windowMs - now) / 1000)) };
  } catch {
    return fallback.hit(key, now);
  }
}

interface Rule {
  name: string;
  match: (req: Request) => boolean;
  limiter: RateLimiter;
}

/** Per-IP limits. Sign-in is tight because every code request sends an SMS. */
export function defaultRules(): Rule[] {
  const is = (method: string, path: string) => (req: Request) => req.method === method && req.path === path;
  return [
    { name: "otp_request", match: is("POST", "/v1/auth/otp/request"), limiter: new RateLimiter(5, 15 * 60_000) },
    { name: "otp_verify", match: is("POST", "/v1/auth/otp/verify"), limiter: new RateLimiter(20, 15 * 60_000) },
    // Address lookups and routes go on to shared map servers.
    { name: "geo", match: (req) => req.method === "GET" && req.path.startsWith("/v1/geo/"), limiter: new RateLimiter(30, 60_000) },
    { name: "all", match: () => true, limiter: new RateLimiter(600, 60_000) },
  ];
}

/**
 * Express middleware: answers 429 `{ code: "rate_limited", retryAfterSec }` with a Retry-After header.
 * The client IP is `req.ip`, so behind a proxy set TRUST_PROXY (see main.ts). With `redis` connected
 * the counts are shared by all API servers; without it, each server counts its own.
 */
export function rateLimit(rules: Rule[] = defaultRules(), redis?: RedisService) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    for (const r of rules) {
      if (!r.match(req)) continue;
      const key = `${r.name}:${ip}`;
      const { ok, retryAfterSec } = redis?.client ? await redisHit(redis, r.limiter, key) : r.limiter.hit(key);
      if (!ok) {
        res.setHeader("Retry-After", String(retryAfterSec));
        res.status(429).json({ code: "rate_limited", retryAfterSec });
        return;
      }
    }
    next();
  };
}
