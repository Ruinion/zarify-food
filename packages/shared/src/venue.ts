import type { DocStatus } from "./courier.js";

/**
 * A venue that signs up by itself sends an application: its details, photos, documents, legal details and a
 * menu. An admin checks every item; customers see the venue only once the application is approved.
 */
export const VENUE_DOC_KINDS = ["registration", "tax_certificate", "owner_id", "sanitary", "halal", "lease"] as const;
export const VENUE_PHOTO_KINDS = ["photo_facade", "photo_hall", "photo_kitchen"] as const;
export type VenueDocKind = (typeof VENUE_DOC_KINDS)[number] | (typeof VENUE_PHOTO_KINDS)[number];
export const VENUE_FILE_KINDS: readonly VenueDocKind[] = [...VENUE_DOC_KINDS, ...VENUE_PHOTO_KINDS];
/** Documents with an expiry date the partner gives when uploading them. */
export const EXPIRING_VENUE_DOCS: readonly VenueDocKind[] = ["sanitary", "halal"];
/** Sections an admin checks as a whole (documents and photos are checked one by one). */
export const VENUE_REVIEW_SECTIONS = ["info", "legal", "menu"] as const;
export type VenueReviewSection = (typeof VENUE_REVIEW_SECTIONS)[number];
export type VenueSection = "info" | "photos" | "docs" | "legal" | "menu";
export const MIN_MENU_ITEMS = 3;

export type VenueVerification = "draft" | "pending" | "changes" | "approved" | "rejected";
export type VenueSectionReview = { status: "ok" | "bad"; reason?: string };
export type VenueReview = Partial<Record<VenueReviewSection, VenueSectionReview>>;

/** Documents the venue must send: the halal certificate only if it says it is halal. The lease is optional. */
export function requiredVenueDocs(halal: boolean): VenueDocKind[] {
  return ["registration", "tax_certificate", "owner_id", "sanitary", ...(halal ? (["halal"] as const) : []), ...VENUE_PHOTO_KINDS];
}

/** Tax numbers: 9 digits in Uzbekistan and Tajikistan, 10 in Turkey and Afghanistan, 10 or 12 in Russia. */
export const TAX_ID = /^\d{9,12}$/;
/** A bank's code (MFO, BIK): optional where the account is an IBAN. */
export const BANK_CODE = /^\d{5,11}$/;
/** An account number (20 digits in Uzbekistan and Russia) or an IBAN. */
export const BANK_ACCOUNT = /^[A-Z0-9]{16,34}$/;
export const normalizeAccount = (v: string) => v.replace(/[\s-]/g, "").toUpperCase();

export interface VenueApplicationState {
  name: string;
  cuisine: Record<string, string | undefined> | null;
  address: Record<string, string | undefined> | null;
  lat: number;
  lng: number;
  phone: string;
  imageUrl: string;
  halal: boolean;
  legal: { legalForm: string; legalName: string; taxId: string; bankName: string; bankCode: string; bankAccount: string };
  documents: { kind: string; status: DocStatus; expiresAt?: Date | string | null }[];
  /** Menu items with a price. */
  menuItems: number;
}

const hasText = (t: Record<string, string | undefined> | null) => !!t && Object.values(t).some((v) => !!v?.trim());

/** How much of each section is filled in: `done` of `of`. A section is complete when they are equal. */
export function venueSections(a: VenueApplicationState): Record<VenueSection, { done: number; of: number }> {
  const has = (k: string) => a.documents.some((d) => d.kind === k && (!EXPIRING_VENUE_DOCS.includes(k as VenueDocKind) || d.expiresAt));
  const required = requiredVenueDocs(a.halal);
  const docs = required.filter((k) => !(VENUE_PHOTO_KINDS as readonly string[]).includes(k));
  const L = a.legal;
  return {
    info: { done: [!!a.name.trim(), hasText(a.cuisine), hasText(a.address), a.lat !== 0 || a.lng !== 0, a.phone.length >= 8].filter(Boolean).length, of: 5 },
    photos: { done: [!!a.imageUrl, ...VENUE_PHOTO_KINDS.map(has)].filter(Boolean).length, of: 1 + VENUE_PHOTO_KINDS.length },
    docs: { done: docs.filter(has).length, of: docs.length },
    legal: {
      done: [!!L.legalForm, !!L.legalName.trim(), TAX_ID.test(L.taxId), !!L.bankName.trim() && (!L.bankCode || BANK_CODE.test(L.bankCode)), BANK_ACCOUNT.test(normalizeAccount(L.bankAccount))].filter(Boolean).length,
      of: 5,
    },
    menu: { done: Math.min(MIN_MENU_ITEMS, a.menuItems), of: MIN_MENU_ITEMS },
  };
}

export const venueComplete = (a: VenueApplicationState) => Object.values(venueSections(a)).every((s) => s.done >= s.of);

/** What an admin still has to check, and what they sent back: documents by kind, sections by name. */
export function venueReviewState(a: Pick<VenueApplicationState, "halal" | "documents">, review: VenueReview | null, now = new Date()) {
  const required = requiredVenueDocs(a.halal);
  const docs = a.documents.filter((d) => required.includes(d.kind as VenueDocKind) || d.kind === "lease");
  const expired = (d: { expiresAt?: Date | string | null }) => d.expiresAt != null && new Date(d.expiresAt).getTime() <= now.getTime();
  const rejected = [...docs.filter((d) => d.status === "rejected").map((d) => d.kind), ...VENUE_REVIEW_SECTIONS.filter((s) => review?.[s]?.status === "bad")];
  const unchecked = [...docs.filter((d) => d.status === "pending").map((d) => d.kind), ...VENUE_REVIEW_SECTIONS.filter((s) => !review?.[s])];
  const approvable =
    required.every((k) => docs.some((d) => d.kind === k && d.status === "approved" && !expired(d))) &&
    !docs.some((d) => d.status !== "approved") &&
    VENUE_REVIEW_SECTIONS.every((s) => review?.[s]?.status === "ok");
  return { rejected, unchecked, approvable };
}

/** Days before a document expires when the venue is asked to send a new one. */
export const VENUE_DOC_RENEW_DAYS = 30;

/**
 * An approved venue's documents that have expired or expire within `days`, unless a newer copy already waits for a
 * check. The venue stays live meanwhile; the owners are reminded and see these on the partner web and app.
 */
export function venueDocsDue(
  docs: { kind: string; status: DocStatus; expiresAt?: Date | string | null; renewalStatus?: DocStatus | null }[],
  now = new Date(),
  days = VENUE_DOC_RENEW_DAYS,
): { kind: VenueDocKind; expiresAt: string; expired: boolean }[] {
  const soon = now.getTime() + days * 86_400_000;
  return docs
    .filter((d) => d.status === "approved" && d.expiresAt && new Date(d.expiresAt).getTime() <= soon && d.renewalStatus !== "pending")
    .map((d) => ({ kind: d.kind as VenueDocKind, expiresAt: new Date(d.expiresAt!).toISOString(), expired: new Date(d.expiresAt!).getTime() <= now.getTime() }))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}
