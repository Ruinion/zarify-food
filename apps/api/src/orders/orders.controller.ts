import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { parse } from "../common/http";
import { orderInput, OrdersService } from "./orders.service";

@Controller("orders")
@Auth()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Price breakdown for the checkout screen, without creating an order. */
  @Post("quote")
  @HttpCode(200)
  async quote(@CurrentUser() user: User, @Body() body: unknown) {
    const q = await this.orders.quote(user, parse(orderInput, body));
    return { ...q.price, distanceKm: q.distanceKm, distanceByRoad: q.distanceByRoad, currency: q.store.city.currency, cash: q.cash };
  }

  @Post()
  create(@CurrentUser() user: User, @Body() body: unknown) {
    return this.orders.create(user, parse(orderInput, body));
  }

  @Get()
  list(@CurrentUser() user: User) {
    return this.orders.listForCustomer(user);
  }

  /** Promo codes to suggest at checkout: those this customer can use at the venue now. */
  @Get("promos")
  promos(@CurrentUser() user: User, @Query() query: unknown) {
    return this.orders.promosFor(user, parse(z.object({ storeId: z.string() }), query).storeId);
  }

  @Get(":id")
  get(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.getVisible(user, id);
  }

  /** Call the courier (as the customer) or the customer (as the courier): Shaeen Adolt's number rings you back and connects you. */
  @Post(":id/call")
  @HttpCode(200)
  call(@CurrentUser() user: User, @Param("id") id: string) {
    return this.orders.call(user, id);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    const { reason } = parse(z.object({ reason: z.string().max(200).default("") }), body ?? {});
    return this.orders.cancelByCustomer(user, id, reason);
  }

  @Post(":id/rating")
  rate(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        food: z.number().int().min(1).max(5),
        courier: z.number().int().min(1).max(5).optional(),
        tags: z.array(z.string().max(40)).max(10).default([]),
        comment: z.string().max(1000).default(""),
      }),
      body,
    );
    return this.orders.rate(user, id, b);
  }
}
