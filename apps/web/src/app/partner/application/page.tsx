"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@zarify/icons/web";
import { BANK_ACCOUNT, BANK_CODE, MIN_MENU_ITEMS, normalizeAccount, TAX_ID, type MapClientConfig } from "@zarify/shared";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { CityMap } from "@/components/city-map";
import { PointPicker } from "@/components/point-picker";
import { LocalizedFields, toDraft, type LocalizedDraft } from "@/components/localized";
import { Button, Card, ErrorBox, Field, Loading, Switch } from "@/components/ui";
import { DocsDue, docKinds, EXPIRING, SectionReviewNote, VenueDocRow, VenueLog, VenueProgress, VerificationBadge } from "@/components/venue";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore } from "@/lib/partner";
import { useToast } from "@/lib/toast";
import type { VenueApplication, VenueFileKind } from "@/lib/types";

/** The venue's application: everything an admin checks before customers can see the venue. */
export default function ApplicationPage() {
  const { t } = useI18n();
  const { store, profile } = useCurrentStore();
  const key = ["partner", "application", store.id];
  // Photo links work for 15 minutes: fetch fresh ones well before that.
  const q = useQuery({ queryKey: key, queryFn: () => api<VenueApplication>(`/partner/stores/${store.id}/application`), refetchInterval: 10 * 60_000 });
  const a = q.data;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!a || !profile) return <Loading />;
  const editable = ["draft", "pending", "changes"].includes(a.verification) && profile.role === "owner";
  // An approved venue's owners send newer copies of documents; the venue stays live while they are checked.
  const renewable = a.verification === "approved" && profile.role === "owner";
  return (
    <div className="stack">
      <div className="page-head">
        <h1>{a.verification === "approved" ? t("partner.nav.documents") : t("partner.application.title")}</h1>
        <VerificationBadge status={a.verification} />
      </div>
      <DocsDue due={a.due} />
      <Status a={a} owner={profile.role === "owner"} />
      {profile.role !== "owner" && <p className="muted">{t("partner.application.ownerOnly")}</p>}
      <div className="grid grid-2">
        <div className="stack">
          <Info a={a} editable={editable} />
          <Files a={a} editable={editable} renewable={renewable} photos={false} />
          <Files a={a} editable={editable} photos />
        </div>
        <div className="stack">
          <Legal a={a} editable={editable} />
          <Menu a={a} />
          <Card title={t("venue.log.title")}>
            <VenueLog log={a.log} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function useSaved() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["partner"] });
}

function Status({ a, owner }: { a: VenueApplication; owner: boolean }) {
  const { t, error, num } = useI18n();
  const toast = useToast();
  const saved = useSaved();
  const submit = useMutation({
    mutationFn: () => api(`/partner/stores/${a.id}/application/submit`, { method: "POST" }),
    onSuccess: () => {
      saved();
      toast(t("partner.application.sentToast"));
    },
  });
  const canSend = a.verification === "draft" || a.verification === "changes";
  const missing = (Object.keys(a.sections) as (keyof VenueApplication["sections"])[]).filter((s) => a.sections[s].done < a.sections[s].of);
  return (
    <Card className={`venue-status venue-status-${a.verification}`}>
      <div className="row wrap gap-8" style={{ alignItems: "flex-start" }}>
        <Icon name={a.verification === "approved" ? "seal-check" : a.verification === "rejected" ? "prohibit" : a.verification === "pending" ? "hourglass-medium" : "note-pencil"} size="1.75em" />
        <div className="stack grow" style={{ gap: 6 }}>
          <strong>{t(`partner.application.state.${a.verification}`)}</strong>
          <span className="muted">{t(`partner.application.stateHint.${a.verification}`)}</span>
          {a.verificationNote && (a.verification === "changes" || a.verification === "rejected") && <span>{t("venue.reason", { reason: a.verificationNote })}</span>}
          {a.verification === "changes" && a.rejected.length > 0 && <span className="small">{t("partner.application.fixN", { n: num(a.rejected.length) })}</span>}
        </div>
        {canSend && owner && (
          <div className="page-actions">
            <Button busy={submit.isPending} disabled={!a.complete || a.rejected.length > 0} onClick={() => submit.mutate()}>
              <Icon name="paper-plane-right" />
              {a.verification === "draft" ? t("partner.application.send") : t("partner.application.resend")}
            </Button>
            {!a.complete && <span className="small muted">{t("partner.application.fillIn", { list: missing.map((s) => t(`venue.sections.${s}`)).join(", ") })}</span>}
          </div>
        )}
      </div>
      {canSend && <VenueProgress a={a} />}
      {submit.error && <p className="form-error">{error(submit.error)}</p>}
    </Card>
  );
}

