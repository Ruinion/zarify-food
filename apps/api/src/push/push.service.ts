import { Injectable, Logger } from "@nestjs/common";
import { type CurrencyCode, formatMoney, type Locale, LOCALES } from "@zarify/shared";
import { PrismaService } from "../common/prisma.service";
import { MESSAGES, type PushKind } from "./messages";

export type { PushKind } from "./messages";

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  sound: "default";
  channelId: "orders";
  priority: "high";
}

const expoUrl = (path: string) => `${process.env.EXPO_PUSH_URL || "https://exp.host/--/api/v2/push"}/${path}`;

/** Expo's answer about one message: a ticket when it takes it, a receipt once Firebase or Apple has it. */
interface Ticket {
  status: "ok" | "error";
  id?: string;
  details?: { error?: string };
}
const problem = (t: Ticket) => t.details?.error ?? "unknown_error";

/** How long to wait before each question whether a test notification was delivered. */
const receiptWaitMs = () => Number(process.env.PUSH_RECEIPT_WAIT_MS || 2000);

/** What a notification's text is filled with. */
export interface PushVars {
  n?: number;
  store?: string;
  text?: string;
  amount?: { minor: number; currency: CurrencyCode };
}

/**
 * Notifications to phones through Expo's push service. Sending never fails the request that caused it.
 * `PUSH=off` sends nothing; `PUSH=log` keeps messages in `outbox` instead of sending (tests).
 */
@Injectable()
export class PushService {
  private readonly log = new Logger("Push");
  readonly outbox: PushMessage[] = [];

  constructor(private readonly prisma: PrismaService) {}

  async register(userId: string, token: string, platform: string) {
    await this.prisma.pushToken.upsert({ where: { token }, create: { token, userId, platform }, update: { userId, platform } });
  }

  async unregister(userId: string, token: string) {
    await this.prisma.pushToken.deleteMany({ where: { token, userId } });
  }

  /** Tell `userIds` about order `n` of `store`. `path` is the app screen to open on tap. */
  notify(userIds: (string | null | undefined)[], kind: PushKind, vars: PushVars, path: string) {
    const ids = [...new Set(userIds.filter((x): x is string => !!x))];
    if (!ids.length || process.env.PUSH === "off") return;
    void this.send(ids, kind, vars, path).catch((e) => this.log.warn(`push failed: ${(e as Error).message}`));
  }

  /**
   * Sends the user's own phones a test notification and says how far it got, one result per phone: "delivered" (Firebase
   * or Apple took it), "pending" (no word from them yet) or what went wrong, as Expo names it.
   */
  async test(userId: string): Promise<{ phones: number; results: string[] }> {
    const messages = await this.compose([userId], "test", {}, "/");
    if (!messages.length || process.env.PUSH === "off") return { phones: messages.length, results: messages.map(() => "push_off") };
    if (process.env.PUSH === "log") {
      this.outbox.push(...messages);
      return { phones: messages.length, results: messages.map(() => "logged") };
    }
    let tickets: Ticket[];
    try {
      tickets = await this.post(messages);
    } catch (e) {
      this.log.warn(`push test failed: ${(e as Error).message}`);
      return { phones: messages.length, results: messages.map(() => "expo_unreachable") };
    }
    const ids = tickets.flatMap((t) => (t.status === "ok" && t.id ? [t.id] : []));
    let receipts: Record<string, Ticket> = {};
    for (let i = 0; ids.length && i < 5 && Object.keys(receipts).length < ids.length; i++) {
      await new Promise((r) => setTimeout(r, receiptWaitMs()));
      receipts = await this.expo<Record<string, Ticket>>("getReceipts", { ids }).catch(() => receipts);
    }
    return {
      phones: messages.length,
      results: tickets.map((t) => {
        if (t.status === "error") return problem(t);
        const r = receipts[t.id ?? ""];
        return !r ? "pending" : r.status === "ok" ? "delivered" : problem(r);
      }),
    };
  }

  private async send(userIds: string[], kind: PushKind, vars: PushVars, path: string) {
    const messages = await this.compose(userIds, kind, vars, path);
    if (process.env.PUSH === "log") {
      this.outbox.push(...messages);
      return;
    }
    for (let i = 0; i < messages.length; i += 100) await this.post(messages.slice(i, i + 100));
  }

  /** One message for each phone of these users, in its owner's language. */
  private async compose(userIds: string[], kind: PushKind, vars: PushVars, path: string): Promise<PushMessage[]> {
    const tokens = await this.prisma.pushToken.findMany({ where: { userId: { in: userIds } }, include: { user: { select: { locale: true } } } });
    const m = MESSAGES[kind];
    return tokens.map((t) => {
      const locale = (LOCALES as readonly string[]).includes(t.user.locale) ? (t.user.locale as Locale) : "ru";
      const amount = vars.amount ? formatMoney(vars.amount.minor, vars.amount.currency, locale) : "";
      const fill = (s: string) => s.replaceAll("{{n}}", String(vars.n ?? "")).replaceAll("{{store}}", vars.store ?? "").replaceAll("{{text}}", vars.text ?? "").replaceAll("{{amount}}", amount);
      return { to: t.token, title: fill(m.title[locale]), body: fill(m.body[locale]), data: { kind, path }, sound: "default", channelId: "orders", priority: "high" };
    });
  }

  private async expo<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(expoUrl(path), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`expo ${res.status}`);
    return ((await res.json()) as { data: T }).data;
  }

  private async post(batch: PushMessage[]): Promise<Ticket[]> {
    const data = await this.expo<Ticket[]>("send", batch);
    // Any other refusal is about the setup (Firebase's key, say), which nobody would hear of otherwise.
    const setup = new Set(data.filter((t) => t.status === "error").map(problem));
    setup.delete("DeviceNotRegistered");
    if (setup.size) this.log.warn(`push refused by Expo: ${[...setup].join(", ")}`);
    // Phones that uninstalled the app or turned notifications off: forget their tokens.
    const gone = data.flatMap((t, i) => (t.status === "error" && t.details?.error === "DeviceNotRegistered" ? [batch[i]!.to] : []));
    if (gone.length) await this.prisma.pushToken.deleteMany({ where: { token: { in: gone } } });
    return data;
  }
}
