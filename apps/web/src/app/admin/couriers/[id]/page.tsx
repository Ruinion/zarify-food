"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@zarify/icons/web";
import type { CurrencyCode } from "@zarify/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, Dialog, Empty, ErrorBox, Field, Loading, MoneyInput } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/lib/toast";
import type { CourierDetail, CourierDocument, DocKind } from "@/lib/types";
import { AccountText, PayoutStatus } from "@/components/payout";

const STATUS_TONE = { pending: "warn", active: "good", blocked: "bad" } as const;
const DOC_TONE = { pending: "warn", approved: "good", rejected: "bad" } as const;
/** Documents that have an expiry date to note when approving them (a selfie has none). */
const EXPIRES: DocKind[] = ["id_card", "driver_license", "vehicle_registration"];
const VEHICLES = ["foot", "bike", "scooter", "car"];

/** One courier: their documents to check, what Shaeen Adolt owes them and has paid, and their recent deliveries. */
export default function CourierPage() {
  const { id } = useParams<{ id: string }>();
  const { t, loc } = useI18n();
  const key = ["admin", "courier", id];
  // Photo links work for 15 minutes: fetch fresh ones well before that.
  const q = useQuery({ queryKey: key, queryFn: () => api<CourierDetail>(`/admin/couriers/${id}`), refetchInterval: 10 * 60_000 });
  const c = q.data;

  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!c) return <Loading />;
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="small">
            <Link href="/admin/couriers" className="with-icon">
              <Icon name="arrow-left" />
              {t("couriers.title")}
            </Link>
          </p>
          <h1>{c.user.name || <span className="ltr">{c.user.phone}</span>}</h1>
        </div>
        <Approve courier={c} />
      </div>
      <p className="muted row wrap gap-8" style={{ margin: "-10px 0 0" }}>
        <Badge tone={STATUS_TONE[c.status]}>{t(`couriers.statuses.${c.status}`)}</Badge>
        <span className="ltr">{c.user.phone}</span>
        <span>· {c.kind === "platform" ? t("couriers.platform") : c.store?.name}</span>
        <span>· {c.city ? loc(c.city.name) : t("couriers.anyCity")}</span>
        {c.vehicle && <span>· {VEHICLES.includes(c.vehicle) ? t(`couriers.vehicles.${c.vehicle}`) : c.vehicle}</span>}
      </p>
      <div className="grid grid-2">
        <div className="stack">
          <Documents courier={c} />
        </div>
        <div className="stack">
          <Money courier={c} />
          <Deliveries courier={c} />
        </div>
      </div>
    </div>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["admin"] });
}

function Approve({ courier: c }: { courier: CourierDetail }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const m = useMutation({
    mutationFn: () => api(`/admin/couriers/${c.userId}`, { method: "PATCH", body: { status: "active" } }),
    onSuccess: () => {
      invalidate();
      toast(t("couriers.approved"));
    },
  });
  if (c.status !== "pending") return null;
  const ready = c.kind === "store" || c.documents.missing.length === 0;
  return (
    <div className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
      <Button busy={m.isPending} disabled={!ready} onClick={() => m.mutate()}>
        {t("couriers.approve")}
      </Button>
      {!ready && <span className="small muted">{t("couriers.docs.approveFirst")}</span>}
      {m.error && <span className="form-error">{error(m.error)}</span>}
    </div>
  );
}

function Documents({ courier: c }: { courier: CourierDetail }) {
  const { t } = useI18n();
  if (c.kind === "store") {
    return (
      <Card title={t("couriers.docs.title")}>
        <p className="muted" style={{ margin: 0 }}>
          {t("couriers.docs.venueCourier")}
        </p>
      </Card>
    );
  }
  const have = new Map(c.documents.documents.map((d) => [d.kind, d]));
  // Every document the vehicle needs, then any other the courier sent (e.g. before changing vehicle).
  const kinds = [...c.documents.required, ...c.documents.documents.map((d) => d.kind).filter((k) => !c.documents.required.includes(k))];
  return (
    <Card title={t("couriers.docs.title")}>
      <p className="muted small" style={{ marginTop: 0 }}>
        {c.documents.missing.length ? t("couriers.docs.hint") : t("couriers.docs.allApproved")}
      </p>
      <ul className="doc-list">
        {kinds.map((k) => (
          <DocumentRow key={k} courierId={c.userId} kind={k} doc={have.get(k) ?? null} required={c.documents.required.includes(k)} />
        ))}
      </ul>
    </Card>
  );
}

