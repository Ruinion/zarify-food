import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CashService } from "../orders/cash.service";

@Controller("admin")
@Auth("admin")
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cash: CashService,
  ) {}

  @Get("orders")
  orders(@Query("status") status?: string) {
    return this.prisma.order.findMany({
      where: status ? { status: status as never } : {},
      include: { store: { select: { name: true } }, customer: { select: { name: true, phone: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  /** Make a user a courier (platform or store-employed) or update courier settings. */
  @Post("couriers")
  async upsertCourier(@Body() body: unknown) {
    const b = parse(
      z.object({
        phone: z.string(),
        name: z.string().min(1),
        kind: z.enum(["platform", "store"]).default("platform"),
        storeId: z.string().optional(),
        status: z.enum(["pending", "active", "blocked"]).default("active"),
        vehicle: z.string().default(""),
        cashLimit: z.number().int().positive().optional(),
      }),
      body,
    );
    const user = await this.prisma.user.upsert({
      where: { phone: b.phone },
      create: { phone: b.phone, name: b.name, role: "courier" },
      update: { name: b.name, role: "courier" },
    });
    const data = { kind: b.kind, storeId: b.kind === "store" ? b.storeId : null, status: b.status, vehicle: b.vehicle, cashLimit: b.cashLimit };
    return this.prisma.courier.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  }

  @Patch("users/:id")
  updateUser(@Param("id") id: string, @Body() body: unknown) {
    const b = parse(z.object({ role: z.enum(["customer", "courier", "store_staff", "admin"]).optional(), blocked: z.boolean().optional() }), body);
    return this.prisma.user.update({ where: { id }, data: b });
  }

  @Post("stores/:storeId/staff")
  async addStaff(@Param("storeId") storeId: string, @Body() body: unknown) {
    const b = parse(z.object({ phone: z.string(), name: z.string().default(""), role: z.string().default("manager") }), body);
    const user = await this.prisma.user.upsert({
      where: { phone: b.phone },
      create: { phone: b.phone, name: b.name, role: "store_staff" },
      update: { role: "store_staff" },
    });
    return this.prisma.storeStaff.upsert({
      where: { userId_storeId: { userId: user.id, storeId } },
      create: { userId: user.id, storeId, role: b.role },
      update: { role: b.role },
    });
  }

  @Get("couriers/:courierId/cash")
  courierCash(@Param("courierId") courierId: string) {
    return this.cash.openCash(courierId, "platform", null);
  }

  /** Platform courier hands cash in at the hub. */
  @Post("couriers/:courierId/hand-in")
  handIn(@CurrentUser() user: User, @Param("courierId") courierId: string, @Body() body: unknown) {
    const { amount } = parse(z.object({ amount: z.number().int().positive() }), body);
    return this.cash.handIn(user, courierId, "platform", null, amount);
  }
}