type Place = { street: string; label: string; lat: number; lng: number };
type CityRow = { id: string; lat: number; lng: number; map: MapClientConfig };

function Info({ a, editable }: { a: VenueApplication; editable: boolean }) {
  const { t, error, locale } = useI18n();
  const toast = useToast();
  const saved = useSaved();
  const cities = useQuery({ queryKey: ["cities"], queryFn: () => api<CityRow[]>("/cities") });
  const city = cities.data?.find((c) => c.id === a.city.id);
  const [texts, setTexts] = useState<Record<"cuisine" | "address", LocalizedDraft>>({ cuisine: toDraft(a.info.cuisine), address: toDraft(a.info.address) });
  const [f, setF] = useState({ name: a.info.name, phone: a.info.phone, imageUrl: a.info.imageUrl, halal: a.info.halal, lat: a.info.lat, lng: a.info.lng });
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  useEffect(() => {
    setF({ name: a.info.name, phone: a.info.phone, imageUrl: a.info.imageUrl, halal: a.info.halal, lat: a.info.lat, lng: a.info.lng });
    setTexts({ cuisine: toDraft(a.info.cuisine), address: toDraft(a.info.address) });
  }, [a.info]);
  const search = useMutation({
    mutationFn: () => api<Place[]>(`/geo/search?${new URLSearchParams({ q: query.trim(), city: a.city.id, lang: locale })}`),
    onSuccess: setFound,
  });
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("file", file);
      return api<{ url: string }>(`/partner/stores/${a.id}/uploads`, { body });
    },
    onSuccess: ({ url }) => setF((x) => ({ ...x, imageUrl: url })),
  });
  const save = useMutation({
    mutationFn: () => {
      const clean = (d: LocalizedDraft) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()]));
      return api(`/partner/stores/${a.id}/application`, {
        method: "PATCH",
        body: { info: { name: f.name.trim(), phone: f.phone.replace(/[\s()-]/g, ""), imageUrl: f.imageUrl, halal: f.halal, lat: f.lat, lng: f.lng, cuisine: clean(texts.cuisine), address: clean(texts.address) } },
      });
    },
    onSuccess: () => {
      saved();
      toast(t("app.saved"));
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }
  function pick(p: Place) {
    setF((x) => ({ ...x, lat: p.lat, lng: p.lng }));
    if (!texts.address.ru.trim()) setTexts((x) => ({ ...x, address: { ...x.address, ru: p.street } }));
    setFound(null);
  }
  const placed = f.lat !== 0 || f.lng !== 0;
  return (
    <Card title={<span id="info">{t("venue.sections.info")}</span>} actions={<SectionReviewNote review={a.review.info} />}>
      <form className="form" onSubmit={submit}>
        <fieldset className="fieldset" disabled={!editable}>
          <Field label={t("partner.application.name")}>
            <input required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <LocalizedFields
            values={texts}
            onChange={(k, v) => setTexts((x) => ({ ...x, [k]: v }))}
            fields={[
              { key: "cuisine", label: a.type === "shop" ? t("partner.application.goods") : t("partner.application.cuisine"), required: true },
              { key: "address", label: t("partner.application.address"), required: true },
            ]}
          />
          <Field label={t("partner.application.point")} hint={placed ? t("partner.application.pointSet") : t("partner.application.pointHint")}>
            <div className="row gap-8">
              <input className="grow" value={query} placeholder={t("partner.application.pointSearch")} onChange={(e) => setQuery(e.target.value)} />
              <Button type="button" variant="secondary" busy={search.isPending} disabled={query.trim().length < 3} onClick={() => search.mutate()}>
                <Icon name="magnifying-glass" />
                {t("app.search")}
              </Button>
            </div>
          </Field>
          {found && (
            <ul className="pick-list">
              {found.length ? (
                found.map((p, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => pick(p)}>
                      <Icon name="map-pin" />
                      <span>
                        {p.street}
                        <span className="small muted"> {p.label}</span>
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="muted">{t("partner.application.notFound")}</li>
              )}
            </ul>
          )}
          {search.error && <p className="form-error">{error(search.error)}</p>}
          {city &&
            (editable ? (
              <PointPicker config={city.map} value={placed ? { lat: f.lat, lng: f.lng } : null} fallback={{ lat: city.lat, lng: city.lng }} onChange={(p) => setF((x) => ({ ...x, lat: p.lat, lng: p.lng }))} />
            ) : (
              placed && <CityMap config={city.map} center={{ lat: f.lat, lng: f.lng }} zoom={16} markers={[{ id: "venue", lat: f.lat, lng: f.lng, icon: "storefront", label: f.name }]} height={220} />
            ))}
          <Field label={t("partner.application.phone")} hint={t("partner.application.phoneHint")}>
            <input type="tel" dir="ltr" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field label={t("partner.application.cover")} hint={t("partner.application.coverHint")}>
            <div className="row gap-8">
              {f.imageUrl ? <span className="thumb" style={{ backgroundImage: `url("${f.imageUrl}")` }} aria-hidden /> : <span className="muted small grow">{t("venue.missing")}</span>}
              <label className={`btn btn-secondary ${upload.isPending ? "is-busy" : ""}`} aria-busy={upload.isPending || undefined}>
                {upload.isPending ? t("partner.menu.uploading") : t("partner.menu.upload")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  disabled={upload.isPending || !editable}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) upload.mutate(file);
                  }}
                />
              </label>
            </div>
            {upload.error && <p className="form-error">{error(upload.error)}</p>}
          </Field>
          {a.type === "restaurant" && (
            <div className="row gap-8">
              <Switch label={t("partner.application.halal")} checked={f.halal} onChange={(v) => setF({ ...f, halal: v })} />
              <span>{t("partner.application.halal")}</span>
            </div>
          )}
        </fieldset>
        {save.error && <p className="form-error">{error(save.error)}</p>}
        {editable && (
          <div className="dialog-foot">
            <Button type="submit" busy={save.isPending}>
              {t("app.save")}
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}

function Files({ a, editable, renewable = false, photos }: { a: VenueApplication; editable: boolean; renewable?: boolean; photos: boolean }) {
  const { t } = useI18n();
  const have = new Map(a.documents.map((d) => [d.kind, d]));
  const section = photos ? "photos" : "docs";
  return (
    <Card title={<span id={section}>{t(`venue.sections.${section}`)}</span>}>
      <p className="muted small" style={{ marginTop: 0 }}>
        {t(photos ? "partner.application.photosHint" : "partner.application.docsHint")}
      </p>
      {renewable && <p className="small" style={{ marginTop: 0 }}>{t("partner.application.renewHint")}</p>}
      <ul className="doc-list">
        {docKinds(a, photos).map((k) => (
          <VenueDocRow key={k} kind={k} doc={have.get(k) ?? null} optional={!a.required.includes(k)}>
            {editable && <Upload storeId={a.id} kind={k} replace={have.has(k)} />}
            {renewable && <Upload storeId={a.id} kind={k} replace={have.has(k)} renew />}
          </VenueDocRow>
        ))}
      </ul>
    </Card>
  );
}

function Upload({ storeId, kind, replace, renew = false }: { storeId: string; kind: VenueFileKind; replace: boolean; renew?: boolean }) {
  const { t, error } = useI18n();
  const saved = useSaved();
  const [expires, setExpires] = useState("");
  const needsDate = EXPIRING.includes(kind);
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("file", file);
      if (expires) body.append("expiresAt", expires);
      // Approved venues: a newer copy, checked while the old one stays in effect.
      return api(renew ? `/partner/stores/${storeId}/documents/${kind}/renew` : `/partner/stores/${storeId}/application/documents/${kind}`, { body });
    },
    onSuccess: () => {
      saved();
      setExpires("");
    },
  });
  const disabled = upload.isPending || (needsDate && !expires);
  return (
    <div className="row wrap gap-8" style={{ marginTop: 4 }}>
      {needsDate && (
        <label className="row gap-8 small">
          {t("venue.validUntil")}
          <input type="date" value={expires} min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} onChange={(e) => setExpires(e.target.value)} />
        </label>
      )}
      <label className={`btn btn-secondary ${upload.isPending ? "is-busy" : ""} ${disabled ? "is-disabled" : ""}`} aria-busy={upload.isPending || undefined} aria-disabled={disabled || undefined}>
        {upload.isPending ? t("partner.menu.uploading") : renew && replace ? t("venue.renewal.send") : replace ? t("venue.replace") : t("venue.upload")}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          disabled={disabled}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload.mutate(file);
          }}
        />
      </label>
      {needsDate && !expires && <span className="small muted">{t("partner.application.dateFirst")}</span>}
      {upload.error && <p className="form-error">{error(upload.error)}</p>}
    </div>
  );
}

