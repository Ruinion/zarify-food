import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseInterceptors } from "@nestjs/common";
import type { User } from "@prisma/client";
import type { Request } from "express";
import { z } from "zod";
import { Auth, CurrentUser } from "../auth/auth.guard";
import { parse } from "../common/http";
import { publicBase } from "../files/files.service";
import { ApplicationService, venueDocKind, venueSection } from "../store/application.service";
import { AuditInterceptor } from "./audit.interceptor";

/** Admin web: venues that signed up by themselves, and their checks (see ApplicationService). */
@Controller("admin/applications")
@Auth("admin")
@UseInterceptors(AuditInterceptor)
export class AdminApplicationsController {
  constructor(private readonly applications: ApplicationService) {}

  /** `status`: one state; none: every application not yet approved. */
  @Get()
  list(@Query() query: unknown) {
    const q = parse(z.object({ status: z.enum(["draft", "pending", "changes", "approved", "rejected"]).optional() }), query);
    return this.applications.list(q.status);
  }

  @Get(":storeId")
  get(@Param("storeId") storeId: string, @Req() req: Request) {
    return this.applications.get(storeId, publicBase(req));
  }

  /** `{ status: "approved", expiresAt? }` or `{ status: "rejected", reason }`. */
  @Post(":storeId/documents/:kind/review")
  @HttpCode(200)
  reviewDocument(@CurrentUser() admin: User, @Param("storeId") storeId: string, @Param("kind") kind: string, @Body() body: unknown) {
    return this.applications.reviewDocument(admin, storeId, parse(venueDocKind, kind), body);
  }

  /** A newer copy an approved venue sent: `{ status: "approved", expiresAt? }` replaces the old one, `{ status: "rejected", reason }` keeps it. */
  @Post(":storeId/documents/:kind/renewal")
  @HttpCode(200)
  reviewRenewal(@CurrentUser() admin: User, @Param("storeId") storeId: string, @Param("kind") kind: string, @Body() body: unknown) {
    return this.applications.reviewRenewal(admin, storeId, parse(venueDocKind, kind), body);
  }

  /** A section checked as a whole (info, legal, menu): `{ status: "ok" }` or `{ status: "bad", reason }`. */
  @Post(":storeId/sections/:section/review")
  @HttpCode(200)
  reviewSection(@Param("storeId") storeId: string, @Param("section") section: string, @Body() body: unknown) {
    return this.applications.reviewSection(storeId, parse(venueSection, section), body);
  }

  /** `{ decision: "approve" }`, `{ decision: "changes", note? }` or `{ decision: "reject", reason }`. */
  @Post(":storeId/decision")
  @HttpCode(200)
  decide(@Param("storeId") storeId: string, @Body() body: unknown) {
    return this.applications.decide(storeId, body);
  }
}
