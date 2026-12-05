import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { parse } from "../common/http";
import { ChatService } from "./chat.service";

const message = z.object({ body: z.string().trim().min(1).max(1000) });

@Controller()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get("orders/:id/chat")
  @Auth()
  orderChat(@CurrentUser() user: User, @Param("id") id: string) {
    return this.chat.orderChat(user, id);
  }

  @Post("orders/:id/chat")
  @Auth()
  sendOrder(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.chat.sendOrder(user, id, parse(message, body).body);
  }

  @Get("me/support")
  @Auth()
  support(@CurrentUser() user: User) {
    return this.chat.mySupport(user);
  }

  @Post("me/support")
  @Auth()
  sendSupport(@CurrentUser() user: User, @Body() body: unknown) {
    return this.chat.sendSupport(user, parse(message, body).body);
  }

  @Get("me/chats/unread")
  @Auth()
  unread(@CurrentUser() user: User) {
    return this.chat.unread(user);
  }

  @Get("admin/support")
  @Auth("admin")
  inbox() {
    return this.chat.inbox();
  }

  @Get("admin/support/:threadId")
  @Auth("admin")
  thread(@CurrentUser() user: User, @Param("threadId") id: string) {
    return this.chat.adminThread(user, id);
  }

  @Post("admin/support/:threadId")
  @Auth("admin")
  reply(@CurrentUser() user: User, @Param("threadId") id: string, @Body() body: unknown) {
    return this.chat.adminReply(user, id, parse(message, body).body);
  }
}