function DocumentRow({ courierId, kind, doc, required }: { courierId: string; kind: DocKind; doc: CourierDocument | null; required: boolean }) {
  const { t, error, date } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [rejecting, setRejecting] = useState(false);
  const [expires, setExpires] = useState("");
  const expired = !!doc?.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now();
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("file", file);
      return api(`/admin/couriers/${courierId}/documents/${kind}`, { body });
    },
    onSuccess: invalidate,
  });
  const approve = useMutation({
    mutationFn: () => api(`/admin/couriers/${courierId}/documents/${kind}/review`, { body: { status: "approved", expiresAt: expires || null } }),
    onSuccess: () => {
      invalidate();
      setExpires("");
      toast(t("couriers.docs.approvedToast"));
    },
  });
  const err = upload.error ?? approve.error;
  return (
    <li>
      {doc ? (
        <a href={doc.url} target="_blank" rel="noreferrer noopener" className="doc-thumb" style={{ backgroundImage: `url("${doc.url}")` }} aria-label={t("couriers.docs.open")} />
      ) : (
        <span className="doc-thumb empty" aria-hidden>
          <Icon name="identification-card" />
        </span>
      )}
      <div className="stack grow" style={{ gap: 4 }}>
        <span className="row wrap gap-8">
          <strong>{t(`couriers.docs.kinds.${kind}`)}</strong>
          {!doc ? (
            <Badge tone="neutral">{t("couriers.docs.missing")}</Badge>
          ) : expired ? (
            <Badge tone="bad">{t("couriers.docs.expired")}</Badge>
          ) : (
            <Badge tone={DOC_TONE[doc.status]}>{t(`couriers.docs.statuses.${doc.status}`)}</Badge>
          )}
          {!required && <span className="small muted">{t("couriers.docs.notRequired")}</span>}
        </span>
        {doc && (
          <span className="small muted">
            {t("couriers.docs.sent", { date: date(doc.updatedAt, true) })}
            {doc.expiresAt ? ` · ${t("couriers.docs.until", { date: doc.expiresAt.slice(0, 10) })}` : ""}
          </span>
        )}
        {doc?.status === "rejected" && doc.rejectReason && <span className="small">{t("couriers.docs.reason", { reason: doc.rejectReason })}</span>}
        {doc?.status === "pending" && (
          <div className="row wrap gap-8" style={{ marginTop: 4 }}>
            {EXPIRES.includes(kind) && (
              <label className="row gap-8 small">
                {t("couriers.docs.validUntil")}
                <input type="date" value={expires} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setExpires(e.target.value)} />
              </label>
            )}
            <Button busy={approve.isPending} onClick={() => approve.mutate()}>
              {t("couriers.docs.approve")}
            </Button>
            <Button variant="secondary" onClick={() => setRejecting(true)}>
              {t("couriers.docs.reject")}
            </Button>
          </div>
        )}
        {err && <p className="form-error">{error(err)}</p>}
      </div>
      <label className={`btn btn-ghost ${upload.isPending ? "is-busy" : ""}`} aria-busy={upload.isPending || undefined} title={t("couriers.docs.uploadHint")}>
        {upload.isPending ? t("partner.menu.uploading") : doc ? t("couriers.docs.replace") : t("couriers.docs.upload")}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          disabled={upload.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload.mutate(file);
          }}
        />
      </label>
      {rejecting && <RejectDialog courierId={courierId} kind={kind} onClose={() => setRejecting(false)} />}
    </li>
  );
}

