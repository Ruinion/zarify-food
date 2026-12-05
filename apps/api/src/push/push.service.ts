import { Injectable, Logger } from "@nestjs/common";
import { type Locale, LOCALES } from "@zarify/shared";
import { PrismaService } from "../common/prisma.service";

/**
 * What a notification is about. Each kind has a title and body in every language, with `{{n}}` (order
 * number) and `{{store}}` (venue name) filled in.
 */
export type PushKind =
  | "store_new_order"
  | "courier_offer"
  | "courier_assigned"
  | "order_cooking"
  | "order_ready_pickup"
  | "order_on_the_way"
  | "order_delivered"
  | "order_cancelled"
  | "courier_approved"
  | "chat_from_courier"
  | "chat_from_customer"
  | "chat_from_support";

type Text = Record<Locale, string>;
const TEXT: Text = { ru: "{{text}}", en: "{{text}}", uz: "{{text}}", fa: "{{text}}" };
const MESSAGES: Record<PushKind, { title: Text; body: Text }> = {
  chat_from_courier: { title: { ru: "Курьер · заказ №{{n}}", en: "Courier · order #{{n}}", uz: "Kuryer · №{{n}} buyurtma", fa: "پیک · سفارش شماره {{n}}" }, body: TEXT },
  chat_from_customer: { title: { ru: "Клиент · заказ №{{n}}", en: "Customer · order #{{n}}", uz: "Mijoz · №{{n}} buyurtma", fa: "مشتری · سفارش شماره {{n}}" }, body: TEXT },
  chat_from_support: { title: { ru: "Поддержка Zarify", en: "Zarify support", uz: "Zarify qo'llab-quvvatlash", fa: "پشتیبانی زریفای" }, body: TEXT },
  courier_approved: {
    title: { ru: "Вы курьер Zarify!", en: "You're a Zarify courier!", uz: "Siz Zarify kuryerisiz!", fa: "شما پیک زریفای هستید!" },
    body: { ru: "Заявка одобрена. Выходите на линию, чтобы получать заказы", en: "Your application is approved. Go online to get orders", uz: "Ariza tasdiqlandi. Buyurtma olish uchun liniyaga chiqing", fa: "درخواست شما تأیید شد. برای گرفتن سفارش آنلاین شوید" },
  },
  store_new_order: {
    title: { ru: "Новый заказ №{{n}}", en: "New order #{{n}}", uz: "Yangi buyurtma №{{n}}", fa: "سفارش جدید شماره {{n}}" },
    body: { ru: "{{store}}: примите заказ", en: "{{store}}: please accept it", uz: "{{store}}: buyurtmani qabul qiling", fa: "{{store}}: سفارش را بپذیرید" },
  },
  courier_offer: {
    title: { ru: "Заказ для вас", en: "An order for you", uz: "Siz uchun buyurtma", fa: "سفارشی برای شما" },
    body: { ru: "{{store}} · №{{n}}. Успейте принять", en: "{{store}} · #{{n}}. Accept it before it goes", uz: "{{store}} · №{{n}}. Qabul qilishga ulguring", fa: "{{store}} · شماره {{n}}. پیش از پایان مهلت بپذیرید" },
  },
  courier_assigned: {
    title: { ru: "Вам назначен заказ №{{n}}", en: "Order #{{n}} is yours", uz: "Sizga №{{n}} buyurtma berildi", fa: "سفارش شماره {{n}} به شما سپرده شد" },
    body: { ru: "Заберите его в {{store}}", en: "Pick it up at {{store}}", uz: "Uni {{store}}dan oling", fa: "آن را از {{store}} بگیرید" },
  },
  order_cooking: {
    title: { ru: "Заказ принят", en: "Order accepted", uz: "Buyurtma qabul qilindi", fa: "سفارش پذیرفته شد" },
    body: { ru: "{{store}} готовит заказ №{{n}}", en: "{{store}} is preparing order #{{n}}", uz: "{{store}} №{{n}} buyurtmani tayyorlamoqda", fa: "{{store}} در حال آماده‌کردن سفارش شماره {{n}} است" },
  },
  order_ready_pickup: {
    title: { ru: "Заказ готов", en: "Your order is ready", uz: "Buyurtma tayyor", fa: "سفارش آماده است" },
    body: { ru: "Заберите заказ №{{n}} в {{store}}", en: "Pick up order #{{n}} at {{store}}", uz: "№{{n}} buyurtmani {{store}}dan oling", fa: "سفارش شماره {{n}} را از {{store}} بگیرید" },
  },
  order_on_the_way: {
    title: { ru: "Курьер в пути", en: "On the way", uz: "Kuryer yo'lda", fa: "پیک در راه است" },
    body: { ru: "Заказ №{{n}} из {{store}} уже едет к вам", en: "Order #{{n}} from {{store}} is on its way", uz: "{{store}}dan №{{n}} buyurtma sizga kelmoqda", fa: "سفارش شماره {{n}} از {{store}} در راه شماست" },
  },
  order_delivered: {
    title: { ru: "Приятного аппетита!", en: "Enjoy your meal!", uz: "Yoqimli ishtaha!", fa: "نوش جان!" },
    body: { ru: "Заказ №{{n}} доставлен. Оцените его", en: "Order #{{n}} is delivered. Rate it", uz: "№{{n}} buyurtma yetkazildi. Baholang", fa: "سفارش شماره {{n}} تحویل شد. به آن امتیاز دهید" },
  },
  order_cancelled: {
    title: { ru: "Заказ №{{n}} отменён", en: "Order #{{n}} cancelled", uz: "№{{n}} buyurtma bekor qilindi", fa: "سفارش شماره {{n}} لغو شد" },
    body: { ru: "{{store}}", en: "{{store}}", uz: "{{store}}", fa: "{{store}}" },
  },
};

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
  notify(userIds: (string | null | undefined)[], kind: PushKind, vars: { n?: number; store?: string; text?: string }, path: string) {
    const ids = [...new Set(userIds.filter((x): x is string => !!x))];
    if (!ids.length || process.env.PUSH === "off") return;
    void this.send(ids, kind, vars, path).catch((e) => this.log.warn(`push failed: ${(e as Error).message}`));
  }

  private async send(userIds: string[], kind: PushKind, vars: { n?: number; store?: string; text?: string }, path: string) {
    const tokens = await this.prisma.pushToken.findMany({ where: { userId: { in: userIds } }, include: { user: { select: { locale: true } } } });
    if (!tokens.length) return;
    const m = MESSAGES[kind];
    const messages: PushMessage[] = tokens.map((t) => {
      const locale = (LOCALES as readonly string[]).includes(t.user.locale) ? (t.user.locale as Locale) : "ru";
      const fill = (s: string) => s.replaceAll("{{n}}", String(vars.n ?? "")).replaceAll("{{store}}", vars.store ?? "").replaceAll("{{text}}", vars.text ?? "");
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
