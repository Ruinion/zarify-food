import { Injectable } from "@nestjs/common";
import type { ChatThread, User } from "@prisma/client";
import { TERMINAL_STATUSES } from "@zarify/shared";
import { bad, notFound } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { FilesService } from "../files/files.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";

export type Side = "customer" | "courier" | "support";
export interface Message {
  body: string;
  image: string | null;
}
const SELECT = { id: true, side: true, senderId: true, body: true, image: true, createdAt: true } as const;
const MAX_MESSAGES = 300;
const AGENT = { id: true, name: true, phone: true } as const;

/**
 * Order chats (the customer and the order's courier; admins can read and answer as support) and
 * support chats (one thread per user, answered by any admin). Every message is a live hint and a push.
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly live: RealtimeService,
    private readonly push: PushService,
    private readonly files: FilesService,
  ) {}

  // ---------- order chat ----------

  private async orderAccess(user: User, orderId: string) {
    const o = await this.prisma.order.findUnique({ where: { id: orderId }, select: { id: true, number: true, status: true, customerId: true, courierId: true } });
    const side: Side | null = !o ? null : o.customerId === user.id ? "customer" : o.courierId === user.id ? "courier" : user.role === "admin" ? "support" : null;
    if (!o || !side) throw notFound("order_not_found");
    // Writing needs a courier on an order still in progress; the history stays readable.
    const open = !!o.courierId && !TERMINAL_STATUSES.includes(o.status);
    return { o, side, open };
  }

  private async orderThread(orderId: string) {
    return this.prisma.chatThread.upsert({ where: { orderId }, create: { kind: "order", orderId }, update: {} });
  }

  async orderChat(user: User, orderId: string) {
    const { o, side, open } = await this.orderAccess(user, orderId);
    const t = await this.prisma.chatThread.findUnique({ where: { orderId } });
    return { side, open, number: o.number, messages: t ? await this.read(t, user) : [] };
  }

  async sendOrder(user: User, orderId: string, msg: Message) {
    const { o, side, open } = await this.orderAccess(user, orderId);
    if (!open) throw bad("chat_closed");
    const t = await this.orderThread(orderId);
    const m = await this.add(t, user, side, msg);
    const to = [o.customerId, o.courierId].filter((id): id is string => !!id && id !== user.id);
    this.live.publish([...to.map((id) => `user:${id}`), `user:${user.id}`, "admin"], { type: "changed", scope: "chat", id: orderId });
    const kind = side === "courier" ? "chat_from_courier" : side === "customer" ? "chat_from_customer" : "chat_from_support";
    this.push.notify(to, kind, { n: o.number, text: preview(msg) }, `/chat/${orderId}`);
    return m;
  }

  // ---------- support ----------

  private async supportThread(userId: string) {
    return this.prisma.chatThread.upsert({ where: { userId }, create: { kind: "support", userId }, update: {} });
  }

  async mySupport(user: User) {
    const t = await this.prisma.chatThread.findUnique({ where: { userId: user.id } });
    return { messages: t ? await this.read(t, user) : [] };
  }

  async sendSupport(user: User, msg: Message) {
    const t = await this.supportThread(user.id);
    const side: Side = user.role === "courier" ? "courier" : "customer";
    const m = await this.add(t, user, side, msg);
    this.live.publish([`user:${user.id}`, "admin"], { type: "changed", scope: "chat", id: t.id });
    return m;
  }

  /** Admin inbox: support threads, newest first, with the last message and what support hasn't read. */
  async inbox() {
    const threads = await this.prisma.chatThread.findMany({
      where: { kind: "support" },
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      include: {
        user: { select: { id: true, name: true, phone: true, role: true } },
        assignee: { select: AGENT },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
        reads: { where: { user: { role: "admin" } }, orderBy: { readAt: "desc" }, take: 1 },
      },
    });
    return Promise.all(
      threads.map(async (t) => ({
        id: t.id,
        user: t.user,
        assignee: t.assignee,
        lastMessageAt: t.lastMessageAt,
        last: t.messages[0] ?? null,
        unread: await this.prisma.chatMessage.count({ where: { threadId: t.id, side: { not: "support" }, createdAt: { gt: t.reads[0]?.readAt ?? new Date(0) } } }),
      })),
    );
  }

  async adminThread(admin: User, threadId: string) {
    const t = await this.prisma.chatThread.findUnique({ where: { id: threadId }, include: { user: { select: { id: true, name: true, phone: true, role: true } }, assignee: { select: AGENT } } });
    if (!t || t.kind !== "support") throw notFound("chat_not_found");
    return { id: t.id, user: t.user, assignee: t.assignee, messages: await this.read(t, admin) };
  }

  /** Hand a support thread to an admin, or release it (null). */
  async assign(threadId: string, assigneeId: string | null) {
    const t = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!t || t.kind !== "support") throw notFound("chat_not_found");
    if (assigneeId && (await this.prisma.user.findUnique({ where: { id: assigneeId } }))?.role !== "admin") throw bad("not_an_admin");
    const row = await this.prisma.chatThread.update({ where: { id: threadId }, data: { assigneeId }, select: { id: true, assignee: { select: AGENT } } });
    this.live.publish(["admin"], { type: "changed", scope: "chat", id: threadId });
    return row;
  }

  async adminReply(admin: User, threadId: string, msg: Message) {
    const t = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!t || t.kind !== "support" || !t.userId) throw notFound("chat_not_found");
    const m = await this.add(t, admin, "support", msg);
    // Whoever answers an unassigned conversation takes it.
    if (!t.assigneeId) await this.prisma.chatThread.updateMany({ where: { id: t.id, assigneeId: null }, data: { assigneeId: admin.id } });
    this.live.publish([`user:${t.userId}`, "admin"], { type: "changed", scope: "chat", id: t.id });
    this.push.notify([t.userId], "chat_from_support", { text: preview(msg) }, "/support/chat");
    return m;
  }

  // ---------- canned replies ----------

  cannedReplies() {
    return this.prisma.cannedReply.findMany({ orderBy: { title: "asc" } });
  }

  addCannedReply(r: { title: string; body: string }) {
    return this.prisma.cannedReply.create({ data: r });
  }

  async removeCannedReply(id: string) {
    const { count } = await this.prisma.cannedReply.deleteMany({ where: { id } });
    if (!count) throw notFound("not_found");
    return { ok: true };
  }

  // ---------- unread ----------

  /** Unread messages for the app's badges: support, and each order chat the user takes part in. */
  async unread(user: User) {
    const threads = await this.prisma.chatThread.findMany({
      where: { OR: [{ userId: user.id }, { order: { OR: [{ customerId: user.id }, { courierId: user.id }] } }] },
      orderBy: { lastMessageAt: "desc" },
      take: 30,
      include: { reads: { where: { userId: user.id } } },
    });
    const out: { support: number; orders: Record<string, number> } = { support: 0, orders: {} };
    for (const t of threads) {
      const n = await this.prisma.chatMessage.count({ where: { threadId: t.id, senderId: { not: user.id }, createdAt: { gt: t.reads[0]?.readAt ?? new Date(0) } } });
      if (!n) continue;
      if (t.kind === "support") out.support = n;
      else if (t.orderId) out.orders[t.orderId] = n;
    }
    return out;
  }

  // ---------- helpers ----------

  /** The thread's messages, oldest first; reading marks them read for this user. */
  private async read(t: ChatThread, user: User) {
    const messages = await this.prisma.chatMessage.findMany({
      where: { threadId: t.id },
      orderBy: { createdAt: "desc" },
      take: MAX_MESSAGES,
      select: SELECT,
    });
    await this.markRead(t.id, user.id);
    return messages.reverse();
  }

  private markRead(threadId: string, userId: string) {
    const readAt = new Date();
    return this.prisma.chatRead.upsert({ where: { threadId_userId: { threadId, userId } }, create: { threadId, userId, readAt }, update: { readAt } });
  }

  private async add(t: ChatThread, user: User, side: Side, msg: Message) {
    if (msg.image && !(await this.files.exists(msg.image))) throw bad("file_not_found");
    const [m] = await this.prisma.$transaction([
      this.prisma.chatMessage.create({ data: { threadId: t.id, senderId: user.id, side, body: msg.body, image: msg.image }, select: SELECT }),
      this.prisma.chatThread.update({ where: { id: t.id }, data: { lastMessageAt: new Date() } }),
    ]);
    await this.markRead(t.id, user.id);
    return m;
  }
}

function preview({ body, image }: Message) {
  const text = body || (image ? "📷" : "");
  return text.length > 140 ? `${text.slice(0, 139)}…` : text;
}
