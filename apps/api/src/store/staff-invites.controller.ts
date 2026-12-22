import { Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, notFound } from "../common/http";
import { PrismaService } from "../common/prisma.service";

/** Invitations to work at a venue, for the person invited: nothing about their account changes until they accept. */
@Controller("me/staff-invites")
@Auth()
export class StaffInvitesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.prisma.staffInvite.findMany({
      where: { userId: user.id },
      select: { storeId: true, role: true, createdAt: true, store: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Join the staff. Answers with the account, whose role is now the venue's staff. */
  @Post(":storeId/accept")
  @HttpCode(200)
  async accept(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    if (user.role !== "customer" && user.role !== "store_staff") throw bad("user_has_other_role");
    return this.prisma.$transaction(async (tx) => {
      const invite = await tx.staffInvite.findUnique({ where: { userId_storeId: { userId: user.id, storeId } } });
      // Gone: withdrawn by the owner, or answered already.
      if (!invite || !(await tx.staffInvite.deleteMany({ where: { userId: user.id, storeId } })).count) throw notFound("invite_not_found");
      const { role } = invite;
      await tx.storeStaff.upsert({ where: { userId_storeId: { userId: user.id, storeId } }, create: { userId: user.id, storeId, role }, update: { role } });
      return tx.user.update({ where: { id: user.id }, data: { role: "store_staff" } });
    });
  }

  @Delete(":storeId")
  async decline(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.prisma.staffInvite.deleteMany({ where: { userId: user.id, storeId } });
    return { ok: true };
  }
}
