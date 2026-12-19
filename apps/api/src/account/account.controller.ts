import { Controller, Delete, Get, HttpCode } from "@nestjs/common";
import type { User } from "@prisma/client";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { AccountService } from "./account.service";

@Controller()
export class AccountController {
  constructor(private readonly account: AccountService) {}

  /** Whether the account can be deleted now; `reason` is the error code DELETE /me would answer with. */
  @Get("me/deletion")
  @Auth()
  async check(@CurrentUser() user: User) {
    const reason = await this.account.refusal(user);
    return reason ? { allowed: false, reason } : { allowed: true };
  }

  /** Delete the signed-in account and its personal data. The token stops working. */
  @Delete("me")
  @HttpCode(200)
  @Auth()
  delete(@CurrentUser() user: User) {
    return this.account.delete(user);
  }
}
