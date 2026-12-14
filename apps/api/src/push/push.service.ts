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

const EXPO_URL = "https://exp.host/--/api/v2/push/send";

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

  private async send(userIds: string[], kind: PushKind, vars: PushVars, path: string) {
    const tokens = await this.prisma.pushToken.findMany({ where: { userId: { in: userIds } }, include: { user: { select: { locale: true } } } });
    if (!tokens.length) return;
    const m = MESSAGES[kind];
    const messages: PushMessage[] = tokens.map((t) => {
      const locale = (LOCALES as readonly string[]).includes(t.user.locale) ? (t.user.locale as Locale) : "ru";
      const amount = vars.amount ? formatMoney(vars.amount.minor, vars.amount.currency, locale) : "";
      const fill = (s: string) => s.replaceAll("{{n}}", String(vars.n ?? "")).replaceAll("{{store}}", vars.store ?? "").replaceAll("{{text}}", vars.text ?? "").replaceAll("{{amount}}", amount);
      return { to: t.token, title: fill(m.title[locale]), body: fill(m.body[locale]), data: { kind, path }, sound: "default", channelId: "orders", priority: "high" };
    });
    if (process.env.PUSH === "log") {
      this.outbox.push(...messages);
      return;
    }
    for (let i = 0; i < messages.length; i += 100) await this.post(messages.slice(i, i + 100));
  }

  private async post(batch: PushMessage[]) {
    const res = await fetch(EXPO_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(batch),
    });
    if (!res.ok) throw new Error(`expo ${res.status}`);
    const { data } = (await res.json()) as { data: { status: "ok" | "error"; details?: { error?: string } }[] };
    // Phones that uninstalled the app or turned notifications off: forget their tokens.
    const gone = data.flatMap((t, i) => (t.status === "error" && t.details?.error === "DeviceNotRegistered" ? [batch[i]!.to] : []));
    if (gone.length) await this.prisma.pushToken.deleteMany({ where: { token: { in: gone } } });
  }
}
