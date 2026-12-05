import { Body, Controller, Delete, HttpCode, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { parse } from "../common/http";
import { PushService } from "./push.service";

/** Expo push tokens look like ExponentPushToken[...] (or ExpoPushToken[...]). */
const token = z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/, "not an Expo push token");

@Controller("me/push-token")
@Auth()
export class PushController {
  constructor(private readonly push: PushService) {}

  @Post()
  @HttpCode(200)
  async register(@CurrentUser() user: User, @Body() body: unknown) {
    const b = parse(z.object({ token, platform: z.enum(["ios", "android"]) }), body);
    await this.push.register(user.id, b.token, b.platform);
    return { ok: true };
  }

  @Delete()
  @HttpCode(200)
  async unregister(@CurrentUser() user: User, @Body() body: unknown) {
    await this.push.unregister(user.id, parse(z.object({ token }), body).token);
    return { ok: true };
  }
}
