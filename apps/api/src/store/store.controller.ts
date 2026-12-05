import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import type { OrderStatus, User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { notFound, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CashService } from "../orders/cash.service";
import { OrdersService } from "../orders/orders.service";

const TABS: Record<string, OrderStatus[]> = {
  new: ["placed"],
  work: ["cooking"],
  ready: ["ready"],
  done: ["picked_up", "delivered", "failed_delivery", "rejected", "cancelled"],
};
const reasonBody = z.object({ reason: z.string().max(200).default("") });

/** Partner app / partner web: one store's orders, open/closed switch, stop-list, own couriers, cash. */
@Controller()
@Auth("store_staff")
export class StoreController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly cash: CashService,
  ) {}

  @Get("partner/stores")
  myStores(@CurrentUser() user: User) {
    return this.prisma.store.findMany({ where: user.role === "admin" ? {} : { staff: { some: { userId: user.id } } } });
  }

  @Get("partner/stores/:storeId/orders")
  async list(@CurrentUser() user: User, @Param("storeId") storeId: string, @Query("tab") tab = "new") {
    await this.orders.assertStaff(user, storeId);
    return this.prisma.order.findMany({
      where: { storeId, status: { in: TABS[tab] ?? TABS.new } },
      include: { items: true, courier: { include: { user: { select: { name: true, phone: true } } } } },
      orderBy: { createdAt: tab === "done" ? "desc" : "asc" },
      take: 200,
    });
  }

  @Post("partner/stores/:storeId/open")
  @HttpCode(200)
  async setOpen(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.orders.assertStaff(user, storeId);
    const { isOpen } = parse(z.object({ isOpen: z.boolean() }), body);
    return this.prisma.store.update({ where: { id: storeId }, data: { isOpen } });
  }

  /** Stop-list: `available: false` shows the item as "out of stock" to customers immediately. */
  @Patch("partner/stores/:storeId/items/:itemId")
  async updateItem(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("itemId") itemId: string, @Body() body: unknown) {
    await this.orders.assertStaff(user, storeId);
    const data = parse(z.object({ available: z.boolean().optional(), price: z.number().int().positive().optional() }), body);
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
    return this.orders.storeAction(user, id, "reject", parse(reasonBody, body ?? {}).reason);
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
    return this.orders.storeCancel(user, id, parse(reasonBody, body ?? {}).reason);
  }

  @Post("partner/orders/:id/assign")
  @HttpCode(200)
  assign(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.assignOwnCourier(user, id, parse(z.object({ courierId: z.string() }), body).courierId);
  }

  @Get("partner/stores/:storeId/couriers")
  async couriers(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.orders.assertStaff(user, storeId);
    const list = await this.prisma.courier.findMany({ where: { storeId }, include: { user: { select: { name: true, phone: true } } } });
    return Promise.all(list.map(async (c) => ({ ...c, openCash: (await this.cash.openCash(c.userId, "store", storeId)).amount })));
  }

  /** Own courier hands collected cash to the store; staff confirm the amount they received. */
  @Post("partner/stores/:storeId/couriers/:courierId/hand-in")
  async handIn(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("courierId") courierId: string, @Body() body: unknown) {
    await this.orders.assertStaff(user, storeId);
    const { amount } = parse(z.object({ amount: z.number().int().positive() }), body);
    return this.cash.handIn(user, courierId, "store", storeId, amount);
  }

  @Get("partner/stores/:storeId/balance")
  async balance(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.orders.assertStaff(user, storeId);
    return this.cash.storeBalance(storeId);
  }
}
