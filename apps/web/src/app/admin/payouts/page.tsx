"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CURRENCIES, type CurrencyCode } from "@zarify/shared";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AccountText, PayoutStatus } from "@/components/payout";
import { Button, Card, Dialog, Empty, ErrorBox, Field, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/lib/toast";
import type { PayoutBatch, PayoutRequest } from "@/lib/types";

const VIEWS = ["requested", "sending", "done"] as const;
type View = (typeof VIEWS)[number];

/** Save a bank file in the browser. */
function download(b: PayoutBatch) {
  const url = URL.createObjectURL(new Blob([b.csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `zarify-payouts-${b.batchId}-${b.currency}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Transfers Shaeen Adolt couriers asked for in the app. Waiting requests of one currency go into a bank file (CSV) for
 * the bank's bulk payments; once the bank has paid, the file (or single transfers) are marked paid, which records
 * the payout and tells the courier. A returned transfer is marked failed with a reason the courier sees.
 */
export default function PayoutsPage() {
  const { t } = useI18n();
  const [view, setView] = useState<View>("requested");
  const [currency, setCurrency] = useState<CurrencyCode | "">("");
  const q = useQuery({
    queryKey: ["admin", "payout-requests", view, currency],
    queryFn: () => api<PayoutRequest[]>(`/admin/payout-requests?view=${view}${currency ? `&currency=${currency}` : ""}`),
    refetchInterval: 30_000,
  });

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("payouts.title")}</h1>
      </div>
      <p className="muted" style={{ margin: "-10px 0 0" }}>
        {t("payouts.hint")}
      </p>
      <div className="row gap-8 wrap" style={{ justifyContent: "space-between" }}>
        <div className="tabs" role="group" aria-label={t("payouts.title")}>
          {VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {t(`payouts.views.${v}`)}
            </button>
          ))}
        </div>
        <select aria-label={t("payouts.currency")} value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode | "")}>
          <option value="">{t("payouts.allCurrencies")}</option>
          {(Object.keys(CURRENCIES) as CurrencyCode[]).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      {q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <Loading />
      ) : !q.data.length ? (
        <Empty>{t("payouts.none")}</Empty>
      ) : view === "requested" ? (
        <Waiting rows={q.data} />
      ) : view === "sending" ? (
        <Sending rows={q.data} />
      ) : (
        <Done rows={q.data} />
      )}
    </div>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["admin"] });
}

function Courier({ r }: { r: PayoutRequest }) {
  const { loc } = useI18n();
  if (!r.courier) return null;
  return (
    <>
      <Link href={`/admin/couriers/${r.courier.userId}`}>{r.courier.user.name || <span className="ltr">{r.courier.user.phone}</span>}</Link>
      <div className="small muted">
        <span className="ltr">{r.courier.user.phone}</span>
        {r.courier.city && ` · ${loc(r.courier.city.name)}`}
      </div>
    </>
  );
}

/** Waiting requests: pick some of one currency and download a bank file for them. */
function Waiting({ rows }: { rows: PayoutRequest[] }) {
  const { t, money, date, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [picked, setPicked] = useState<string[]>([]);
  const [paying, setPaying] = useState<PayoutRequest | null>(null);
  const [failing, setFailing] = useState<PayoutRequest | null>(null);
  const chosen = rows.filter((r) => picked.includes(r.id));
  // A bank file holds one currency: the first request picked decides it.
  const cur = chosen[0]?.currency ?? null;
  const total = chosen.reduce((a, r) => a + r.amount, 0);
  const exp = useMutation({
    mutationFn: () => api<PayoutBatch>("/admin/payout-requests/export", { body: { ids: picked } }),
    onSuccess: (b) => {
      download(b);
      setPicked([]);
      invalidate();
      toast(t("payouts.exported", { batch: b.batchId, n: b.count, amount: money(b.total, b.currency) }));
    },
  });
  const pickAll = () => {
    const c = cur ?? rows[0]!.currency;
    setPicked(rows.filter((r) => r.currency === c).map((r) => r.id));
  };

  return (
    <>
      <div className="row gap-8 wrap">
        <Button variant="secondary" onClick={pickAll}>
          {t("payouts.pickAll")}
        </Button>
        <Button disabled={!picked.length} busy={exp.isPending} onClick={() => exp.mutate()}>
          {t("payouts.export", { n: chosen.length })}
        </Button>
        {cur && <span className="muted">{money(total, cur)}</span>}
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        {t("payouts.exportHint")}
      </p>
      {exp.error && <p className="form-error">{error(exp.error)}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th />
              <th>{t("payouts.courier")}</th>
              <th>{t("payouts.account")}</th>
              <th>{t("payouts.asked")}</th>
              <th className="end">{t("payouts.amount")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={t("payouts.pick")}
                    checked={picked.includes(r.id)}
                    disabled={!!cur && r.currency !== cur}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))}
                  />
                </td>
                <td>
                  <Courier r={r} />
                </td>
                <td>
                  <AccountText account={r.account} />
                </td>
                <td className="small muted">{date(r.createdAt, true)}</td>
                <td className="end num">{money(r.amount, r.currency)}</td>
                <td className="end">
                  <div className="row gap-8" style={{ justifyContent: "flex-end" }}>
                    <Button variant="secondary" onClick={() => setPaying(r)}>
                      {t("payouts.paid")}
                    </Button>
                    <Button variant="ghost" onClick={() => setFailing(r)}>
                      {t("payouts.fail")}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paying && <PaidDialog request={paying} onClose={() => setPaying(null)} />}
      {failing && <FailDialog request={failing} onClose={() => setFailing(null)} />}
    </>
  );
}

/** Bank files sent to the bank and not yet settled, one card per file. */
function Sending({ rows }: { rows: PayoutRequest[] }) {
  const batches = [...new Set(rows.map((r) => r.batchId ?? ""))];
  return (
    <>
      {batches.map((b) => (
        <BatchCard key={b} batchId={b} rows={rows.filter((r) => (r.batchId ?? "") === b)} />
      ))}
    </>
  );
}

function BatchCard({ batchId, rows }: { batchId: string; rows: PayoutRequest[] }) {
  const { t, money, num, date, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [paying, setPaying] = useState<PayoutRequest | null>(null);
  const [failing, setFailing] = useState<PayoutRequest | null>(null);
  const cur = rows[0]!.currency;
  const again = useMutation({ mutationFn: () => api<PayoutBatch>(`/admin/payout-batches/${batchId}`), onSuccess: download });
  const all = useMutation({
    mutationFn: () => api<{ paid: number; failed: { id: string; code: string }[] }>(`/admin/payout-batches/${batchId}/paid`, { method: "POST" }),
    onSuccess: (r) => {
      invalidate();
      toast(r.failed.length ? `${t("payouts.allPaidDone", { n: num(r.paid) })} · ${t("payouts.notMarked", { n: num(r.failed.length) })}` : t("payouts.allPaidDone", { n: num(r.paid) }));
    },
  });
  return (
    <Card
      title={t("payouts.batch", { batch: batchId })}
      actions={
        <div className="row gap-8">
          <Button variant="secondary" busy={again.isPending} onClick={() => again.mutate()}>
            {t("payouts.download")}
          </Button>
          <Button busy={all.isPending} onClick={() => all.mutate()}>
            {t("payouts.allPaid")}
          </Button>
        </div>
      }
    >
      <p className="muted small" style={{ marginTop: 0 }}>
        {t("payouts.batchSum", { n: num(rows.length), amount: money(rows.reduce((a, r) => a + r.amount, 0), cur) })}
        {rows[0]!.updatedAt && ` · ${date(rows[0]!.updatedAt, true)}`}
      </p>
      {(again.error || all.error) && <p className="form-error">{error(again.error ?? all.error)}</p>}
      <div className="table-wrap">
        <table>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Courier r={r} />
                </td>
                <td>
                  <AccountText account={r.account} />
                </td>
                <td className="end num">{money(r.amount, r.currency)}</td>
                <td className="end">
                  <div className="row gap-8" style={{ justifyContent: "flex-end" }}>
                    <Button variant="secondary" onClick={() => setPaying(r)}>
                      {t("payouts.paid")}
                    </Button>
                    <Button variant="ghost" onClick={() => setFailing(r)}>
                      {t("payouts.fail")}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paying && <PaidDialog request={paying} onClose={() => setPaying(null)} />}
      {failing && <FailDialog request={failing} onClose={() => setFailing(null)} />}
    </Card>
  );
}

/** Closed requests: paid, failed (with the reason) or withdrawn. */
function Done({ rows }: { rows: PayoutRequest[] }) {
  const { t, money, date } = useI18n();
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t("payouts.courier")}</th>
            <th>{t("payouts.account")}</th>
            <th>{t("payouts.status")}</th>
            <th>{t("payouts.closed")}</th>
            <th className="end">{t("payouts.amount")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Courier r={r} />
              </td>
              <td>
                <AccountText account={r.account} />
              </td>
              <td>
                <PayoutStatus status={r.status} />
                {r.failReason && <div className="small muted">{r.failReason}</div>}
                {r.batchId && <div className="small muted">{t("payouts.batch", { batch: r.batchId })}</div>}
              </td>
              <td className="small muted">{date(r.updatedAt, true)}</td>
              <td className="end num">{money(r.amount, r.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Confirm one transfer went through: the payout is recorded and the courier told. */
function PaidDialog({ request: r, onClose }: { request: PayoutRequest; onClose: () => void }) {
  const { t, money, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const m = useMutation({
    mutationFn: () => api(`/admin/payout-requests/${r.id}/paid`, { method: "POST" }),
    onSuccess: () => {
      invalidate();
      toast(t("couriers.pay.done", { amount: money(r.amount, r.currency) }));
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("payouts.paidTitle")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button busy={m.isPending} onClick={() => m.mutate()}>
            {t("payouts.paid")}
          </Button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>{t("payouts.paidText", { amount: money(r.amount, r.currency), name: r.courier?.user.name ?? "" })}</p>
      <AccountText account={r.account} />
      {m.error && <p className="form-error">{error(m.error)}</p>}
    </Dialog>
  );
}

/** The bank returned a transfer, or it is turned down: the money can be asked for again. */
function FailDialog({ request: r, onClose }: { request: PayoutRequest; onClose: () => void }) {
  const { t, error } = useI18n();
  const invalidate = useInvalidate();
  const [reason, setReason] = useState("");
  const m = useMutation({
    mutationFn: () => api(`/admin/payout-requests/${r.id}/fail`, { body: { reason: reason.trim() } }),
    onSuccess: () => {
      invalidate();
      onClose();
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    m.mutate();
  }
  return (
    <Dialog open onClose={onClose} title={t("payouts.failTitle")}>
      <form className="form" onSubmit={submit}>
        <Field label={t("payouts.reason")} hint={t("payouts.reasonHint")}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={200} required autoFocus />
        </Field>
        {m.error && <p className="form-error">{error(m.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" variant="danger" busy={m.isPending} disabled={reason.trim().length < 3}>
            {t("payouts.fail")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
