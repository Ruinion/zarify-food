import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import type { User } from "@prisma/client";
import { LOCALES } from "@zarify/shared";
import { z } from "zod";
import { parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { Auth, CurrentUser } from "./auth.guard";
import { AuthService } from "./auth.service";

/** E.164 phone: + and 8–15 digits. */
const phone = z.string().regex(/^\+[1-9]\d{7,14}$/, "phone_invalid");

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post("auth/otp/request")
  @HttpCode(200)
  request(@Body() body: unknown, @Req() req: Request) {
    // The app's language and platform pick the message text and help the provider's anti-fraud checks.
    const b = parse(z.object({ phone, locale: z.enum(LOCALES).optional(), platform: z.enum(["ios", "android", "web"]).optional() }), body);
    return this.auth.requestCode(b.phone, { locale: b.locale, platform: b.platform, ip: req.ip, userAgent: req.get("user-agent") });
  }

  /** Whether the code reached the phone (codes sent through Prelude): the sign-in screen asks every few seconds. */
  @Get("auth/otp/:requestId")
  delivery(@Param("requestId") requestId: string) {
    return this.auth.codeDelivery(requestId);
  }

  /** Prelude's delivery reports. Its callback URL is `…/v1/webhooks/prelude?token=<PRELUDE_WEBHOOK_TOKEN>`. */
  @Post("webhooks/prelude")
  @HttpCode(200)
  preludeWebhook(@Query("token") token: string | undefined, @Body() body: unknown) {
    return this.auth.preludeEvent(token, body);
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
