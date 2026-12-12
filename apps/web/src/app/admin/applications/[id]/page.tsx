"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@zarify/icons/web";
import { MIN_MENU_ITEMS } from "@zarify/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, ErrorBox, Loading } from "@/components/ui";
import { docKinds, EXPIRING, ReasonDialog, SectionReviewNote, VenueDocRow, VenueLog, VerificationBadge } from "@/components/venue";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/lib/toast";
import type { VenueApplication, VenueDocument, VenueFileKind, VenueReviewSectionName } from "@/lib/types";

/** One venue's application: check each document and section, then approve, send back or reject it. */
export default function ApplicationReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { t, loc, date } = useI18n();
  // Photo links work for 15 minutes: fetch fresh ones well before that.
  const q = useQuery({ queryKey: ["admin", "application", id], queryFn: () => api<VenueApplication>(`/admin/applications/${id}`), refetchInterval: 10 * 60_000 });
  const a = q.data;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!a) return <Loading />;
  const sent = a.verification === "pending" || a.verification === "changes";
  const owner = a.owners[0];
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="small">
            <Link href="/admin/applications" className="with-icon">
              <Icon name="arrow-left" />
              {t("applications.title")}
            </Link>
          </p>
          <h1>{a.info.name}</h1>
        </div>
        {sent && <Decision a={a} />}
      </div>
      <p className="muted row wrap gap-8" style={{ margin: "-10px 0 0" }}>
        <VerificationBadge status={a.verification} />
        <span>{t(`join.types.${a.type}`)}</span>
        <span>· {loc(a.city.name)}</span>
        {owner && (
          <span>
            · {owner.name} <span className="ltr">{owner.phone}</span>
          </span>
        )}
        {a.submittedAt && <span>· {t("applications.sentAt", { date: date(a.submittedAt, true) })}</span>}
      </p>
      {a.verificationNote && <p>{t("venue.reason", { reason: a.verificationNote })}</p>}
      {!sent && a.verification === "draft" && <p className="muted">{t("applications.draftHint")}</p>}
      <div className="grid grid-2">
        <div className="stack">
          <InfoCard a={a} sent={sent} />
          <FilesCard a={a} sent={sent} photos={false} />
          <FilesCard a={a} sent={sent} photos />
        </div>
        <div className="stack">
          <LegalCard a={a} sent={sent} />
          <MenuCard a={a} sent={sent} />
          <Card title={t("venue.log.title")}>
            <VenueLog log={a.log} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["admin"] });
}