function Legal({ a, editable }: { a: VenueApplication; editable: boolean }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const saved = useSaved();
  const [f, setF] = useState(a.legal);
  useEffect(() => setF(a.legal), [a.legal]);
  const save = useMutation({
    mutationFn: () => api(`/partner/stores/${a.id}/application`, { method: "PATCH", body: { legal: { ...f, legalName: f.legalName.trim(), bankName: f.bankName.trim(), legalForm: f.legalForm || "llc" } } }),
    onSuccess: () => {
      saved();
      toast(t("app.saved"));
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }
  const bad = {
    taxId: !!f.taxId && !TAX_ID.test(f.taxId),
    bankCode: !!f.bankCode && !BANK_CODE.test(f.bankCode),
    bankAccount: !!f.bankAccount && !BANK_ACCOUNT.test(normalizeAccount(f.bankAccount)),
  };
  return (
    <Card title={<span id="legal">{t("venue.sections.legal")}</span>} actions={<SectionReviewNote review={a.review.legal} />}>
      <form className="form" onSubmit={submit}>
        <fieldset className="fieldset" disabled={!editable}>
          <Field label={t("venue.legal.form")}>
            <select required value={f.legalForm} onChange={(e) => setF({ ...f, legalForm: e.target.value as "llc" | "sole" })}>
              <option value="" disabled>
                {t("venue.legal.choose")}
              </option>
              <option value="llc">{t("venue.legal.forms.llc")}</option>
              <option value="sole">{t("venue.legal.forms.sole")}</option>
            </select>
          </Field>
          <Field label={t("venue.legal.name")} hint={t("partner.application.legalNameHint")}>
            <input required maxLength={160} value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} />
          </Field>
          <Field label={t("venue.legal.taxId")} hint={bad.taxId ? t("errors.tax_id_invalid") : t("partner.application.taxIdHint")}>
            <input required dir="ltr" inputMode="numeric" maxLength={12} aria-invalid={bad.taxId || undefined} value={f.taxId} onChange={(e) => setF({ ...f, taxId: e.target.value.replace(/\D/g, "") })} />
          </Field>
          <Field label={t("venue.legal.bank")}>
            <input required maxLength={120} value={f.bankName} onChange={(e) => setF({ ...f, bankName: e.target.value })} />
          </Field>
          <div className="form-row">
            <Field label={t("venue.legal.bankCode")} hint={bad.bankCode ? t("errors.bank_code_invalid") : t("partner.application.bankCodeHint")}>
              <input dir="ltr" inputMode="numeric" maxLength={11} aria-invalid={bad.bankCode || undefined} value={f.bankCode} onChange={(e) => setF({ ...f, bankCode: e.target.value.replace(/\D/g, "") })} />
            </Field>
            <Field label={t("venue.legal.account")} hint={bad.bankAccount ? t("errors.bank_account_invalid") : t("partner.application.accountHint")}>
              <input required dir="ltr" maxLength={42} aria-invalid={bad.bankAccount || undefined} value={f.bankAccount} onChange={(e) => setF({ ...f, bankAccount: e.target.value })} />
            </Field>
          </div>
        </fieldset>
        {save.error && <p className="form-error">{error(save.error)}</p>}
        {editable && (
          <div className="dialog-foot">
            <Button type="submit" busy={save.isPending} disabled={bad.taxId || bad.bankCode || bad.bankAccount}>
              {t("app.save")}
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}

function Menu({ a }: { a: VenueApplication }) {
  const { t, num } = useI18n();
  const enough = a.menuItems >= MIN_MENU_ITEMS;
  return (
    <Card title={<span id="menu">{t("venue.sections.menu")}</span>} actions={<SectionReviewNote review={a.review.menu} />}>
      <p className="with-icon" style={{ margin: 0 }}>
        {t("partner.application.menuCount", { n: num(a.menuItems), min: num(MIN_MENU_ITEMS) })}
        {enough && <Icon name="check-circle" weight="fill" className="good" />}
      </p>
      <p className="muted small">{t("partner.application.menuHint")}</p>
      <Link className="btn btn-secondary" href="/partner/menu">
        <Icon name="fork-knife" />
        {t("partner.application.openMenu")}
      </Link>
    </Card>
  );
}
