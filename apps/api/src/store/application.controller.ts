import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { User } from "@prisma/client";
import type { Request } from "express";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, forbidden, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { MAX_UPLOAD_BYTES, publicBase } from "../files/files.service";
import { OrdersService } from "../orders/orders.service";
import { ApplicationService, venueDocKind } from "./application.service";

/** Partner web: a venue's own application (see ApplicationService). Only its owners change it. */
@Controller("partner")
@Auth()
export class ApplicationController {
  constructor(
    private readonly applications: ApplicationService,
    private readonly orders: OrdersService,
    private readonly prisma: PrismaService,
  ) {}

  private async assertOwner(user: User, storeId: string) {
    if (user.role === "admin") return;
    const s = await this.prisma.storeStaff.findUnique({ where: { userId_storeId: { userId: user.id, storeId } } });
    if (!s) throw forbidden("not_store_staff");
    if (s.role !== "owner") throw forbidden("role_not_allowed");
  }

  /** Start an application (any signed-in customer); answers the venue's id. A second call answers the one in progress. */
  @Post("applications")
  @HttpCode(200)
  create(@CurrentUser() user: User, @Body() body: unknown) {
    return this.applications.create(user, body);
  }

  @Get("stores/:storeId/application")
  async get(@CurrentUser() user: User, @Param("storeId") storeId: string, @Req() req: Request) {
    await this.orders.assertStaff(user, storeId);
    return this.applications.get(storeId, publicBase(req));
  }

  /** `info` (name, cuisine, address, location, phone, cover, halal) and/or `legal` (legal and bank details). */
  @Patch("stores/:storeId/application")
  async update(@CurrentUser() user: User, @Param("storeId") storeId: string, @Body() body: unknown) {
    await this.assertOwner(user, storeId);
    return this.applications.update(storeId, body);
  }

  /** A document or photo: multipart field `file`, and `expiresAt` for the sanitary and halal certificates. */
  @Post("stores/:storeId/application/documents/:kind")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 4 * MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(
    @CurrentUser() user: User,
    @Param("storeId") storeId: string,
    @Param("kind") kind: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Body() body: { expiresAt?: string } | undefined,
  ) {
    await this.assertOwner(user, storeId);
    const k = parse(venueDocKind, kind);
    if (!file) throw bad("file_required");
    return this.applications.upload(storeId, k, file.buffer, body?.expiresAt);
  }

  /** An approved venue's newer copy of a document (multipart `file`, `expiresAt` for certificates); the old one stays in effect until it is checked. */
  @Post("stores/:storeId/documents/:kind/renew")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 4 * MAX_UPLOAD_BYTES, files: 1 } }))
  async renew(
    @CurrentUser() user: User,
    @Param("storeId") storeId: string,
    @Param("kind") kind: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Body() body: { expiresAt?: string } | undefined,
  ) {
    await this.assertOwner(user, storeId);
    const k = parse(venueDocKind, kind);
    if (!file) throw bad("file_required");
    return this.applications.renew(storeId, k, file.buffer, body?.expiresAt);
  }

  @Post("stores/:storeId/application/submit")
  @HttpCode(200)
  async submit(@CurrentUser() user: User, @Param("storeId") storeId: string) {
    await this.assertOwner(user, storeId);
    return this.applications.submit(storeId);
  }
}
