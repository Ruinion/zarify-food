import { Body, Controller, Get, HttpCode, Patch, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { LOCALES } from "@zarify/shared";
import { z } from "zod";
import { parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { Auth, CurrentUser } from "./auth.guard";
import { AuthService } from "./auth.service";

/** E.164 phone: + and 8–15 digits. */
const phone = z.string().regex(/^\+[1-9]\d{7,14}$/, "phone must be E.164, e.g. +998901234567");

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post("auth/otp/request")
  @HttpCode(200)
  request(@Body() body: unknown) {
    return this.auth.requestCode(parse(z.object({ phone }), body).phone);
  }

  @Post("auth/otp/verify")
  @HttpCode(200)
  verify(@Body() body: unknown) {
    const b = parse(z.object({ phone, code: z.string().regex(/^\d{4}$/) }), body);
    return this.auth.verifyCode(b.phone, b.code);
  }

  @Get("me")
  @Auth()
  me(@CurrentUser() user: User) {
    return user;
  }

  @Patch("me")
  @Auth()
  update(@CurrentUser() user: User, @Body() body: unknown) {
    const b = parse(z.object({ name: z.string().trim().min(1).max(60).optional(), locale: z.enum(LOCALES).optional() }), body);
    return this.prisma.user.update({ where: { id: user.id }, data: b });
  }
}