function RejectDialog({ courierId, kind, onClose }: { courierId: string; kind: DocKind; onClose: () => void }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [reason, setReason] = useState("");
  const m = useMutation({
    mutationFn: () => api(`/admin/couriers/${courierId}/documents/${kind}/review`, { body: { status: "rejected", reason: reason.trim() } }),
    onSuccess: () => {
      invalidate();
      toast(t("couriers.docs.rejectedToast"));
      onClose();
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    m.mutate();
  }
  return (
    <Dialog open onClose={onClose} title={`${t("couriers.docs.reject")}: ${t(`couriers.docs.kinds.${kind}`)}`}>
      <form className="form" onSubmit={submit}>
        <Field label={t("couriers.docs.reasonLabel")} hint={t("couriers.docs.reasonHint")}>
          <textarea required maxLength={300} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {m.error && <p className="form-error">{error(m.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={m.isPending} disabled={!reason.trim()}>
            {t("couriers.docs.reject")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Money({ courier: c }: { courier: CourierDetail }) {
  const { t, money, date } = useI18n();
  const [paying, setPaying] = useState(false);
  const owed = (Object.entries(c.balance) as [CurrencyCode, number][]).filter(([, v]) => v !== 0);
  const open = c.requests.filter((r) => r.status === "requested" || r.status === "sending");
  return (
    <Card
      title={t("couriers.pay.title")}
      actions={
        c.kind === "platform" && Object.values(c.available).some((v) => v > 0) ? (
          <Button variant="secondary" onClick={() => setPaying(true)}>
            {t("couriers.pay.payOut")}
          </Button>
        ) : null
      }
    >
      {c.kind === "store" ? (
        <p className="muted" style={{ margin: 0 }}>
          {t("couriers.pay.venueCourier")}
        </p>
      ) : (
        <>
          <dl className="kv">
            <dt>{t("couriers.pay.owed")}</dt>
            <dd className="num">{owed.length ? owed.map(([cur, v]) => <div key={cur}>{money(v, cur)}</div>) : "—"}</dd>
            <dt>{t("couriers.cash")}</dt>
            <dd className="num">{c.openCash.amount && c.openCash.currency ? money(c.openCash.amount, c.openCash.currency) : "—"}</dd>
          </dl>
          <p className="muted small">{t("couriers.pay.hint")}</p>
          <h3 className="small">{t("couriers.pay.account")}</h3>
          {c.payoutAccount ? <AccountText account={c.payoutAccount} /> : <p className="muted small">{t("couriers.pay.noAccount")}</p>}
          {open.length > 0 && (
            <>
              <h3 className="small">
                {t("couriers.pay.requests")} · <Link href="/admin/payouts">{t("couriers.pay.toQueue")}</Link>
              </h3>
              <div className="table-wrap">
                <table>
                  <tbody>
                    {open.map((r) => (
                      <tr key={r.id}>
                        <td className="small muted">{date(r.createdAt, true)}</td>
                        <td>
                          <PayoutStatus status={r.status} />
                        </td>
                        <td className="end num">{money(r.amount, r.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <h3 className="small">{t("couriers.pay.history")}</h3>
          {c.payouts.length ? (
            <div className="table-wrap">
              <table>
                <tbody>
                  {c.payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="small muted">{date(p.createdAt, true)}</td>
                      <td>
                        {t(`couriers.pay.methods.${p.method}`)}
                        {p.note && <div className="small muted">{p.note}</div>}
                      </td>
                      <td className="end num">{money(p.amount, p.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>{t("couriers.pay.none")}</Empty>
          )}
        </>
      )}
      {paying && <PayoutDialog courier={c} onClose={() => setPaying(false)} />}
    </Card>
  );
}

function PayoutDialog({ courier: c, onClose }: { courier: CourierDetail; onClose: () => void }) {
  const { t, error, money } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  // Money in open payout requests is paid through them, not here.
  const owed = (Object.entries(c.available) as [CurrencyCode, number][]).filter(([, v]) => v > 0);
  const [currency, setCurrency] = useState<CurrencyCode>(owed[0]![0]);
  const max = c.available[currency] ?? 0;
  const [amount, setAmount] = useState<number | "">(max);
  const [method, setMethod] = useState<"cash" | "transfer">("cash");
  const [note, setNote] = useState("");
  const m = useMutation({
    mutationFn: () => api(`/admin/couriers/${c.userId}/payouts`, { body: { currency, amount, method, note: note.trim() } }),
    onSuccess: () => {
      invalidate();
      toast(t("couriers.pay.done", { amount: money(Number(amount), currency) }));
      onClose();
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    m.mutate();
  }
  return (
    <Dialog open onClose={onClose} title={`${t("couriers.pay.payOut")}: ${c.user.name}`}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label={t("stores.amount")} hint={t("couriers.pay.max", { amount: money(max, currency) })}>
            <MoneyInput required value={amount} onChange={setAmount} />
          </Field>
          {owed.length > 1 && (
            <Field label={t("cities.currency")}>
              <select
                value={currency}
                onChange={(e) => {
                  const cur = e.target.value as CurrencyCode;
                  setCurrency(cur);
                  setAmount(c.available[cur] ?? 0);
                }}
              >
                {owed.map(([cur]) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <Field label={t("couriers.pay.method")}>
          <select value={method} onChange={(e) => setMethod(e.target.value as "cash" | "transfer")}>
            <option value="cash">{t("couriers.pay.methods.cash")}</option>
            <option value="transfer">{t("couriers.pay.methods.transfer")}</option>
          </select>
        </Field>
        <Field label={t("couriers.pay.note")} hint={t("couriers.pay.noteHint")}>
          <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {m.error && <p className="form-error">{error(m.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={m.isPending} disabled={!amount || Number(amount) > max}>
            {t("couriers.pay.payOut")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Deliveries({ courier: c }: { courier: CourierDetail }) {
  const { t, money, num, date } = useI18n();
  return (
    <Card title={t("couriers.deliveries.title")}>
      {c.deliveries.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("stores.order")}</th>
                <th className="end">{t("couriers.deliveries.pay")}</th>
                <th className="end">{t("couriers.deliveries.bonus")}</th>
                <th className="end">{t("couriers.deliveries.tip")}</th>
              </tr>
            </thead>
            <tbody>
              {c.deliveries.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Link href={`/admin/orders?q=${d.number}`} className="num">
                      №{num(d.number)}
                    </Link>
                    <div className="small muted">
                      {d.store.name} · {date(d.updatedAt)}
                    </div>
                  </td>
                  <td className="end num">{d.courierPay ? money(d.courierPay, d.currency) : "—"}</td>
                  <td className="end num">{d.courierBonus ? money(d.courierBonus, d.currency) : "—"}</td>
                  <td className="end num">{d.tip ? money(d.tip, d.currency) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{t("couriers.deliveries.none")}</Empty>
      )}
    </Card>
  );
}
