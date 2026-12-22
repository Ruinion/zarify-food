import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { Prisma, type User } from "@prisma/client";
import { MAX_GROUP_OPTIONS, MAX_OPTION_GROUPS, normalizeHours, storePayout, validateHours, validOptionGroup, WEEKDAYS, type WeeklyHours } from "@zarify/shared";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, forbidden, notFound, parse } from "../common/http";
import { clean, localized } from "../common/localized";
import { PrismaService } from "../common/prisma.service";
import { PushService } from "../push/push.service";
import { ApplicationService } from "./application.service";

type StaffRole = "owner" | "manager" | "cashier";
const phone = z.string().regex(/^\+\d{7,15}$/, "phone_invalid");
const longText = localized.extend({ ru: z.string().trim().max(1000), en: z.string().trim().max(1000).optional(), uz: z.string().trim().max(1000).optional(), fa: z.string().trim().max(1000).optional() });
const interval = z.tuple([z.string(), z.string()]);
const hoursBody = z.object({
  hours: z.object(Object.fromEntries(WEEKDAYS.map((d) => [d, z.array(interval).max(4)])) as Record<(typeof WEEKDAYS)[number], z.ZodArray<typeof interval>>).nullable(),
});
const itemFields = {
  categoryId: z.string(),
  name: localized,
  description: longText.nullable(),
  weightLabel: localized.nullable(),
  unit: z.enum(["pcs", "kg"]),
  price: z.number().int().positive(),
  imageUrl: z.union([z.literal(""), z.string().url().max(500)]),
  emoji: z.string().max(8),
  available: z.boolean(),
  sort: z.number().int(),
};

const optionBody = z.object({ id: z.string().optional(), name: localized, price: z.number().int().min(0).max(100_000_00), available: z.boolean().default(true) });
const optionGroupBody = z.object({
  id: z.string().optional(),
  name: localized,
  min: z.number().int().min(0).max(MAX_GROUP_OPTIONS),
  max: z.number().int().min(1).max(MAX_GROUP_OPTIONS),
  options: z.array(optionBody).min(1).max(MAX_GROUP_OPTIONS),
});
const optionGroupsInclude = { orderBy: { sort: "asc" }, include: { options: { orderBy: { sort: "asc" } } } } as const;

/**
 * Partner web: what owners and managers change about their venue: menu, opening hours, staff;
 * plus reports and the settlement history. Cashiers can read but not change.
 */
