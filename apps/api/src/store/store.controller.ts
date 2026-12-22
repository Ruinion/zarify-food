import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import type { OrderStatus, User } from "@prisma/client";
import { z } from "zod";
import { VENUE_REASONS, venueDocsDue } from "@zarify/shared";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, notFound, parse } from "../common/http";
import { sum } from "../common/amount";
import { PrismaService } from "../common/prisma.service";
import { roundRating } from "../common/public";
import { CashService } from "../orders/cash.service";
import { OrdersService } from "../orders/orders.service";
import { RealtimeService } from "../realtime/realtime.service";

const TABS: Record<string, OrderStatus[]> = {
  new: ["placed"],
  scheduled: ["placed"],
  work: ["cooking"],
  ready: ["ready"],
  done: ["picked_up", "delivered", "failed_delivery", "rejected", "cancelled"],
};
const reasonBody = z.object({ reason: z.string().max(200).default(""), code: z.enum(VENUE_REASONS).optional() });

/** Partner app / partner web: one store's orders, open/closed switch, stop-list, own couriers, cash. */
@Controller()
@Auth("store_staff")
export class StoreController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly cash: CashService,
    private readonly live: RealtimeService,
  ) {}

  @Get("partner/stores")
  async myStores(@CurrentUser() user: User) {
    const stores = await this.prisma.store.findMany({
      where: user.role === "admin" ? {} : { staff: { some: { userId: user.id } } },
      include: { partner: { select: { type: true } }, city: { select: { currency: true } } },
      orderBy: { name: "asc" },
    });
    return stores.map(({ partner, city, ...s }) => ({ ...s, type: partner.type, currency: city.currency }));
  }

  /** Counters for the order tabs, and today's figures (in the store's timezone-agnostic server day). */
  @Get("partner/stores/:storeId/summary")
  async summary(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.orders.assertStaff(user, storeId);
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const [byStatus, scheduled, today, store] = await Promise.all([
      this.prisma.order.groupBy({ by: ["status"], where: { storeId, status: { in: ["placed", "cooking", "ready"] }, releaseAt: null }, _count: true }),
      this.prisma.order.count({ where: { storeId, status: "placed", releaseAt: { not: null } } }),
      this.prisma.order.aggregate({ where: { storeId, status: "delivered", createdAt: { gte: dayStart } }, _count: true, _sum: { subtotal: true } }),
      this.prisma.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { isOpen: true, rating: true, ratingCount: true, verification: true, documents: { select: { kind: true, status: true, expiresAt: true, renewalStatus: true } } },
      }),
    ]);
    const count = (st: OrderStatus) => byStatus.find((r) => r.status === st)?._count ?? 0;
    const revenue = today._sum.subtotal ?? 0;
    return {
      isOpen: store.isOpen,
      counts: { new: count("placed"), work: count("cooking"), ready: count("ready"), scheduled },
      today: { orders: today._count, revenue, averageCheck: today._count ? Math.round(revenue / today._count) : 0 },
      rating: roundRating(store.rating),
      ratingCount: store.ratingCount,
      /** Documents expired or running out: the owners send new ones on the partner web; the venue stays live. */
      documentsDue: store.verification === "approved" ? venueDocsDue(store.documents) : [],
      balance: await this.cash.storeBalance(storeId),
    };
  }

  /** The whole menu, out-of-stock items included, for the stop-list. */
  @Get("partner/stores/:storeId/menu")
  async menu(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.orders.assertStaff(user, storeId);
    return this.prisma.menuCategory.findMany({
      where: { storeId },
      orderBy: { sort: "asc" },
      include: { items: { orderBy: { sort: "asc" }, include: { optionGroups: { orderBy: { sort: "asc" }, include: { options: { orderBy: { sort: "asc" } } } } } } },
    });
  }

  @Get("partner/stores/:storeId/orders")
  async list(@CurrentUser() user: User, @Param("storeId") storeId: string, @Query("tab") tab = "new") {
    await this.orders.assertStaff(user, storeId);
    const statuses = TABS[tab] ?? TABS.new!;
    const hidden = this.orders.numbersHidden;
    const rows = await this.prisma.order.findMany({
      where: {
        storeId,
        status: { in: statuses },
        // Pre-orders wait in their own tab until released to "new".
        ...(tab === "scheduled" ? { releaseAt: { not: null } } : statuses.includes("placed") ? { releaseAt: null } : {}),
      },
      include: {
        items: true,
        // While calls go through Shaeen Adolt the venue does not get the customer's number: it calls through Shaeen Adolt too.
        customer: { select: { name: true, phone: !hidden } },
        // Not the whole row: it holds their bank account, cash limit and position.
        courier: { select: { userId: true, vehicle: true, user: { select: { name: true, phone: true } } } },
      },
      orderBy: tab === "scheduled" ? { scheduledFor: "asc" } : { createdAt: tab === "done" ? "desc" : "asc" },
      take: 200,
    });
    return rows.map((o) => ({ ...o, canCall: this.orders.canStaffCall(o) }));
  }

  @Post("partner/stores/:storeId/open")
  @HttpCode(200)
  async setOpen(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.orders.assertStaff(user, storeId);
    const { isOpen } = parse(z.object({ isOpen: z.boolean() }), body);
    if (isOpen && (await this.prisma.store.count({ where: { id: storeId, verification: { not: "approved" } } }))) throw bad("store_not_verified");
    const s = await this.prisma.store.update({ where: { id: storeId }, data: { isOpen } });
    this.live.publish([`store:${storeId}`], { type: "changed", scope: "store", id: storeId });
    return s;
  }

  /** Stop-list: `available: false` shows the item as "out of stock" to customers immediately. */
  @Patch("partner/stores/:storeId/items/:itemId")
  async updateItem(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("itemId") itemId: string, @Body() body: unknown) {
    await this.orders.assertStaff(user, storeId);
    // Prices are changed in the menu editor, by owners and managers only.
    const data = parse(z.object({ available: z.boolean() }), body);
    const { count } = await this.prisma.menuItem.updateMany({ where: { id: itemId, storeId }, data });
    if (!count) throw notFound("item_not_found");
    return this.prisma.menuItem.findUniqueOrThrow({ where: { id: itemId } });
  }

  @Post("partner/orders/:id/accept")
  @HttpCode(200)
  accept(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.storeAction(user, id, "accept");
  }

  @Post("partner/orders/:id/reject")
  @HttpCode(200)
  reject(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.storeAction(user, id, "reject", parse(reasonBody, body ?? {}));
  }

  @Post("partner/orders/:id/ready")
  @HttpCode(200)
  ready(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.storeAction(user, id, "ready");
  }

  /** Pickup orders: customer collected the order at the counter. */
  @Post("partner/orders/:id/handover")
  @HttpCode(200)
  handover(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.storeAction(user, id, "handover");
  }

  @Post("partner/orders/:id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.storeCancel(user, id, parse(reasonBody, body ?? {}));
  }

  /** A ready pickup order the customer never came for. */
  @Post("partner/orders/:id/no-show")
  @HttpCode(200)
  noShow(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.storeNoShow(user, id, parse(reasonBody, body ?? {}).reason);
  }

  @Post("partner/orders/:id/assign")
  @HttpCode(200)
  assign(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.assignOwnCourier(user, id, parse(z.object({ courierId: z.string() }), body).courierId);
  }

  @Get("partner/stores/:storeId/couriers")
  async couriers(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.orders.assertStaff(user, storeId);
    const list = await this.prisma.courier.findMany({ where: { storeId }, select: { userId: true, status: true, online: true, vehicle: true, user: { select: { name: true, phone: true } } } });
    return Promise.all(list.map(async (c) => ({ ...c, openCash: (await this.cash.openCash(c.userId, "store", storeId)).amount })));
  }

  /** Own courier hands collected cash to the store; staff confirm the amount they received. */
  @Post("partner/stores/:storeId/couriers/:courierId/hand-in")
  async handIn(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("courierId") courierId: string, @Body() body: unknown) {
    await this.orders.assertStaff(user, storeId);
    const { amount } = parse(z.object({ amount: sum }), body);
    return this.cash.handIn(user, courierId, "store", storeId, amount);
  }

  @Get("partner/stores/:storeId/balance")
  async balance(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.orders.assertStaff(user, storeId);
    return this.cash.storeBalance(storeId);
  }
}
