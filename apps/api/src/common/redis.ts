import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import Redis from "ioredis";

/**
 * Redis, shared by every API server: rate-limit counters, live-update fan-out and locks.
 * Set REDIS_URL (e.g. redis://redis:6379/0) when more than one API server runs; without it each server
 * keeps these in its own memory, which is right for a single server and for development.
 * Every key and channel starts with REDIS_PREFIX (default "zarify:"), so one Redis can serve several setups.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly log = new Logger("Redis");
  readonly prefix = process.env.REDIS_PREFIX ?? "zarify:";
  /** Commands; null without REDIS_URL. */
  readonly client: Redis | null;
  private subscriber: Redis | null = null;
  private readonly handlers = new Map<string, (message: string) => void>();
  private warned = false;

  constructor() {
    const url = process.env.REDIS_URL;
    this.client = url ? this.connect(url) : null;
  }

  private connect(url: string): Redis {
    const r = new Redis(url, {
      // A command waits this long at most; callers then fall back to their in-memory way.
      commandTimeout: Number(process.env.REDIS_TIMEOUT_MS ?? 1000),
      maxRetriesPerRequest: 1,
      // Keep reconnecting in the background, at most every 5 s.
      retryStrategy: (times) => Math.min(times * 200, 5000),
    });
    r.on("error", (e) => {
      if (this.warned) return;
      this.warned = true;
      this.log.warn(`Redis unavailable (${e.message}); falling back to this server's memory until it is back`);
    });
    r.on("ready", () => {
      if (this.warned) this.log.log("Redis is back");
      this.warned = false;
    });
    return r;
  }

  /** Connected and answering now. */
  get ready(): boolean {
    return this.client?.status === "ready";
  }

  key(name: string): string {
    return this.prefix + name;
  }

  /** Publish to every API server (including this one, if it subscribed). False when Redis is not available. */
  async publish(channel: string, message: string): Promise<boolean> {
    if (!this.ready) return false;
    try {
      await this.client!.publish(this.key(channel), message);
      return true;
    } catch {
      return false;
    }
  }

  /** Receive what any server publishes on `channel`. Needs its own connection: a subscribed one can do nothing else. */
  subscribe(channel: string, handler: (message: string) => void) {
    if (!this.client) return;
    if (!this.subscriber) {
      this.subscriber = this.client.duplicate();
      this.subscriber.on("error", () => undefined); // reported by the main connection
      this.subscriber.on("message", (ch: string, msg: string) => this.handlers.get(ch)?.(msg));
    }
    this.handlers.set(this.key(channel), handler);
    void this.subscriber.subscribe(this.key(channel)).catch(() => undefined);
  }

  /**
   * Run `fn` while holding a lock that every server sees, if no one else holds it: answers `{ value }`, or
   * null when someone does. The lock expires after `ttlMs` in case this server dies holding it. Without
   * Redis, the lock is this server's alone (enough for one server).
   */
  async withLock<T>(name: string, ttlMs: number, fn: () => Promise<T>): Promise<{ value: T } | null> {
    if (localLocks.has(name)) return null;
    localLocks.add(name);
    try {
      if (!this.ready) return { value: await fn() };
      const key = this.key(`lock:${name}`);
      const token = randomBytes(12).toString("hex");
      let got: string | null;
      try {
        got = await this.client!.set(key, token, "PX", ttlMs, "NX");
      } catch {
        return { value: await fn() }; // Redis just went away: carry on as a single server would
      }
      if (got !== "OK") return null;
      try {
        return { value: await fn() };
      } finally {
        // Release only our own lock (it may have expired and been taken by another server).
        await this.client!.eval(RELEASE, 1, key, token).catch(() => undefined);
      }
    } finally {
      localLocks.delete(name);
    }
  }

  /** `withLock`, waiting up to `waitMs` for the lock to come free. */
  async whenLocked<T>(name: string, ttlMs: number, waitMs: number, fn: () => Promise<T>): Promise<{ value: T } | null> {
    const until = Date.now() + waitMs;
    for (;;) {
      const r = await this.withLock(name, ttlMs, fn);
      if (r || Date.now() >= until) return r;
      await new Promise((ok) => setTimeout(ok, 50));
    }
  }

  async onModuleDestroy() {
    await Promise.all([this.subscriber?.quit().catch(() => undefined), this.client?.quit().catch(() => undefined)]);
  }
}

const localLocks = new Set<string>();
const RELEASE = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;