@Controller("partner/stores/:storeId")
@Auth("store_staff")
export class PartnerManageController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly applications: ApplicationService,
    private readonly push: PushService,
  ) {}

  /** The caller's role at the venue ("owner" for admins). */
  private async role(user: User, storeId: string): Promise<StaffRole> {
    if (user.role === "admin") {
      if (!(await this.prisma.store.count({ where: { id: storeId } }))) throw notFound("store_not_found");
      return "owner";
    }
    const s = await this.prisma.storeStaff.findUnique({ where: { userId_storeId: { userId: user.id, storeId } } });
    if (!s) throw forbidden("not_store_staff");
    return s.role as StaffRole;
  }
  private async require(user: User, storeId: string, ...roles: StaffRole[]) {
    const r = await this.role(user, storeId);
    if (!roles.includes(r)) throw forbidden("role_not_allowed");
    return r;
  }

  @Get("profile")
  async profile(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    const role = await this.role(user, storeId);
    const s = await this.prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      include: { partner: { select: { type: true, commissionPercent: true } }, city: { select: { currency: true, timezone: true } } },
    });
    return {
      id: s.id, name: s.name, slug: s.slug, type: s.partner.type, commissionPercent: s.partner.commissionPercent,
      currency: s.city.currency, timezone: s.city.timezone, address: s.address, cuisine: s.cuisine, isOpen: s.isOpen,
      deliveryMode: s.deliveryMode, minOrder: s.minOrder, hours: normalizeHours(s.hours), role, verification: s.verification,
    };
  }

  // ---------- opening hours ----------

  /** `hours: null` = open around the clock (the open/closed switch still applies). */
  @Put("hours")
  async setHours(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const { hours } = parse(hoursBody, body);
    if (hours) {
      const err = validateHours(hours as WeeklyHours);
      if (err) throw bad(err);
    }
    await this.prisma.store.update({ where: { id: storeId }, data: { hours: hours ?? Prisma.DbNull } });
    return { hours };
  }

  // ---------- menu ----------

  @Post("categories")
  async addCategory(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const b = parse(z.object({ name: localized }), body);
    const last = await this.prisma.menuCategory.aggregate({ where: { storeId }, _max: { sort: true } });
    return this.prisma.menuCategory.create({ data: { storeId, name: clean(b.name), sort: (last._max.sort ?? -1) + 1 } });
  }

  @Patch("categories/:id")
  async updateCategory(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("id") id: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const b = parse(z.object({ name: localized.optional(), sort: z.number().int().optional() }), body);
    const { count } = await this.prisma.menuCategory.updateMany({ where: { id, storeId }, data: { ...b, name: b.name && clean(b.name) } });
    if (!count) throw notFound("category_not_found");
    return this.prisma.menuCategory.findUniqueOrThrow({ where: { id } });
  }

  @Delete("categories/:id")
  async deleteCategory(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("id") id: string) {
    await this.require(user, storeId, "owner", "manager");
    if (await this.prisma.menuItem.count({ where: { categoryId: id } })) throw bad("category_not_empty");
    const { count } = await this.prisma.menuCategory.deleteMany({ where: { id, storeId } });
    if (!count) throw notFound("category_not_found");
    return { ok: true };
  }

  private async assertCategory(storeId: string, categoryId: string) {
    if (!(await this.prisma.menuCategory.count({ where: { id: categoryId, storeId } }))) throw bad("category_not_found");
  }

  @Post("items")
  async addItem(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const b = parse(
      z.object({ ...itemFields, description: itemFields.description.default(null), weightLabel: itemFields.weightLabel.default(null), unit: itemFields.unit.default("pcs"), imageUrl: itemFields.imageUrl.default(""), emoji: itemFields.emoji.default(""), available: itemFields.available.default(true), sort: itemFields.sort.optional() }),
      body,
    );
    await this.assertCategory(storeId, b.categoryId);
    const last = await this.prisma.menuItem.aggregate({ where: { categoryId: b.categoryId }, _max: { sort: true } });
    const item = await this.prisma.menuItem.create({
      data: {
        ...b, storeId, sort: b.sort ?? (last._max.sort ?? -1) + 1, name: clean(b.name),
        description: b.description ? clean(b.description) : Prisma.DbNull, weightLabel: b.weightLabel ? clean(b.weightLabel) : Prisma.DbNull,
      },
    });
    await this.applications.menuChanged(storeId);
    return item;
  }

  /** Full item edit (owners and managers). The stop-list toggle for all staff stays at PATCH items/:id in StoreController. */
  @Put("items/:id")
  async updateItem(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("id") id: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const b = parse(z.object(itemFields).partial(), body);
    if (b.categoryId) await this.assertCategory(storeId, b.categoryId);
    const { count } = await this.prisma.menuItem.updateMany({
      where: { id, storeId },
      data: {
        ...b,
        name: b.name && clean(b.name),
        description: b.description === undefined ? undefined : b.description ? clean(b.description) : Prisma.DbNull,
        weightLabel: b.weightLabel === undefined ? undefined : b.weightLabel ? clean(b.weightLabel) : Prisma.DbNull,
      },
    });
    if (!count) throw notFound("item_not_found");
    // Sizes and extras are for dishes sold by the piece.
    if (b.unit === "kg") await this.prisma.menuOptionGroup.deleteMany({ where: { itemId: id } });
    await this.applications.menuChanged(storeId);
    return this.prisma.menuItem.findUniqueOrThrow({ where: { id } });
  }

  /**
   * A dish's sizes and extras, all at once, in the order given. Groups and options left out are removed;
   * those sent with their id keep it, so carts that hold them stay valid.
   */
  @Put("items/:id/options")
  async setOptions(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("id") id: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const b = parse(z.object({ groups: z.array(optionGroupBody).max(MAX_OPTION_GROUPS) }), body);
    const item = await this.prisma.menuItem.findFirst({ where: { id, storeId }, include: { optionGroups: { include: { options: true } } } });
    if (!item) throw notFound("item_not_found");
    if (b.groups.length && item.unit !== "pcs") throw bad("options_invalid");
    b.groups.forEach((g, index) => {
      if (!validOptionGroup(g)) throw bad("option_group_invalid", { index });
    });
    const groups = new Set(item.optionGroups.map((g) => g.id));
    // An option keeps its id only in its own group; moved elsewhere, it is a new option.
    const optionGroup = new Map(item.optionGroups.flatMap((g) => g.options.map((o) => [o.id, g.id] as const)));
    await this.prisma.$transaction(async (tx) => {
      const kept = b.groups.flatMap((g) => (g.id && groups.has(g.id) ? [g.id] : []));
      await tx.menuOptionGroup.deleteMany({ where: { itemId: id, id: { notIn: kept } } });
      for (const [sort, g] of b.groups.entries()) {
        const data = { name: clean(g.name), min: g.min, max: g.max, sort };
        const group = g.id && groups.has(g.id) ? await tx.menuOptionGroup.update({ where: { id: g.id }, data }) : await tx.menuOptionGroup.create({ data: { ...data, itemId: id } });
        const own = g.options.flatMap((o) => (o.id && optionGroup.get(o.id) === group.id ? [o.id] : []));
        await tx.menuOption.deleteMany({ where: { groupId: group.id, id: { notIn: own } } });
        for (const [i, o] of g.options.entries()) {
          const option = { name: clean(o.name), price: o.price, available: o.available, sort: i };
          if (o.id && own.includes(o.id)) await tx.menuOption.update({ where: { id: o.id }, data: option });
          else await tx.menuOption.create({ data: { ...option, groupId: group.id } });
        }
      }
    });
    await this.applications.menuChanged(storeId);
    return this.prisma.menuOptionGroup.findMany({ where: { itemId: id }, ...optionGroupsInclude });
  }

  /** Past orders keep their own copy of the name and price, so deleting an item doesn't change them. */
  @Delete("items/:id")
  async deleteItem(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("id") id: string) {
    await this.require(user, storeId, "owner", "manager");
    const { count } = await this.prisma.menuItem.deleteMany({ where: { id, storeId } });
    if (!count) throw notFound("item_not_found");
    await this.applications.menuChanged(storeId);
    return { ok: true };
  }

  // ---------- staff ----------

  @Get("staff")
  async staff(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.role(user, storeId);
    return this.prisma.storeStaff.findMany({ where: { storeId }, include: { user: { select: { id: true, name: true, phone: true } } } });
  }

  @Post("staff")
  async addStaff(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner");
    const b = parse(z.object({ phone, name: z.string().trim().max(60).default(""), role: z.enum(["owner", "manager", "cashier"]).default("cashier") }), body);
    const existing = await this.prisma.user.findUnique({ where: { phone: b.phone } });
    if (existing && existing.role !== "customer" && existing.role !== "store_staff") throw bad("user_has_other_role");
    if (!existing) {
      // Nobody has this number on Zarify yet: the account is theirs from the start.
      const u = await this.prisma.user.create({ data: { phone: b.phone, name: b.name, role: "store_staff" } });
      return this.prisma.storeStaff.create({ data: { userId: u.id, storeId, role: b.role } });
    }
    const at = { userId_storeId: { userId: existing.id, storeId } };
    if (await this.prisma.storeStaff.findUnique({ where: at })) {
      if (b.role !== "owner") await this.assertOwnerLeft(storeId, existing.id);
      return this.prisma.storeStaff.update({ where: at, data: { role: b.role } });
    }
    // Somebody's account: they are asked first, and keep the name they gave themselves.
    const invite = await this.prisma.staffInvite.upsert({ where: at, create: { userId: existing.id, storeId, role: b.role }, update: { role: b.role } });
    const { name } = await this.prisma.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true } });
    this.push.notify([existing.id], "staff_invite", { store: name }, "/profile");
    return { ...invite, invited: true };
  }

  /** People asked to join who have not answered yet. */
  @Get("staff-invites")
  async invites(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.require(user, storeId, "owner");
    return this.prisma.staffInvite.findMany({ where: { storeId }, select: { userId: true, role: true, createdAt: true, user: { select: { phone: true } } }, orderBy: { createdAt: "asc" } });
  }

  @Delete("staff-invites/:userId")
  async withdrawInvite(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("userId") userId: string) {
    await this.require(user, storeId, "owner");
    await this.prisma.staffInvite.deleteMany({ where: { storeId, userId } });
    return { ok: true };
  }

  private async assertOwnerLeft(storeId: string, userId: string) {
    const owners = await this.prisma.storeStaff.count({ where: { storeId, role: "owner", userId: { not: userId } } });
    if (!owners) throw bad("last_owner");
  }

  @Patch("staff/:userId")
  async setStaffRole(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("userId") userId: string, @Body() body: unknown) {
    await this.require(user, storeId, "owner");
    const { role } = parse(z.object({ role: z.enum(["owner", "manager", "cashier"]) }), body);
    if (role !== "owner") await this.assertOwnerLeft(storeId, userId);
    return this.prisma.storeStaff.update({ where: { userId_storeId: { userId, storeId } }, data: { role } });
  }

  @Delete("staff/:userId")
  async removeStaff(@CurrentUser() user: User, @Param("storeId") storeId: string, @Param("userId") userId: string) {
    await this.require(user, storeId, "owner");
    await this.assertOwnerLeft(storeId, userId);
    await this.prisma.storeStaff.delete({ where: { userId_storeId: { userId, storeId } } });
    // Back to a plain customer when they no longer work anywhere; an admin stays an admin.
    if (!(await this.prisma.storeStaff.count({ where: { userId } }))) await this.prisma.user.updateMany({ where: { id: userId, role: "store_staff" }, data: { role: "customer" } });
    return { ok: true };
  }

  // ---------- reports and settlement ----------

  /**
   * Orders and money by day for `from`..`to` (venue-local dates, at most 92 days).
   * Revenue is the item total of delivered orders; commission and payout follow the venue's rate.
   */
  @Get("report")
  async report(@CurrentUser() user: User, @Param("storeId") storeId: string, @Query() query: unknown) {
    await this.require(user, storeId, "owner", "manager");
    const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
    const q = parse(z.object({ from: date, to: date }), query);
    const span = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (!(span >= 0 && span <= 92)) throw bad("range_invalid");
    const store = await this.prisma.store.findUniqueOrThrow({ where: { id: storeId }, include: { city: true, partner: true } });
    const tz = store.city.timezone;
    // A day either side covers every time zone; rows are then filtered by their local date.
    const orders = await this.prisma.order.findMany({
      where: { storeId, createdAt: { gte: new Date(Date.parse(q.from) - 86_400_000), lt: new Date(Date.parse(q.to) + 2 * 86_400_000) } },
      select: { createdAt: true, status: true, subtotal: true, items: { select: { name: true, quantity: true, unit: true, lineTotal: true, menuItemId: true } } },
    });
    const localDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const days = new Map<string, { date: string; orders: number; delivered: number; cancelled: number; revenue: number }>();
    for (let t = Date.parse(q.from); t <= Date.parse(q.to); t += 86_400_000) {
      const d = new Date(t).toISOString().slice(0, 10);
      days.set(d, { date: d, orders: 0, delivered: 0, cancelled: 0, revenue: 0 });
    }
    const items = new Map<string, { name: unknown; quantity: number; unit: string; revenue: number }>();
    for (const o of orders) {
      const day = days.get(localDate(o.createdAt));
      if (!day) continue;
      day.orders++;
      if (["cancelled", "rejected", "failed_delivery"].includes(o.status)) day.cancelled++;
      if (o.status !== "delivered") continue;
      day.delivered++;
      day.revenue += o.subtotal;
      for (const i of o.items) {
        const x = items.get(i.menuItemId) ?? { name: i.name, quantity: 0, unit: i.unit, revenue: 0 };
        x.quantity += i.quantity;
        x.revenue += i.lineTotal;
        items.set(i.menuItemId, x);
      }
    }
    const list = [...days.values()];
    const sum = (k: "orders" | "delivered" | "cancelled" | "revenue") => list.reduce((a, d) => a + d[k], 0);
    const revenue = sum("revenue");
    const { commission, payout } = storePayout(revenue, store.partner.commissionPercent);
    return {
      currency: store.city.currency,
      commissionPercent: store.partner.commissionPercent,
      days: list,
      totals: { orders: sum("orders"), delivered: sum("delivered"), cancelled: sum("cancelled"), revenue, commission, payout, averageCheck: sum("delivered") ? Math.round(revenue / sum("delivered")) : 0 },
      topItems: [...items.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    };
  }

  @Get("ledger")
  async ledger(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.require(user, storeId, "owner", "manager");
    return this.prisma.ledgerEntry.findMany({
      where: { OR: [{ fromParty: "store", fromId: storeId }, { toParty: "store", toId: storeId }] },
      include: { order: { select: { number: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
  }
}