function Decision({ a }: { a: VenueApplication }) {
  const { t, error, num } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [asking, setAsking] = useState<null | "changes" | "reject">(null);
  const m = useMutation({
    mutationFn: (body: object) => api<{ verification: string }>(`/admin/applications/${a.id}/decision`, { body }),
    onSuccess: (r) => {
      invalidate();
      setAsking(null);
      toast(t(`applications.decided.${r.verification}`));
    },
  });
  return (
    <div className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
      <div className="row wrap gap-8">
        <Button variant="secondary" onClick={() => setAsking("reject")}>
          {t("applications.reject")}
        </Button>
        <Button variant="secondary" disabled={!a.rejected.length} onClick={() => setAsking("changes")}>
          {t("applications.changes")}
        </Button>
        <Button busy={m.isPending && !asking} disabled={!a.approvable} onClick={() => m.mutate({ decision: "approve" })}>
          <Icon name="seal-check" />
          {t("applications.approve")}
        </Button>
      </div>
      <span className="small muted">
        {a.unchecked.length ? t("applications.uncheckedN", { n: num(a.unchecked.length) }) : a.rejected.length ? t("applications.rejectedN", { n: num(a.rejected.length) }) : t("applications.allOk")}
      </span>
      {m.error && !asking && <span className="form-error">{error(m.error)}</span>}
      {asking === "changes" && (
        <ReasonDialog
          title={t("applications.changes")}
          label={t("applications.note")}
          hint={t("applications.noteHint")}
          action={t("applications.changes")}
          required={false}
          busy={m.isPending}
          error={m.error ? error(m.error) : null}
          onSubmit={(note) => m.mutate({ decision: "changes", note: note || undefined })}
          onClose={() => setAsking(null)}
        />
      )}
      {asking === "reject" && (
        <ReasonDialog
          title={t("applications.reject")}
          label={t("applications.rejectReason")}
          hint={t("applications.rejectHint")}
          action={t("applications.reject")}
          busy={m.isPending}
          error={m.error ? error(m.error) : null}
          onSubmit={(reason) => m.mutate({ decision: "reject", reason })}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}

/** Fine / something is wrong, for a section checked as a whole. */
function SectionCheck({ a, section, sent }: { a: VenueApplication; section: VenueReviewSectionName; sent: boolean }) {
  const { t, error } = useI18n();
  const invalidate = useInvalidate();
  const [asking, setAsking] = useState(false);
  const m = useMutation({
    mutationFn: (body: object) => api(`/admin/applications/${a.id}/sections/${section}/review`, { body }),
    onSuccess: () => {
      invalidate();
      setAsking(false);
    },
  });
  return (
    <div className="stack" style={{ gap: 6 }}>
      <SectionReviewNote review={a.review[section]} />
      {sent && (
        <div className="row wrap gap-8">
          <Button busy={m.isPending && !asking} disabled={a.review[section]?.status === "ok"} onClick={() => m.mutate({ status: "ok" })}>
            <Icon name="check" />
            {t("venue.ok")}
          </Button>
          <Button variant="secondary" onClick={() => setAsking(true)}>
            {t("applications.problem")}
          </Button>
        </div>
      )}
      {m.error && !asking && <p className="form-error">{error(m.error)}</p>}
      {asking && (
        <ReasonDialog
          title={`${t("applications.problem")}: ${t(`venue.sections.${section}`)}`}
          label={t("applications.whatWrong")}
          hint={t("applications.whatWrongHint")}
          action={t("applications.problem")}
          busy={m.isPending}
          error={m.error ? error(m.error) : null}
          onSubmit={(reason) => m.mutate({ status: "bad", reason })}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}

function InfoCard({ a, sent }: { a: VenueApplication; sent: boolean }) {
  const { t, loc } = useI18n();
  const i = a.info;
  const map = `https://www.openstreetmap.org/?mlat=${i.lat}&mlon=${i.lng}#map=17/${i.lat}/${i.lng}`;
  return (
    <Card title={t("venue.sections.info")}>
      <dl className="kv">
        <dt>{t("partner.application.name")}</dt>
        <dd>{i.name}</dd>
        <dt>{a.type === "shop" ? t("partner.application.goods") : t("partner.application.cuisine")}</dt>
        <dd>{loc(i.cuisine as { ru: string }) || "—"}</dd>
        <dt>{t("partner.application.address")}</dt>
        <dd>
          {loc(i.address as { ru: string }) || "—"}
          {(i.lat !== 0 || i.lng !== 0) && (
            <div className="small">
              <a href={map} target="_blank" rel="noreferrer noopener" className="with-icon">
                <Icon name="map-pin" />
                <span className="ltr">
                  {i.lat.toFixed(5)}, {i.lng.toFixed(5)}
                </span>
              </a>
            </div>
          )}
        </dd>
        <dt>{t("partner.application.phone")}</dt>
        <dd className="ltr">{i.phone || "—"}</dd>
        {a.type === "restaurant" && (
          <>
            <dt>{t("partner.application.halal")}</dt>
            <dd>{i.halal ? t("app.yes") : t("app.no")}</dd>
          </>
        )}
        <dt>{t("partner.application.cover")}</dt>
        <dd>{i.imageUrl ? <a href={i.imageUrl} target="_blank" rel="noreferrer noopener" className="doc-thumb wide" style={{ backgroundImage: `url("${i.imageUrl}")` }} aria-label={t("venue.open")} /> : "—"}</dd>
      </dl>
      <SectionCheck a={a} section="info" sent={sent} />
    </Card>
  );
}

function LegalCard({ a, sent }: { a: VenueApplication; sent: boolean }) {
  const { t } = useI18n();
  const L = a.legal;
  return (
    <Card title={t("venue.sections.legal")}>
      <dl className="kv">
        <dt>{t("venue.legal.form")}</dt>
        <dd>{L.legalForm ? t(`venue.legal.forms.${L.legalForm}`) : "—"}</dd>
        <dt>{t("venue.legal.name")}</dt>
        <dd>{L.legalName || "—"}</dd>
        <dt>{t("venue.legal.taxId")}</dt>
        <dd className="ltr num">{L.taxId || "—"}</dd>
        <dt>{t("venue.legal.bank")}</dt>
        <dd>
          {L.bankName || "—"}
          {L.bankCode && <span className="ltr num muted"> · {L.bankCode}</span>}
        </dd>
        <dt>{t("venue.legal.account")}</dt>
        <dd className="ltr num">{L.bankAccount || "—"}</dd>
      </dl>
      <SectionCheck a={a} section="legal" sent={sent} />
    </Card>
  );
}

function MenuCard({ a, sent }: { a: VenueApplication; sent: boolean }) {
  const { t, loc, money, num } = useI18n();
  return (
    <Card title={t("venue.sections.menu")}>
      <p className="muted small" style={{ marginTop: 0 }}>
        {t("partner.application.menuCount", { n: num(a.menuItems), min: num(MIN_MENU_ITEMS) })}
      </p>
      <ul className="venue-menu">
        {a.menu.map((c) => (
          <li key={c.id}>
            <strong>{loc(c.name)}</strong>
            <ul>
              {c.items.map((i) => (
                <li key={i.id}>
                  {i.imageUrl ? <span className="thumb" style={{ backgroundImage: `url("${i.imageUrl}")` }} aria-hidden /> : <span className="thumb" aria-hidden />}
                  <span className="grow">
                    {loc(i.name)}
                    {i.description && <span className="small muted"> · {loc(i.description)}</span>}
                  </span>
                  <span className="num">{money(i.price, a.city.currency)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <SectionCheck a={a} section="menu" sent={sent} />
    </Card>
  );
}

function FilesCard({ a, sent, photos }: { a: VenueApplication; sent: boolean; photos: boolean }) {
  const { t } = useI18n();
  const have = new Map(a.documents.map((d) => [d.kind, d]));
  return (
    <Card title={t(`venue.sections.${photos ? "photos" : "docs"}`)}>
      <ul className="doc-list">
        {docKinds(a, photos).map((k) => {
          const doc = have.get(k) ?? null;
          return (
            <VenueDocRow key={k} kind={k} doc={doc} optional={!a.required.includes(k)}>
              {doc && (sent || (a.verification === "approved" && doc.status !== "approved")) && <DocCheck storeId={a.id} kind={k} doc={doc} />}
              {a.verification === "approved" && doc?.renewal?.status === "pending" && <RenewalCheck storeId={a.id} kind={k} doc={doc} />}
            </VenueDocRow>
          );
        })}
      </ul>
    </Card>
  );
}

function DocCheck({ storeId, kind, doc }: { storeId: string; kind: VenueFileKind; doc: VenueDocument }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [rejecting, setRejecting] = useState(false);
  const [expires, setExpires] = useState(doc.expiresAt?.slice(0, 10) ?? "");
  const m = useMutation({
    mutationFn: (body: object) => api(`/admin/applications/${storeId}/documents/${kind}/review`, { body }),
    onSuccess: (_, body) => {
      invalidate();
      setRejecting(false);
      toast((body as { status: string }).status === "approved" ? t("venue.approvedToast") : t("venue.rejectedToast"));
    },
  });
  return (
    <>
      {doc.status !== "approved" ? (
        <div className="row wrap gap-8" style={{ marginTop: 4 }}>
          {EXPIRING.includes(kind) && (
            <label className="row gap-8 small">
              {t("venue.validUntil")}
              <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </label>
          )}
          <Button busy={m.isPending && !rejecting} disabled={EXPIRING.includes(kind) && !expires} onClick={() => m.mutate({ status: "approved", ...(EXPIRING.includes(kind) ? { expiresAt: expires } : {}) })}>
            {t("venue.approve")}
          </Button>
          {doc.status === "pending" && (
            <Button variant="secondary" onClick={() => setRejecting(true)}>
              {t("venue.reject")}
            </Button>
          )}
        </div>
      ) : (
        <span>
          <Button variant="ghost" onClick={() => setRejecting(true)}>
            {t("venue.reject")}
          </Button>
        </span>
      )}
      {m.error && !rejecting && <p className="form-error">{error(m.error)}</p>}
      {doc.status === "rejected" && <Badge tone="neutral">{t("venue.waitingNew")}</Badge>}
      {rejecting && (
        <ReasonDialog
          title={`${t("venue.reject")}: ${t(`venue.docs.${kind}`)}`}
          label={t("applications.whatWrong")}
          hint={t("applications.whatWrongHint")}
          action={t("venue.reject")}
          busy={m.isPending}
          error={m.error ? error(m.error) : null}
          onSubmit={(reason) => m.mutate({ status: "rejected", reason })}
          onClose={() => setRejecting(false)}
        />
      )}
    </>
  );
}

/** A newer copy an approved venue sent: accepted, it replaces the one in effect; sent back, the old one stays. */
function RenewalCheck({ storeId, kind, doc }: { storeId: string; kind: VenueFileKind; doc: VenueDocument }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [rejecting, setRejecting] = useState(false);
  const [expires, setExpires] = useState(doc.renewal?.expiresAt?.slice(0, 10) ?? "");
  const m = useMutation({
    mutationFn: (body: object) => api(`/admin/applications/${storeId}/documents/${kind}/renewal`, { body }),
    onSuccess: (_, body) => {
      invalidate();
      setRejecting(false);
      toast((body as { status: string }).status === "approved" ? t("venue.approvedToast") : t("venue.rejectedToast"));
    },
  });
  return (
    <>
      <div className="row wrap gap-8" style={{ marginTop: 4 }}>
        {EXPIRING.includes(kind) && (
          <label className="row gap-8 small">
            {t("venue.validUntil")}
            <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </label>
        )}
        <Button busy={m.isPending && !rejecting} disabled={EXPIRING.includes(kind) && !expires} onClick={() => m.mutate({ status: "approved", ...(EXPIRING.includes(kind) ? { expiresAt: expires } : {}) })}>
          {t("venue.renewal.accept")}
        </Button>
        <Button variant="secondary" onClick={() => setRejecting(true)}>
          {t("venue.reject")}
        </Button>
      </div>
      {m.error && !rejecting && <p className="form-error">{error(m.error)}</p>}
      {rejecting && (
        <ReasonDialog
          title={`${t("venue.reject")}: ${t(`venue.docs.${kind}`)}`}
          label={t("applications.whatWrong")}
          hint={t("applications.whatWrongHint")}
          action={t("venue.reject")}
          busy={m.isPending}
          error={m.error ? error(m.error) : null}
          onSubmit={(reason) => m.mutate({ status: "rejected", reason })}
          onClose={() => setRejecting(false)}
        />
      )}
    </>
  );
}
