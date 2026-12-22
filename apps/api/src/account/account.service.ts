import { HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";
import { Prisma, type OrderStatus, type User } from "@prisma/client";
import { forbidden } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { FilesService } from "../files/files.service";

/** Orders that are still going: the account stays until they end. */
const ACTIVE: OrderStatus[] = ["awaiting_payment", "placed", "cooking", "ready", "picked_up"];

const blocked = (code: string) => new HttpException({ code }, HttpStatus.CONFLICT);

/**
 * Deleting an account (Google Play and App Store require it in the app and on the web).
 * The person's data goes: phone number, name, addresses, favourites, push tokens, sign-in codes, chat
 * messages and photos, courier documents and payout details. Orders, payments and the ledger stay for
 * accounting, with the delivery address and comments removed; the account row stays only as an empty,
 * blocked record that those rows point to. The phone number can sign up again as a new account.
 */
@Injectable()
export class AccountService {
  private readonly log = new Logger("Account");

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  /** Why this account can't be deleted right now, or null. */
  async refusal(user: User): Promise<string | null> {
    if (user.role === "admin") return "account_delete_admin";
    const active = await this.prisma.order.count({
      where: { status: { in: ACTIVE }, OR: [{ customerId: user.id }, { courierId: user.id }] },
    });
    if (active) return "account_delete_active_order";
    // Cash collected and not handed in, in any currency.
    const cash = await this.prisma.ledgerEntry.count({ where: { fromParty: "courier", fromId: user.id, reason: "cash_collected", handInId: null, amount: { gt: 0 } } });
    if (cash) return "account_delete_cash";
    const owns = await this.prisma.storeStaff.count({ where: { userId: user.id, role: "owner" } });
    if (owns) return "account_delete_store_owner";
    return null;
  }

  async delete(user: User): Promise<{ deleted: true }> {
    if (user.role === "admin") throw forbidden("account_delete_admin");
    const why = await this.refusal(user);
    if (why) throw blocked(why);

    const files: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const messages = await tx.chatMessage.findMany({ where: { senderId: user.id, image: { not: null } }, select: { image: true } });
      files.push(...messages.map((m) => m.image!));
      const support = await tx.chatThread.findUnique({ where: { userId: user.id }, select: { id: true } });
      if (support) {
        const others = await tx.chatMessage.findMany({ where: { threadId: support.id, image: { not: null } }, select: { image: true } });
        files.push(...others.map((m) => m.image!));
        await tx.chatThread.delete({ where: { id: support.id } });
      }
      await tx.chatMessage.deleteMany({ where: { senderId: user.id } });
      await tx.chatRead.deleteMany({ where: { userId: user.id } });

      const docs = await tx.courierDocument.findMany({ where: { courierId: user.id }, select: { file: true } });
      files.push(...docs.map((d) => d.file));
      await tx.courierDocument.deleteMany({ where: { courierId: user.id } });
      await tx.courier.updateMany({
        where: { userId: user.id },
        data: { online: false, status: "blocked", lat: null, lng: null, locationAt: null, payoutAccount: Prisma.DbNull, vehicle: "" },
      });

      await tx.pushToken.deleteMany({ where: { userId: user.id } });
      await tx.address.deleteMany({ where: { userId: user.id } });
      await tx.favorite.deleteMany({ where: { userId: user.id } });
      await tx.favoriteItem.deleteMany({ where: { userId: user.id } });
      await tx.storeStaff.deleteMany({ where: { userId: user.id } });
      await tx.staffInvite.deleteMany({ where: { userId: user.id } });
      await tx.otpCode.deleteMany({ where: { phone: user.phone } });

      // Kept for accounting: amounts and items, not where the person lives or what they wrote.
      await tx.order.updateMany({ where: { customerId: user.id }, data: { address: Prisma.DbNull, comment: "" } });
      await tx.rating.updateMany({ where: { order: { customerId: user.id } }, data: { comment: "" } });

      await tx.user.update({ where: { id: user.id }, data: { phone: `deleted:${user.id}`, name: "", blocked: true } });
    });
    for (const f of files) await this.files.remove(f);
    this.log.log(`account ${user.id} deleted`);
    return { deleted: true };
  }
}
