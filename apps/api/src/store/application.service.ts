import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { Prisma, type StoreDocKind, type StoreVerification, type User } from "@prisma/client";
import {
  BANK_ACCOUNT,
  EXPIRING_VENUE_DOCS,
  normalizeAccount,
  requiredVenueDocs,
  VENUE_DOC_KINDS,
  VENUE_FILE_KINDS,
  VENUE_REVIEW_SECTIONS,
  VENUE_DOC_RENEW_DAYS,
  venueDocsDue,
  venueComplete,
  venueReviewState,
  venueSections,
  type VenueDocKind,
  type VenueReview,
  type VenueReviewSection,
} from "@zarify/shared";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { bad, notFound, parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { FilesService } from "../files/files.service";
import { PushService } from "../push/push.service";
import { RealtimeService } from "../realtime/realtime.service";

export const venueDocKind = z.enum(VENUE_FILE_KINDS as [VenueDocKind, ...VenueDocKind[]]);
export const venueSection = z.enum(VENUE_REVIEW_SECTIONS);

const text = (max: number) => z.string().trim().max(max);
const partialText = z.record(z.string().regex(/^[a-z]{2}$/), text(200));

export const newApplication = z.object({
  type: z.enum(["restaurant", "shop"]),
  name: text(80).min(2),
  cityId: z.string(),
  /** The owner's name, if the account has none yet. */
  ownerName: text(60).min(1).optional(),
});

const infoBody = z.object({
  name: text(80).min(2),
  cuisine: partialText,
  address: partialText,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  phone: z.union([z.literal(""), z.string().regex(/^\+\d{7,15}$/, "phone_invalid")]),
  imageUrl: z.union([z.literal(""), z.string().url().max(500)]),
  halal: z.boolean(),
});
const legalBody = z.object({
  legalForm: z.enum(["llc", "sole"]),
  legalName: text(160),
  taxId: z.string().regex(/^\d{0,12}$/, "tax_id_invalid"),
  bankName: text(120),
  bankCode: z.string().regex(/^\d{0,11}$/, "bank_code_invalid"),
  bankAccount: z.string().max(60).transform(normalizeAccount).refine((v) => !v || BANK_ACCOUNT.test(v), "bank_account_invalid"),
});
export const applicationUpdate = z.object({ info: infoBody.partial().optional(), legal: legalBody.partial().optional() });

export const docReview = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved"), expiresAt: z.coerce.date().nullable().optional() }),
  z.object({ status: z.literal("rejected"), reason: text(300).min(1) }),
]);
export const sectionReview = z.discriminatedUnion("status", [z.object({ status: z.literal("ok") }), z.object({ status: z.literal("bad"), reason: text(300).min(1) })]);
export const decisionBody = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approve") }),
  z.object({ decision: z.literal("changes"), note: text(500).optional() }),
  z.object({ decision: z.literal("reject"), reason: text(500).min(1) }),
]);

/** While the partner can still change the application. */
const EDITABLE: StoreVerification[] = ["draft", "pending", "changes"];
/** Sent, so an admin is (or will be) looking at it: a change makes the changed item unchecked again. */
const SENT: StoreVerification[] = ["pending", "changes"];
/** An approved venue's document waiting for an admin: a newer copy, or one it sent only after approval. */
export const DOC_TO_CHECK = { OR: [{ renewalStatus: "pending" as const }, { status: "pending" as const }] };

const LATIN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", ӣ: "i", й: "y", к: "k", қ: "q", л: "l", м: "m", н: "n", о: "o",
  п: "p", р: "r", с: "s", т: "t", у: "u", ӯ: "u", ф: "f", х: "kh", ҳ: "h", ц: "ts", ч: "ch", ҷ: "j", ш: "sh", щ: "sh", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  ş: "s", ğ: "g", ı: "i", ç: "c", ö: "o", ü: "u",
};
/** A link name from the venue's name: Latin letters, a random tail so two venues of the same name both get one. */
export function venueSlug(name: string): string {
  const base = [...name.toLowerCase()]
    .map((c) => LATIN[c] ?? c)
    .join("")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `${base || "venue"}-${randomBytes(2).toString("hex")}`;
}

