"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { formatDate, type CurrencyCode } from "@zarify/shared";
import { Card, Empty, ErrorBox, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore, usePartnerSummary } from "@/lib/partner";
import type { LedgerRow, SalesReport } from "@/lib/types";

const ymd = (d: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const minus = (date: string, days: number) => new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10);

export default function ReportsPage() {
  const { t, money, num, loc, locale } = useI18n();
  const { store, profile, canManage } = useCurrentStore();
  const today = ymd(new Date(), profile?.timezone ?? "UTC");
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const r = range ?? { from: minus(today, 6), to: today };
  const preset = (days: number) => setRange({ from: minus(today, days - 1), to: today });
  const isPreset = (days: number) => r.to === today && r.from === minus(today, days - 1);

  const report = useQuery({
    queryKey: ["partner", "report", store.id, r.from, r.to],
    queryFn: () => api<SalesReport>(`/partner/stores/${store.id}/report?from=${r.from}&to=${r.to}`),
    enabled: !!profile && canManage,
    placeholderData: keepPreviousData,
  });

  if (!profile) return <Loading />;
  if (!canManage) return <p className="muted">{t("partner.readOnly")}</p>;
  const d = report.data;
  const max = d ? Math.max(1, ...d.days.map((x) => x.revenue)) : 1;
  const day = (iso: string) => formatDate(`${iso}T12:00:00Z`, locale, { time: false, utc: true });

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("partner.nav.reports")}</h1>
        <div className="tabs" role="group">
          {([1, 7, 30] as const).map((n) => (
            <button key={n} type="button" aria-pressed={isPreset(n)} onClick={() => preset(n)}>
              {n === 1 ? t("partner.reports.today") : n === 7 ? t("partner.reports.week") : t("partner.reports.month")}
            </button>
          ))}
        </div>
        <span className="row wrap gap-12">
          <label className="row gap-8">
            {t("partner.reports.from")}
            <input type="date" dir="ltr" value={r.from} max={r.to} onChange={(e) => e.target.value && setRange({ ...r, from: e.target.value })} />
          </label>
          <label className="row gap-8">
            {t("partner.reports.to")}
            <input type="date" dir="ltr" value={r.to} min={r.from} max={today} onChange={(e) => e.target.value && setRange({ ...r, to: e.target.value })} />
          </label>
        </span>
      </div>

      {report.error ? (
        <ErrorBox error={report.error} onRetry={() => report.refetch()} />
      ) : !d ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-4">
            <Stat label={t("partner.reports.revenue")} value={money(d.totals.revenue, d.currency)} sub={t("partner.reports.revenueHint")} />
            <Stat label={t("partner.reports.commission", { p: d.commissionPercent })} value={money(d.totals.commission, d.currency)} />
            <Stat label={t("partner.reports.payout")} value={money(d.totals.payout, d.currency)} />
            <Stat
              label={t("partner.reports.orders")}
              value={num(d.totals.orders)}
              sub={`${t("partner.reports.delivered")}: ${num(d.totals.delivered)} · ${t("partner.reports.cancelled")}: ${num(d.totals.cancelled)}`}
            />
            <Stat label={t("partner.reports.avg")} value={money(d.totals.averageCheck, d.currency)} />
          </div>

          {!d.totals.orders ? (
            <Empty>{t("partner.reports.noData")}</Empty>
          ) : (
            <div className="grid grid-2">
              <Card title={t("partner.reports.byDay")}>
                {d.days.length > 1 && d.totals.revenue > 0 && (
                  <div className="bars" aria-hidden dir="ltr">
                    {d.days.map((x) => (
                      <div key={x.date} className="bar" style={{ height: `${(x.revenue / max) * 100}%` }} title={`${day(x.date)}: ${money(x.revenue, d.currency)}`} />
                    ))}
                  </div>
                )}
                <div className="table-scroll" style={{ maxHeight: 360 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>{t("partner.reports.date")}</th>
                        <th className="end">{t("partner.reports.orders")}</th>
                        <th className="end">{t("partner.reports.cancelled")}</th>
                        <th className="end">{t("partner.reports.revenue")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...d.days].reverse().map((x) => (
                        <tr key={x.date}>
                          <td className="num">{day(x.date)}</td>
                          <td className="end num">{num(x.orders)}</td>
                          <td className="end num muted">{num(x.cancelled)}</td>
                          <td className="end num">{money(x.revenue, d.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
              <Card title={t("partner.reports.topItems")}>
                {!d.topItems.length ? (
                  <Empty>{t("partner.reports.noData")}</Empty>
                ) : (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th />
                          <th className="end">{t("partner.reports.quantity")}</th>
                          <th className="end">{t("partner.reports.revenue")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.topItems.map((i, n) => (
                          <tr key={n}>
                            <td>{loc(i.name)}</td>
                            <td className="end num">{i.unit === "kg" ? `${num(i.quantity)} ${t("app.kg")}` : num(i.quantity)}</td>
                            <td className="end num">{money(i.revenue, d.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      )}
      <Settlement />
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="stat">
      <div className="label">{label}</div>
      <div className="value num">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </Card>
  );
}

function Settlement() {
  const { t, money, num, date } = useI18n();
  const { store } = useCurrentStore();
  const summary = usePartnerSummary(store.id);
  const ledger = useQuery({ queryKey: ["partner", "ledger", store.id], queryFn: () => api<LedgerRow[]>(`/partner/stores/${store.id}/ledger`) });
  const balance = (Object.entries(summary.data?.balance ?? {}) as [CurrencyCode, number][]).filter(([, v]) => v !== 0);

  return (
    <Card title={t("partner.reports.balance")}>
      {!summary.data ? (
        <Loading />
      ) : !balance.length ? (
        <p className="muted">{t("partner.reports.settled")}</p>
      ) : (
        balance.map(([c, v]) => (
          <p key={c} style={{ margin: "0 0 8px" }}>
            <span className="muted">{v > 0 ? t("partner.reports.owesYou") : t("partner.reports.youOwe")}:</span>{" "}
            <strong className={`num ${v > 0 ? "good" : "danger"}`} style={{ fontSize: 20 }}>
              {money(Math.abs(v), c)}
            </strong>
          </p>
        ))
      )}
      <h2 className="small" style={{ margin: "12px 0 6px" }}>
        {t("partner.reports.ledger")}
      </h2>
      {ledger.error ? (
        <ErrorBox error={ledger.error} onRetry={() => ledger.refetch()} />
      ) : !ledger.data ? (
        <Loading />
      ) : !ledger.data.length ? (
        <p className="muted">{t("partner.reports.noLedger")}</p>
      ) : (
        <div className="table-scroll" style={{ maxHeight: 420 }}>
          <table>
            <tbody>
              {ledger.data.map((l) => {
                const sign = l.toParty === "store" && l.fromParty === "platform" ? 1 : l.fromParty === "store" && l.toParty === "platform" ? -1 : 0;
                return (
                  <tr key={l.id}>
                    <td className="num muted small">{date(l.createdAt, true)}</td>
                    <td>
                      {t(`reasons.${l.reason}`)}
                      {l.order && <span className="muted small"> · {t("partner.reports.order")} №{num(l.order.number)}</span>}
                    </td>
                    <td className={`end num ${sign < 0 ? "danger" : sign > 0 ? "good" : "muted"}`}>
                      <bdi dir="ltr">
                        {sign < 0 ? "−" : sign > 0 ? "+" : ""}
                        {money(l.amount, l.currency)}
                      </bdi>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
