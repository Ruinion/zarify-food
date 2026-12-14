"use client";

import { Icon, type IconName } from "@zarify/icons/web";
import { useState, type FormEvent, type ReactNode } from "react";
import { Badge, Button, Dialog, Field } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import Link from "next/link";
import type { VenueApplication, VenueDocDue, VenueDocument, VenueFileKind, VenueSectionReview, VenueVerification } from "@/lib/types";

export const VERIFICATION_TONE = { draft: "neutral", pending: "warn", changes: "bad", approved: "good", rejected: "bad" } as const;
export const DOC_TONE = { pending: "warn", approved: "good", rejected: "bad" } as const;
/** Documents with an expiry date (the partner gives it, the admin checks it). */
export const EXPIRING: VenueFileKind[] = ["sanitary", "halal"];
export const PHOTO_KINDS: VenueFileKind[] = ["photo_facade", "photo_hall", "photo_kitchen"];
export const DOC_KINDS: VenueFileKind[] = ["registration", "tax_certificate", "owner_id", "sanitary", "halal", "lease"];

export function VerificationBadge({ status }: { status: VenueVerification }) {
  const { t } = useI18n();
  return <Badge tone={VERIFICATION_TONE[status]}>{t(`venue.status.${status}`)}</Badge>;
}

/** The documents and photos of the application to show: the required ones, the optional lease, and any other sent. */
export function docKinds(a: VenueApplication, photos: boolean): VenueFileKind[] {
  const all = photos ? PHOTO_KINDS : DOC_KINDS.filter((k) => a.required.includes(k) || k === "lease" || a.documents.some((d) => d.kind === k));
  return all;
}

/** An admin's check of a section: fine, or what is wrong with it. */
export function SectionReviewNote({ review }: { review: VenueSectionReview | undefined }) {
  const { t } = useI18n();
  if (!review) return <Badge tone="neutral">{t("venue.unchecked")}</Badge>;
  if (review.status === "ok") return <Badge tone="good">{t("venue.ok")}</Badge>;
  return (
    <span className="stack" style={{ gap: 2 }}>
      <Badge tone="bad">{t("venue.bad")}</Badge>
      {review.reason && <span className="small">{t("venue.reason", { reason: review.reason })}</span>}
    </span>
  );
}

/** One document or photo: a thumbnail, its state, and whatever the caller adds (upload, approve…). */
export function VenueDocRow({ kind, doc, optional, children }: { kind: VenueFileKind; doc: VenueDocument | null; optional?: boolean; children?: ReactNode }) {
  const { t, date } = useI18n();
  const expired = !!doc?.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now();
  const icon: IconName = PHOTO_KINDS.includes(kind) ? "image" : kind === "owner_id" ? "identification-card" : "clipboard-text";
  return (
    <li>
      {doc ? (
        <a href={doc.url} target="_blank" rel="noreferrer noopener" className="doc-thumb" style={{ backgroundImage: `url("${doc.url}")` }} aria-label={t("venue.open")} />
      ) : (
        <span className="doc-thumb empty" aria-hidden>
          <Icon name={icon} />
        </span>
      )}
      <div className="stack grow" style={{ gap: 4 }}>
        <span className="row wrap gap-8">
          <strong>{t(`venue.docs.${kind}`)}</strong>
          {!doc ? (
            <Badge tone="neutral">{t("venue.missing")}</Badge>
          ) : expired ? (
            <Badge tone="bad">{t("venue.expired")}</Badge>
          ) : (
            <Badge tone={DOC_TONE[doc.status]}>{t(`venue.docStatus.${doc.status}`)}</Badge>
          )}
          {optional && <span className="small muted">{t("venue.optional")}</span>}
        </span>
        {doc && (
          <span className="small muted">
            {t("venue.sent", { date: date(doc.updatedAt, true) })}
            {doc.expiresAt ? ` · ${t("venue.until", { date: doc.expiresAt.slice(0, 10) })}` : ""}
          </span>
        )}
        {doc?.status === "rejected" && doc.rejectReason && <span className="small">{t("venue.reason", { reason: doc.rejectReason })}</span>}
        {doc?.renewal && (
          <span className="small row wrap gap-8">
            <a href={doc.renewal.url} target="_blank" rel="noreferrer noopener">
              {t("venue.renewal.file")}
            </a>
            <Badge tone={doc.renewal.status === "pending" ? "warn" : "bad"}>{t(`venue.renewal.${doc.renewal.status}`)}</Badge>
            {doc.renewal.expiresAt && <span className="muted">{t("venue.until", { date: doc.renewal.expiresAt.slice(0, 10) })}</span>}
            {doc.renewal.status === "rejected" && doc.renewal.rejectReason && <span>{t("venue.reason", { reason: doc.renewal.rejectReason })}</span>}
          </span>
        )}
        {children}
      </div>
    </li>
  );
}

