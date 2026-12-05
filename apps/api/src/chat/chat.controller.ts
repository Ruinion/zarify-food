import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import type { User } from "@prisma/client";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { parse } from "../common/http";
import { FILE_NAME } from "../files/files.service";
import { ChatService } from "./chat.service";

/** Text, a photo (a name from POST chat/uploads), or both. */
const message = z
  .object({ body: z.string().trim().max(1000).default(""), image: z.string().regex(FILE_NAME).nullish() })
  .refine((m) => m.body || m.image, "message_empty")
  .transform((m) => ({ body: m.body, image: m.image ?? null }));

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
    return this.chat.sendOrder(user, id, parse(message, body));
  }

  @Get("me/support")
  @Auth()
  support(@CurrentUser() user: User) {
    return this.chat.mySupport(user);
  }

  @Post("me/support")
  @Auth()
  sendSupport(@CurrentUser() user: User, @Body() body: unknown) {
    return this.chat.sendSupport(user, parse(message, body));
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

  @Get("admin/support/replies")
  @Auth("admin")
  replies() {
    return this.chat.cannedReplies();
  }

  @Post("admin/support/replies")
  @Auth("admin")
  addReply(@Body() body: unknown) {
    return this.chat.addCannedReply(parse(z.object({ title: z.string().trim().min(1).max(60), body: z.string().trim().min(1).max(1000) }), body));
  }

  @Delete("admin/support/replies/:id")
  @Auth("admin")
  @HttpCode(200)
  removeReply(@Param("id") id: string) {
    return this.chat.removeCannedReply(id);
  }

  @Get("admin/support/:threadId")
  @Auth("admin")
  thread(@CurrentUser() user: User, @Param("threadId") id: string) {
    return this.chat.adminThread(user, id);
  }

  @Post("admin/support/:threadId")
  @Auth("admin")
  reply(@CurrentUser() user: User, @Param("threadId") id: string, @Body() body: unknown) {
    return this.chat.adminReply(user, id, parse(message, body));
  }

  /** Assign the conversation to an admin; `assigneeId: null` releases it. */
  @Patch("admin/support/:threadId")
  @Auth("admin")
  assign(@Param("threadId") id: string, @Body() body: unknown) {
    return this.chat.assign(id, parse(z.object({ assigneeId: z.string().nullable() }), body).assigneeId);
  }
}
