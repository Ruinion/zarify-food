import { Injectable } from "@nestjs/common";
import type { CourierDocKind, User } from "@prisma/client";
import { COURIER_DOC_KINDS, missingCourierDocs, requiredCourierDocs } from "@zarify/shared";
import { z } from "zod";
import { bad, notFound, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { FilesService } from "../files/files.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";

export const docKind = z.enum(COURIER_DOC_KINDS);

export const reviewBody = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved"), expiresAt: z.coerce.date().nullable().optional() }),
  z.object({ status: z.literal("rejected"), reason: z.string().trim().min(1).max(300) }),
]);

/**
 * Courier documents: the courier photographs them in the app (or an admin uploads a scan), an admin
 * approves or rejects each one. A Shaeen Adolt courier is approved only once every document their vehicle
 * needs is approved and not expired (see `requiredCourierDocs`). The photos are private: only the
 * courier and admins get links to them, and a link works for 15 minutes.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly live: RealtimeService,
    private readonly push: PushService,
  ) {}

  /** What the courier must upload and what they have, with links to the photos. */
  async list(courierId: string, base: string) {
    const c = await this.prisma.courier.findUnique({ where: { userId: courierId }, select: { vehicle: true, documents: { orderBy: { createdAt: "asc" } } } });
    if (!c) throw notFound("courier_not_found");
    return {
      required: requiredCourierDocs(c.vehicle),
      missing: missingCourierDocs(c.vehicle, c.documents),
      documents: c.documents.map((d) => ({
        kind: d.kind,
        status: d.status,
        rejectReason: d.rejectReason,
        expiresAt: d.expiresAt,
        reviewedAt: d.reviewedAt,
        updatedAt: d.updatedAt,
        url: this.files.signedUrl(base, d.file),
      })),
    };
  }

  /** A new photo of a document replaces the old one and waits for review again. */
  async upload(courierId: string, kind: CourierDocKind, data: Buffer) {
    const c = await this.prisma.courier.findUnique({ where: { userId: courierId }, select: { userId: true } });
    if (!c) throw notFound("courier_not_found");
    const file = await this.files.saveImage(data, { private: true });
    const before = await this.prisma.courierDocument.findUnique({ where: { courierId_kind: { courierId, kind } } });
    const fresh = { file, status: "pending" as const, rejectReason: null, expiresAt: null, reviewedById: null, reviewedAt: null };
    const doc = await this.prisma.courierDocument.upsert({ where: { courierId_kind: { courierId, kind } }, create: { courierId, kind, ...fresh }, update: fresh });
    if (before) await this.files.remove(before.file);
    this.live.publish(["admin", `courier:${courierId}`], { type: "changed", scope: "courier", id: courierId });
    return { kind: doc.kind, status: doc.status };
  }

  async review(admin: User, courierId: string, kind: CourierDocKind, body: unknown) {
    const b = parse(reviewBody, body);
    const doc = await this.prisma.courierDocument.findUnique({ where: { courierId_kind: { courierId, kind } } });
    if (!doc) throw notFound("document_not_found");
    const updated = await this.prisma.courierDocument.update({
      where: { id: doc.id },
      data:
        b.status === "approved"
          ? { status: "approved", rejectReason: null, expiresAt: b.expiresAt ?? null, reviewedById: admin.id, reviewedAt: new Date() }
          : { status: "rejected", rejectReason: b.reason, expiresAt: null, reviewedById: admin.id, reviewedAt: new Date() },
    });
    if (b.status === "rejected") this.push.notify([courierId], "courier_document_rejected", {}, "/courier/documents");
    this.live.publish(["admin", `courier:${courierId}`, `user:${courierId}`], { type: "changed", scope: "courier", id: courierId });
    return { kind: updated.kind, status: updated.status, rejectReason: updated.rejectReason, expiresAt: updated.expiresAt };
  }

  /** Refuse to approve a Shaeen Adolt courier whose documents are not all approved. */
  async assertComplete(courierId: string) {
    const c = await this.prisma.courier.findUnique({ where: { userId: courierId }, select: { vehicle: true, kind: true, documents: true } });
    if (!c || c.kind !== "platform") return;
    const missing = missingCourierDocs(c.vehicle, c.documents);
    if (missing.length) throw bad("courier_documents_missing", { missing });
  }

  /** Delete a courier's photos (an application withdrawn). */
  async removeAll(courierId: string) {
    const docs = await this.prisma.courierDocument.findMany({ where: { courierId }, select: { file: true } });
    for (const d of docs) await this.files.remove(d.file);
  }
}