/**
 * Venues that sign up by themselves. Anyone signed in (not a courier or admin) starts an application on the
 * partner web; it creates the partner, a hidden venue (closed, `draft`) and makes them its owner. They fill in
 * the venue's details, photos, documents, legal details and at least MIN_MENU_ITEMS dishes, then send it. An
 * admin checks each document and section and approves the venue, sends it back for changes, or rejects it.
 * Customers see a venue only once it is approved; venues admins create are approved from the start.
 */
@Injectable()
export class ApplicationService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly live: RealtimeService,
    private readonly push: PushService,
  ) {}

  onModuleInit() {
    // Once an hour, remind owners of documents running out (each expiry date once).
    if (process.env.BACKGROUND_TICKS !== "off") this.timer = setInterval(() => void this.remindDue().catch(() => undefined), 3600_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async create(user: User, body: unknown) {
    const b = parse(newApplication, body);
    if (user.role !== "customer" && user.role !== "store_staff") throw bad("already_has_role", { role: user.role });
    // One application at a time: send back the one still in progress.
    const open = await this.prisma.store.findFirst({
      where: { verification: { in: EDITABLE }, staff: { some: { userId: user.id, role: "owner" } } },
      select: { id: true },
    });
    if (open) return { id: open.id };
    const city = await this.prisma.city.findUnique({ where: { id: b.cityId }, select: { id: true, active: true } });
    if (!city?.active) throw bad("city_not_found");
    const store = await this.prisma.$transaction(async (tx) => {
      const partner = await tx.partner.create({ data: { name: b.name, type: b.type } });
      const s = await tx.store.create({
        data: {
          slug: venueSlug(b.name), partnerId: partner.id, cityId: city.id, name: b.name, cuisine: {}, address: {}, lat: 0, lng: 0,
          isOpen: false, verification: "draft", halal: b.type === "restaurant", phone: user.phone,
        },
      });
      await tx.storeStaff.create({ data: { userId: user.id, storeId: s.id, role: "owner" } });
      await tx.user.update({ where: { id: user.id }, data: { role: "store_staff", name: user.name || b.ownerName || undefined } });
      await tx.storeLog.create({ data: { storeId: s.id, actor: "partner", action: "created" } });
      return s;
    });
    this.live.publish(["admin"], { type: "changed", scope: "store", id: store.id });
    return { id: store.id };
  }

  private async load(storeId: string) {
    const s = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: {
        partner: true,
        city: { select: { id: true, name: true, lat: true, lng: true, currency: true } },
        documents: { orderBy: { createdAt: "asc" } },
        staff: { where: { role: "owner" }, select: { user: { select: { id: true, name: true, phone: true } } } },
        _count: { select: { items: { where: { price: { gt: 0 } } } } },
      },
    });
    if (!s) throw notFound("store_not_found");
    return s;
  }

  private state(s: Awaited<ReturnType<ApplicationService["load"]>>) {
    const p = s.partner;
    return {
      name: s.name,
      cuisine: s.cuisine as Record<string, string>,
      address: s.address as Record<string, string>,
      lat: s.lat,
      lng: s.lng,
      phone: s.phone,
      imageUrl: s.imageUrl,
      halal: s.halal,
      legal: { legalForm: p.legalForm, legalName: p.legalName, taxId: p.taxId, bankName: p.bankName, bankCode: p.bankCode, bankAccount: p.bankAccount },
      documents: s.documents,
      menuItems: s._count.items,
    };
  }

  /** The whole application, as the partner and admins see it (document photos through 15-minute links). */
  async get(storeId: string, base: string) {
    const s = await this.load(storeId);
    const state = this.state(s);
    const review = (s.review as VenueReview | null) ?? {};
    const [log, menu] = await Promise.all([
      this.prisma.storeLog.findMany({ where: { storeId }, orderBy: { createdAt: "desc" }, take: 100 }),
      this.prisma.menuCategory.findMany({
        where: { storeId },
        orderBy: { sort: "asc" },
        select: { id: true, name: true, items: { orderBy: { sort: "asc" }, select: { id: true, name: true, description: true, price: true, unit: true, imageUrl: true } } },
      }),
    ]);
    return {
      id: s.id,
      type: s.partner.type,
      city: s.city,
      verification: s.verification,
      submittedAt: s.submittedAt,
      verifiedAt: s.verifiedAt,
      verificationNote: s.verificationNote,
      info: { name: s.name, cuisine: state.cuisine, address: state.address, lat: s.lat, lng: s.lng, phone: s.phone, imageUrl: s.imageUrl, halal: s.halal },
      legal: state.legal,
      review,
      owners: s.staff.map((x) => x.user),
      documents: s.documents.map((d) => ({
        kind: d.kind, status: d.status, rejectReason: d.rejectReason, expiresAt: d.expiresAt, reviewedAt: d.reviewedAt, updatedAt: d.updatedAt, url: this.files.signedUrl(base, d.file),
        renewal: d.renewalStatus && d.renewalFile
          ? { status: d.renewalStatus, expiresAt: d.renewalExpiresAt, rejectReason: d.renewalRejectReason, at: d.renewalAt, url: this.files.signedUrl(base, d.renewalFile) }
          : null,
      })),
      due: s.verification === "approved" ? venueDocsDue(s.documents) : [],
      required: requiredVenueDocs(s.halal),
      menuItems: state.menuItems,
      menu,
      sections: venueSections(state),
      complete: venueComplete(state),
      ...venueReviewState(state, review),
      log,
    };
  }

  private assertEditable(v: StoreVerification) {
    if (!EDITABLE.includes(v)) throw bad("application_locked", { verification: v });
  }

  /** Forget an admin's check of a section the partner has just changed. */
  private reset(review: VenueReview, section: VenueReviewSection): VenueReview {
    const { [section]: _, ...rest } = review;
    return rest;
  }

  async update(storeId: string, body: unknown) {
    const b = parse(applicationUpdate, body);
    const s = await this.load(storeId);
    this.assertEditable(s.verification);
    let review = (s.review as VenueReview | null) ?? {};
    const sent = SENT.includes(s.verification);
    const changed: string[] = [];
    if (b.info && Object.keys(b.info).length) {
      const { cuisine, address, ...rest } = b.info;
      await this.prisma.store.update({
        where: { id: storeId },
        data: { ...rest, cuisine: cuisine ? this.merge(s.cuisine, cuisine) : undefined, address: address ? this.merge(s.address, address) : undefined },
      });
      if (b.info.name) await this.prisma.partner.update({ where: { id: s.partnerId }, data: { name: b.info.name } });
      review = this.reset(review, "info");
      changed.push("info");
    }
    if (b.legal && Object.keys(b.legal).length) {
      await this.prisma.partner.update({ where: { id: s.partnerId }, data: b.legal });
      review = this.reset(review, "legal");
      changed.push("legal");
    }
    if (changed.length) {
      await this.prisma.store.update({ where: { id: storeId }, data: { review: review as Prisma.InputJsonObject } });
      if (sent) await this.prisma.storeLog.createMany({ data: changed.map((detail) => ({ storeId, actor: "partner", action: "updated", detail })) });
      this.changed(storeId, sent);
    }
    return { ok: true };
  }

  /** Keep the other languages' text when one is changed; empty text removes that language. */
  private merge(before: Prisma.JsonValue, patch: Record<string, string>): Prisma.InputJsonObject {
    const out: Record<string, string> = { ...((before as Record<string, string> | null) ?? {}), ...patch };
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
  }

  /** A document or photo (private): it replaces the last one and waits for a check again. */
  async upload(storeId: string, kind: StoreDocKind, data: Buffer, expires: unknown) {
    const s = await this.prisma.store.findUnique({ where: { id: storeId }, select: { verification: true } });
    if (!s) throw notFound("store_not_found");
    this.assertEditable(s.verification);
    const expiresAt = EXPIRING_VENUE_DOCS.includes(kind) ? parse(z.coerce.date().nullable().optional(), expires || null) ?? null : null;
    if (expiresAt && expiresAt.getTime() <= Date.now()) throw bad("document_expired");
    const file = await this.files.saveImage(data, { private: true });
    const before = await this.prisma.storeDocument.findUnique({ where: { storeId_kind: { storeId, kind } } });
    const fresh = { file, status: "pending" as const, rejectReason: null, expiresAt, reviewedById: null, reviewedAt: null };
    const doc = await this.prisma.storeDocument.upsert({ where: { storeId_kind: { storeId, kind } }, create: { storeId, kind, ...fresh }, update: fresh });
    if (before) await this.files.remove(before.file);
    const sent = SENT.includes(s.verification);
    if (sent) await this.prisma.storeLog.create({ data: { storeId, actor: "partner", action: "updated", detail: kind } });
    this.changed(storeId, sent);
    return { kind: doc.kind, status: doc.status, expiresAt: doc.expiresAt };
  }

  /** Send the application (again): everything filled in, and nothing left that an admin sent back. */
  async submit(storeId: string) {
    const s = await this.load(storeId);
    if (s.verification !== "draft" && s.verification !== "changes") throw bad("application_locked", { verification: s.verification });
    const state = this.state(s);
    if (!venueComplete(state)) throw bad("application_incomplete", { sections: venueSections(state) });
    const { rejected } = venueReviewState(state, s.review as VenueReview | null);
    if (rejected.length) throw bad("application_has_rejected", { items: rejected });
    await this.prisma.$transaction([
      this.prisma.store.update({ where: { id: storeId }, data: { verification: "pending", submittedAt: new Date(), verificationNote: "" } }),
      this.prisma.storeLog.create({ data: { storeId, actor: "partner", action: s.verification === "draft" ? "submitted" : "resubmitted" } }),
    ]);
    this.changed(storeId, true);
    return { verification: "pending" as const };
  }

  /** A menu change on a venue being checked: its menu needs checking again. */
  async menuChanged(storeId: string) {
    const s = await this.prisma.store.findUnique({ where: { id: storeId }, select: { verification: true, review: true } });
    if (!s || !SENT.includes(s.verification)) return;
    const review = (s.review as VenueReview | null) ?? {};
    if (!review.menu) return;
    await this.prisma.store.update({ where: { id: storeId }, data: { review: this.reset(review, "menu") as Prisma.InputJsonObject } });
    this.changed(storeId, true);
  }

  // ---------- admins ----------

  private async assertSent(storeId: string) {
    const s = await this.prisma.store.findUnique({ where: { id: storeId }, select: { verification: true, review: true, halal: true } });
    if (!s) throw notFound("store_not_found");
    if (!SENT.includes(s.verification)) throw bad("application_not_sent", { verification: s.verification });
    return s;
  }

  async reviewDocument(admin: User, storeId: string, kind: StoreDocKind, body: unknown) {
    const b = parse(docReview, body);
    const s = await this.prisma.store.findUnique({ where: { id: storeId }, select: { verification: true, halal: true } });
    if (!s) throw notFound("store_not_found");
    const doc = await this.prisma.storeDocument.findUnique({ where: { storeId_kind: { storeId, kind } } });
    // An approved venue's document it sent only after approval is checked like any other.
    const lateDoc = s.verification === "approved" && !!doc && doc.status !== "approved";
    if (!SENT.includes(s.verification) && !lateDoc) throw bad("application_not_sent", { verification: s.verification });
    if (!doc) throw notFound("document_not_found");
    const updated = await this.prisma.storeDocument.update({
      where: { id: doc.id },
      data:
        b.status === "approved"
          ? { status: "approved", rejectReason: null, expiresAt: b.expiresAt === undefined ? doc.expiresAt : b.expiresAt, reviewedById: admin.id, reviewedAt: new Date() }
          : { status: "rejected", rejectReason: b.reason, reviewedById: admin.id, reviewedAt: new Date() },
    });
    if (lateDoc) {
      await this.prisma.storeLog.create({ data: { storeId, actor: "admin", action: b.status === "approved" ? "renewal_approved" : "renewal_rejected", detail: b.status === "approved" ? kind : `${kind}: ${b.reason}` } });
      if (b.status === "approved" && kind === "halal" && s.halal) await this.prisma.store.update({ where: { id: storeId }, data: { halalCertUntil: updated.expiresAt } });
      if (b.status === "rejected") {
        const owners = (await this.prisma.storeStaff.findMany({ where: { storeId, role: "owner" }, select: { userId: true } })).map((o) => o.userId);
        const store = await this.prisma.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true } });
        this.push.notify(owners, "venue_document_rejected", { store: store.name }, "/partner");
      }
    }
    this.changed(storeId, true);
    return { kind: updated.kind, status: updated.status, rejectReason: updated.rejectReason, expiresAt: updated.expiresAt };
  }

  // ---------- documents of approved venues ----------

  /**
   * An approved venue sends a newer copy of a document (a renewed certificate, a new ID): it waits for a check while
   * the one approved before stays in effect, so the venue keeps taking orders. A document it never had is checked
   * like any new one.
   */
  async renew(storeId: string, kind: StoreDocKind, data: Buffer, expires: unknown) {
    const s = await this.prisma.store.findUnique({ where: { id: storeId }, select: { verification: true } });
    if (!s) throw notFound("store_not_found");
    if (s.verification !== "approved") throw bad("venue_not_approved");
    if (!(VENUE_DOC_KINDS as readonly string[]).includes(kind)) throw bad("document_kind_invalid");
    const expiring = EXPIRING_VENUE_DOCS.includes(kind);
    const expiresAt = expiring ? (parse(z.coerce.date().nullable().optional(), expires || null) ?? null) : null;
    if (expiring && !expiresAt) throw bad("document_expiry_required");
    if (expiresAt && expiresAt.getTime() <= Date.now()) throw bad("document_expired");
    const file = await this.files.saveImage(data, { private: true });
    const before = await this.prisma.storeDocument.findUnique({ where: { storeId_kind: { storeId, kind } } });
    if (before?.status === "approved") {
      await this.prisma.storeDocument.update({
        where: { id: before.id },
        data: { renewalFile: file, renewalExpiresAt: expiresAt, renewalStatus: "pending", renewalRejectReason: null, renewalAt: new Date() },
      });
      if (before.renewalFile) await this.files.remove(before.renewalFile);
    } else {
      const fresh = { file, status: "pending" as const, rejectReason: null, expiresAt, reviewedById: null, reviewedAt: null, renewalFile: null, renewalExpiresAt: null, renewalStatus: null, renewalRejectReason: null, renewalAt: null };
      await this.prisma.storeDocument.upsert({ where: { storeId_kind: { storeId, kind } }, create: { storeId, kind, ...fresh }, update: fresh });
      if (before) await this.files.remove(before.file);
      if (before?.renewalFile) await this.files.remove(before.renewalFile);
    }
    await this.prisma.storeLog.create({ data: { storeId, actor: "partner", action: "renewed", detail: kind } });
    this.changed(storeId, true);
    return { kind, status: "pending" as const, expiresAt };
  }

  /**
   * An admin checks a newer copy an approved venue sent. Accepted, it replaces the old one (and a halal
   * certificate's date shows on the venue); sent back, the old one stays and the owners get a push.
   */
  async reviewRenewal(admin: User, storeId: string, kind: StoreDocKind, body: unknown) {
    const b = parse(docReview, body);
    const doc = await this.prisma.storeDocument.findUnique({ where: { storeId_kind: { storeId, kind } }, include: { store: { select: { name: true, halal: true } } } });
    if (!doc) throw notFound("document_not_found");
    if (doc.renewalStatus !== "pending" || !doc.renewalFile) throw bad("renewal_not_pending");
    if (b.status === "approved") {
      const expiresAt = b.expiresAt === undefined ? doc.renewalExpiresAt : b.expiresAt;
      await this.prisma.$transaction([
        this.prisma.storeDocument.update({
          where: { id: doc.id },
          data: {
            file: doc.renewalFile, status: "approved", rejectReason: null, expiresAt, reviewedById: admin.id, reviewedAt: new Date(),
            renewalFile: null, renewalExpiresAt: null, renewalStatus: null, renewalRejectReason: null, renewalAt: null,
          },
        }),
        ...(kind === "halal" && doc.store.halal ? [this.prisma.store.update({ where: { id: storeId }, data: { halalCertUntil: expiresAt } })] : []),
        this.prisma.storeLog.create({ data: { storeId, actor: "admin", action: "renewal_approved", detail: kind } }),
      ]);
      await this.files.remove(doc.file);
    } else {
      await this.prisma.$transaction([
        this.prisma.storeDocument.update({ where: { id: doc.id }, data: { renewalStatus: "rejected", renewalRejectReason: b.reason } }),
        this.prisma.storeLog.create({ data: { storeId, actor: "admin", action: "renewal_rejected", detail: `${kind}: ${b.reason}` } }),
      ]);
      const owners = (await this.prisma.storeStaff.findMany({ where: { storeId, role: "owner" }, select: { userId: true } })).map((o) => o.userId);
      this.push.notify(owners, "venue_document_rejected", { store: doc.store.name }, "/partner");
    }
    this.changed(storeId, true);
    const d = await this.prisma.storeDocument.findUniqueOrThrow({ where: { id: doc.id } });
    return { kind: d.kind, status: d.status, expiresAt: d.expiresAt, renewal: d.renewalStatus ? { status: d.renewalStatus, rejectReason: d.renewalRejectReason } : null };
  }

  /**
   * Approved venues' documents expiring within the renewal window (or expired) whose owners were not told of that
   * date yet: one push per venue. Runs hourly; answers how many venues were told.
   */
  async remindDue(now = new Date()) {
    const docs = await this.prisma.storeDocument.findMany({
      where: { status: "approved", expiresAt: { not: null, lte: new Date(now.getTime() + VENUE_DOC_RENEW_DAYS * 86_400_000) }, OR: [{ renewalStatus: null }, { renewalStatus: { not: "pending" } }], store: { verification: "approved" } },
      select: { id: true, storeId: true, expiresAt: true, remindedFor: true, store: { select: { name: true } } },
    });
    const todo = docs.filter((d) => d.remindedFor?.getTime() !== d.expiresAt!.getTime());
    const stores = new Map(todo.map((d) => [d.storeId, d.store.name]));
    for (const [storeId, name] of stores) {
      const owners = (await this.prisma.storeStaff.findMany({ where: { storeId, role: "owner" }, select: { userId: true } })).map((o) => o.userId);
      this.push.notify(owners, "venue_documents_due", { store: name }, "/partner");
    }
    for (const d of todo) await this.prisma.storeDocument.update({ where: { id: d.id }, data: { remindedFor: d.expiresAt } });
    return stores.size;
  }

  async reviewSection(storeId: string, section: VenueReviewSection, body: unknown) {
    const b = parse(sectionReview, body);
    const s = await this.assertSent(storeId);
    const review: VenueReview = { ...((s.review as VenueReview | null) ?? {}), [section]: b };
    await this.prisma.store.update({ where: { id: storeId }, data: { review: review as Prisma.InputJsonObject } });
    this.changed(storeId, true);
    return review;
  }

  /** Approve (every item checked and fine), send back for changes (something marked wrong), or reject for good. */
  async decide(storeId: string, body: unknown) {
    const b = parse(decisionBody, body);
    const s = await this.load(storeId);
    if (!SENT.includes(s.verification)) throw bad("application_not_sent", { verification: s.verification });
    const state = this.state(s);
    const check = venueReviewState(state, s.review as VenueReview | null);
    const owners = s.staff.map((x) => x.user.id);
    if (b.decision === "approve") {
      if (!check.approvable) throw bad("application_not_ready", { unchecked: check.unchecked, rejected: check.rejected });
      const halal = s.documents.find((d) => d.kind === "halal" && d.status === "approved");
      await this.prisma.$transaction([
        this.prisma.store.update({ where: { id: storeId }, data: { verification: "approved", verifiedAt: new Date(), verificationNote: "", halalCertUntil: s.halal ? (halal?.expiresAt ?? null) : null } }),
        this.prisma.storeLog.create({ data: { storeId, actor: "admin", action: "approved" } }),
      ]);
      this.push.notify(owners, "venue_approved", { store: s.name }, "/partner");
    } else if (b.decision === "changes") {
      if (!check.rejected.length) throw bad("application_nothing_rejected");
      await this.prisma.$transaction([
        this.prisma.store.update({ where: { id: storeId }, data: { verification: "changes", verificationNote: b.note ?? "" } }),
        this.prisma.storeLog.create({ data: { storeId, actor: "admin", action: "changes", detail: b.note ?? "" } }),
      ]);
      this.push.notify(owners, "venue_changes", { store: s.name }, "/partner");
    } else {
      await this.prisma.$transaction([
        this.prisma.store.update({ where: { id: storeId }, data: { verification: "rejected", verificationNote: b.reason, isOpen: false } }),
        this.prisma.storeLog.create({ data: { storeId, actor: "admin", action: "rejected", detail: b.reason } }),
      ]);
      this.push.notify(owners, "venue_rejected", { store: s.name }, "/partner");
    }
    this.changed(storeId, true);
    return { verification: b.decision === "approve" ? "approved" : b.decision === "changes" ? "changes" : "rejected" };
  }

  /** Applications for the admin list: the ones sent first, then drafts; approved venues only if asked for. */
  async list(status?: StoreVerification) {
    const stores = await this.prisma.store.findMany({
      where: status
        ? { verification: status, OR: status === "approved" ? [{ submittedAt: { not: null } }] : undefined }
        : // Not yet approved, or approved with a newer document waiting for a check.
          { OR: [{ verification: { in: ["pending", "changes", "draft", "rejected"] } }, { verification: "approved", documents: { some: DOC_TO_CHECK } }] },
      include: {
        partner: { select: { type: true } },
        city: { select: { name: true } },
        documents: { select: { kind: true, status: true, expiresAt: true, renewalStatus: true } },
        staff: { where: { role: "owner" }, select: { user: { select: { name: true, phone: true } } }, take: 1 },
      },
      orderBy: [{ submittedAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 200,
    });
    const order: StoreVerification[] = ["pending", "changes", "draft", "rejected", "approved"];
    const rank = (r: { verification: StoreVerification; renewals: number }) => (r.verification === "approved" && r.renewals ? 0.5 : order.indexOf(r.verification));
    return stores
      .map((s) => {
        const check = venueReviewState({ halal: s.halal, documents: s.documents }, s.review as VenueReview | null);
        return {
          id: s.id, name: s.name, type: s.partner.type, city: s.city.name, verification: s.verification, submittedAt: s.submittedAt, verifiedAt: s.verifiedAt, createdAt: s.createdAt,
          owner: s.staff[0]?.user ?? null, unchecked: check.unchecked.length, rejected: check.rejected.length,
          renewals: s.verification === "approved" ? s.documents.filter((d) => d.renewalStatus === "pending" || d.status === "pending").length : 0,
          due: s.verification === "approved" ? venueDocsDue(s.documents).length : 0,
        };
      })
      // Approved venues with a document to check come right after the applications waiting.
      .sort((a, b) => rank(a) - rank(b));
  }

  private changed(storeId: string, admins: boolean) {
    this.live.publish([...(admins ? ["admin"] : []), `store:${storeId}`], { type: "changed", scope: "store", id: storeId });
  }
}
