import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Order, User } from "@prisma/client";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import { PrismaService } from "../common/prisma.service";
import { RedisService } from "../common/redis";

/** What a client is told: something in this scope changed; it refetches what it shows. */
export interface LiveEvent {
  type: "changed";
  scope: "order" | "cash" | "location" | "store" | "courier" | "chat";
  id?: string;
}

const PATH = "/v1/live";
const CHANNEL = "live";

/**
 * Push "something changed" hints over WebSocket so screens refresh at once instead of waiting
 * for the next poll. The client authenticates with its first message `{type:"auth", token}`.
 * Topics: `user:<id>` (own orders), `courier:<id>`, `offers:platform`, `offers:store:<id>`,
 * `store:<id>` (venue staff), `admin`. Events carry no data, so a missed one costs nothing:
 * apps keep a slow poll as a fallback.
 * With several API servers (REDIS_URL set), an event goes through Redis to every server, and each
 * passes it on to the clients connected to it.
 */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly log = new Logger("Realtime");
  private wss: WebSocketServer | null = null;
  private readonly topics = new Map<WebSocket, Set<string>>();
  private heartbeat: NodeJS.Timeout | null = null;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  attach(server: Server) {
    this.redis.subscribe(CHANNEL, (raw) => {
      try {
        const { topics, event } = JSON.parse(raw) as { topics: string[]; event: LiveEvent };
        this.deliver(new Set(topics), event);
      } catch {
        // not ours
      }
    });
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
    server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      if (new URL(req.url ?? "", "http://x").pathname !== PATH) return socket.destroy();
      this.wss!.handleUpgrade(req, socket, head, (ws) => this.onConnection(ws));
    });
    const alive = new WeakSet<WebSocket>();
    this.heartbeat = setInterval(() => {
      for (const ws of this.topics.keys()) {
        if (!alive.has(ws)) {
          ws.terminate();
          continue;
        }
        alive.delete(ws);
        ws.ping();
      }
    }, 30_000);
    this.wss.on("connection", (ws) => {
      alive.add(ws);
      ws.on("pong", () => alive.add(ws));
    });
  }

  onModuleDestroy() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const ws of this.topics.keys()) ws.terminate();
    this.wss?.close();
  }

  private onConnection(ws: WebSocket) {
    this.wss!.emit("connection", ws);
    const timeout = setTimeout(() => ws.close(4001, "auth_timeout"), 5000);
    ws.once("message", async (raw) => {
      clearTimeout(timeout);
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; token?: string };
        if (msg.type !== "auth" || !msg.token) throw new Error("auth");
        const { sub } = await this.jwt.verifyAsync<{ sub: string }>(msg.token);
        const user = await this.prisma.user.findUnique({ where: { id: sub } });
        if (!user || user.blocked) throw new Error("auth");
        if (ws.readyState !== WebSocket.OPEN) return;
        this.topics.set(ws, new Set(await this.topicsFor(user)));
        ws.send(JSON.stringify({ type: "ready" }));
      } catch {
        ws.close(4003, "unauthorized");
      }
    });
    ws.on("close", () => {
      clearTimeout(timeout);
      this.topics.delete(ws);
    });
    ws.on("error", () => this.topics.delete(ws));
  }

  private async topicsFor(user: User): Promise<string[]> {
    const out = [`user:${user.id}`];
    if (user.role === "admin") out.push("admin");
    if (user.role === "courier") {
      const c = await this.prisma.courier.findUnique({ where: { userId: user.id } });
      out.push(`courier:${user.id}`);
      if (c) out.push(c.kind === "platform" ? "offers:platform" : `offers:store:${c.storeId}`);
    }
    if (user.role === "store_staff" || user.role === "admin") {
      const staff = await this.prisma.storeStaff.findMany({ where: { userId: user.id }, select: { storeId: true } });
      out.push(...staff.map((s) => `store:${s.storeId}`));
    }
    return out;
  }

  publish(topics: (string | null | undefined)[], event: LiveEvent) {
    const want = new Set(topics.filter(Boolean) as string[]);
    if (!want.size) return;
    if (!this.redis.client) return this.deliver(want, event);
    // Every server (this one too) gets it from Redis; if Redis is down, at least this server's clients do.
    void this.redis.publish(CHANNEL, JSON.stringify({ topics: [...want], event })).then((sent) => sent || this.deliver(want, event));
  }

  /** Send to the clients connected to this server that follow any of `want`. */
  private deliver(want: Set<string>, event: LiveEvent) {
    const data = JSON.stringify(event);
    for (const [ws, mine] of this.topics) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      for (const t of mine) {
        if (want.has(t) || (t === "admin" && event.scope !== "location")) {
          ws.send(data);
          break;
        }
      }
    }
  }

  /** An order changed: its customer, venue, courier(s), couriers who may be offered it, admins. */
  orderChanged(o: Pick<Order, "id" | "customerId" | "storeId" | "courierId" | "fulfillment" | "deliveryMode">, previousCourierId?: string | null) {
    const offers = o.fulfillment === "delivery" ? (o.deliveryMode === "own" ? `offers:store:${o.storeId}` : "offers:platform") : null;
    this.publish([`user:${o.customerId}`, `store:${o.storeId}`, o.courierId && `courier:${o.courierId}`, previousCourierId && `courier:${previousCourierId}`, offers], {
      type: "changed",
      scope: "order",
      id: o.id,
    });
    this.log.debug?.(`order ${o.id}`);
  }
}
