import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { forbidden, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CashService } from "../orders/cash.service";
import { OrdersService } from "../orders/orders.service";

@Controller("courier")
@Auth("courier")
export class CourierController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly cash: CashService,
  ) {}

  private async me(user: User) {
    const c = await this.prisma.courier.findUnique({ where: { userId: user.id } });
    if (!c) throw forbidden("not_a_courier");
    return c;
  }

  @Get("me")
  async profile(@CurrentUser() user: User) {
    const c = await this.me(user);
    const active = await this.prisma.order.findFirst({
      where: { courierId: user.id, status: { in: ["placed", "cooking", "ready", "picked_up"] } },
      include: { store: true, items: true },
    });
    const toParty = c.kind === "store" ? "store" : "platform";
    const open = await this.cash.openCash(user.id, toParty, c.kind === "store" ? c.storeId : null);
    return { ...c, activeOrder: active, cashOnHand: await this.orders.courierCashOnHand(user.id), cashToHandIn: open.amount };
  }

  @Post("online")
  @HttpCode(200)
  async online(@CurrentUser() user: User, @Body() body: unknown) {
    const c = await this.me(user);
    const { online } = parse(z.object({ online: z.boolean() }), body);
    if (online && c.status !== "active") throw forbidden("courier_not_active");
    return this.prisma.courier.update({ where: { userId: user.id }, data: { online } });
  }

  @Post("location")
  @HttpCode(200)
  async location(@CurrentUser() user: User, @Body() body: unknown) {
    await this.me(user);
    const p = parse(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }), body);
    await this.prisma.courier.update({ where: { userId: user.id }, data: { ...p, locationAt: new Date() } });
    return { ok: true };
  }

  @Get("offers")
  offers(@CurrentUser() user: User) {
    return this.orders.offers(user);
  }

  @Post("orders/:id/accept")
  @HttpCode(200)
  accept(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierAccept(user, id);
  }

  @Post("orders/:id/arrived")
  @HttpCode(200)
  arrived(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierArrived(user, id);
  }

  @Post("orders/:id/pickup")
  @HttpCode(200)
  pickup(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierPickup(user, id);
  }

  @Post("orders/:id/deliver")
  @HttpCode(200)
  deliver(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.courierDeliver(user, id);
  }

  @Post("orders/:id/fail")
  @HttpCode(200)
  fail(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.courierFail(user, id, parse(z.object({ reason: z.string().min(1).max(200) }), body).reason);
  }

  /** Earnings: per-delivery pay (configurable) + tips, from delivered orders. */
  @Get("earnings")
  async earnings(@CurrentUser() user: User) {
    await this.me(user);
    const delivered = await this.prisma.order.findMany({
      where: { courierId: user.id, status: "delivered" },
      select: { id: true, number: true, tip: true, currency: true, updatedAt: true, store: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    const perDelivery = Number(process.env.COURIER_PAY_PER_DELIVERY ?? 150);
    return delivered.map((o) => ({ ...o, pay: perDelivery, total: perDelivery + o.tip }));
  }
}
