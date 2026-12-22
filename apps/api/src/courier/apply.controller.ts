import { Body, Controller, Delete, Get, HttpCode, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";
import { DocumentsService } from "./documents.service";

import { VEHICLES } from "@zarify/shared";

/**
 * Anyone signed in as a customer can apply to be a Shaeen Adolt courier from the app. The application is a
 * pending courier account; the applicant uploads their documents (see DocumentsService), and an admin
 * checks them and approves (active) or declines (blocked) the courier in the admin web.
 */
@Controller("me/courier-application")
@Auth()
export class CourierApplyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly live: RealtimeService,
    private readonly documents: DocumentsService,
  ) {}

  @Get()
  async get(@CurrentUser() user: User) {
    return this.prisma.courier.findUnique({ where: { userId: user.id }, select: { status: true, vehicle: true, kind: true, cityId: true } });
  }

  @Post()
  @HttpCode(200)
  async apply(@CurrentUser() user: User, @Body() body: unknown) {
    const b = parse(z.object({ name: z.string().trim().min(2).max(60), vehicle: z.enum(VEHICLES), cityId: z.string().optional() }), body);
    if (user.role !== "customer") throw bad("already_has_role", { role: user.role });
    // The app's chosen city; an unknown one is left for the admin to set.
    const cityId = b.cityId && (await this.prisma.city.count({ where: { id: b.cityId, active: true } })) ? b.cityId : null;
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { name: b.name, role: "courier" } }),
      this.prisma.courier.create({ data: { userId: user.id, kind: "platform", status: "pending", vehicle: b.vehicle, cityId } }),
    ]);
    this.live.publish(["admin"], { type: "changed", scope: "courier", id: user.id });
    return updated;
  }

  /** Withdraw an application that is still waiting for review. */
  @Delete()
  @HttpCode(200)
  async withdraw(@CurrentUser() user: User) {
    const c = await this.prisma.courier.findUnique({ where: { userId: user.id } });
    if (!c || c.status !== "pending") throw bad("no_pending_application");
    if (await this.prisma.order.count({ where: { courierId: user.id } })) throw bad("no_pending_application");
    await this.documents.removeAll(user.id);
    const [, updated] = await this.prisma.$transaction([
      this.prisma.courier.delete({ where: { userId: user.id } }),
      this.prisma.user.update({ where: { id: user.id }, data: { role: "customer" } }),
    ]);
    this.live.publish(["admin"], { type: "changed", scope: "courier", id: user.id });
    return updated;
  }
}