/** Asks for a reason, then calls `onSubmit` with it. */
export function ReasonDialog({ title, label, hint, action, busy, error, required = true, onSubmit, onClose }: { title: string; label: string; hint?: string; action: string; busy: boolean; error?: string | null; required?: boolean; onSubmit: (reason: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(reason.trim());
  }
  return (
    <Dialog open onClose={onClose} title={title}>
      <form className="form" onSubmit={submit}>
        <Field label={label} hint={hint}>
          <textarea required={required} maxLength={300} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <p className="form-error">{error}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={busy} disabled={required && !reason.trim()}>
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** What happened to the application, newest first. */
/** Documents of an approved venue that expired or run out soon: the venue stays live while new ones are checked. */
export function DocsDue({ due, link }: { due: VenueDocDue[]; link?: boolean }) {
  const { t } = useI18n();
  if (!due.length) return null;
  return (
    <div className="docs-due" role="status">
      <Icon name="warning" size="1.25em" />
      <div className="stack" style={{ gap: 2 }}>
        <strong>{t("venue.due.title")}</strong>
        {due.map((d) => (
          <span key={d.kind}>{t(d.expired ? "venue.due.expired" : "venue.due.soon", { doc: t(`venue.docs.${d.kind}`), date: d.expiresAt.slice(0, 10) })}</span>
        ))}
        <span className="small">
          {t("venue.due.hint")}
          {link && (
            <>
              {" "}
              <Link href="/partner/application#docs">{t("venue.due.open")}</Link>
            </>
          )}
        </span>
      </div>
    </div>
  );
}

type RenewalAction = "renewed" | "renewal_approved" | "renewal_rejected";
const RENEWAL_LOG: readonly string[] = ["renewed", "renewal_approved", "renewal_rejected"] satisfies RenewalAction[];

export function VenueLog({ log }: { log: VenueApplication["log"] }) {
  const { t, date } = useI18n();
  const what = (l: VenueApplication["log"][number]) => {
    if (l.action === "updated") {
      const d = l.detail;
      const name = ["info", "legal", "menu"].includes(d) ? t(`venue.sections.${d}`) : t(`venue.docs.${d}`);
      return t("venue.log.updated", { what: name });
    }
    // A newer copy of an approved venue's document: "kind", or "kind: reason" when sent back.
    if (RENEWAL_LOG.includes(l.action)) return t(`venue.log.${l.action as RenewalAction}`, { what: t(`venue.docs.${l.detail.split(": ")[0] as VenueFileKind}`) });
    return t(`venue.log.${l.action}`);
  };
  const note = (l: VenueApplication["log"][number]) => (l.action === "updated" ? "" : RENEWAL_LOG.includes(l.action) ? l.detail.split(": ").slice(1).join(": ") : l.detail);
  if (!log.length) return <p className="muted">{t("venue.log.empty")}</p>;
  return (
    <ul className="venue-log">
      {log.map((l) => (
        <li key={l.id}>
          <span className="small muted">{date(l.createdAt, true)}</span>
          <span>
            <strong>{l.actor === "admin" ? t("venue.log.admin") : t("venue.log.partner")}</strong> · {what(l)}
          </span>
          {note(l) && <span className="small">{note(l)}</span>}
        </li>
      ))}
    </ul>
  );
}

/** How far each part of the application is filled in. */
export function VenueProgress({ a }: { a: VenueApplication }) {
  const { t, num } = useI18n();
  return (
    <ul className="venue-progress">
      {(Object.keys(a.sections) as (keyof VenueApplication["sections"])[]).map((s) => {
        const { done, of } = a.sections[s];
        const ok = done >= of;
        return (
          <li key={s} className={ok ? "done" : ""}>
            <Icon name={ok ? "check-circle" : "clock"} weight={ok ? "fill" : "regular"} />
            <a href={`#${s}`}>{t(`venue.sections.${s}`)}</a>
            <span className="small muted num">
              {num(done)}/{num(of)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
