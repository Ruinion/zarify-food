import { Controller, Get, Param, Post, Query, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { User } from "@prisma/client";
import type { Request, Response } from "express";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { bad, notFound } from "../common/http";
import { OrdersService } from "../orders/orders.service";
import { FilesService, MAX_UPLOAD_BYTES, PRIVATE_LINK_SEC, publicBase } from "./files.service";

/** Where public pictures are linked from: FILES_PUBLIC_URL (e.g. a CDN in front of /v1/files), else the API. */
const picturesBase = (req: Request) => process.env.FILES_PUBLIC_URL?.replace(/\/$/, "") ?? `${publicBase(req)}/v1/files`;

@Controller()
export class FilesController {
  constructor(
    private readonly files: FilesService,
    private readonly orders: OrdersService,
  ) {}

  /** A venue's staff (or an admin) uploads a picture: multipart field `file`. Answers `{ url }` to put in imageUrl. */
  @Post("partner/stores/:storeId/uploads")
  @Auth()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 4 * MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(@CurrentUser() user: User, @Param("storeId") storeId: string, @UploadedFile() file: { buffer: Buffer; size: number } | undefined, @Req() req: Request) {
    await this.orders.assertStaff(user, storeId);
    if (!file) throw bad("file_required");
    const name = await this.files.saveImage(file.buffer);
    return { url: `${picturesBase(req)}/${name}` };
  }

  /** Any signed-in user uploads a photo to send in a chat. Answers `{ name, url }`; send `name` as the message's `image`. */
  @Post("chat/uploads")
  @Auth()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 4 * MAX_UPLOAD_BYTES, files: 1 } }))
  async chatUpload(@UploadedFile() file: { buffer: Buffer; size: number } | undefined, @Req() req: Request) {
    if (!file) throw bad("file_required");
    const name = await this.files.saveImage(file.buffer);
    return { name, url: `${picturesBase(req)}/${name}` };
  }

  /** A private file (a courier's document), through a signed link the API gave its owner or an admin. */
  @Get("files/private/:name")
  async getPrivate(@Param("name") name: string, @Query("exp") exp: string, @Query("sig") sig: string, @Res() res: Response) {
    if (!this.files.verify(name, exp, sig)) throw notFound("file_not_found");
    const f = await this.files.read(`private/${name}`);
    if (!f) throw notFound("file_not_found");
    res.setHeader("Content-Type", f.mime);
    res.setHeader("Cache-Control", `private, max-age=${PRIVATE_LINK_SEC}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.send(f.data);
  }

  @Get("files/:name")
  async get(@Param("name") name: string, @Res() res: Response) {
    const f = await this.files.read(name);
    if (!f) throw notFound("file_not_found");
    res.setHeader("Content-Type", f.mime);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(f.data);
  }
}
