"use client";

import Link from "next/link";
import { ACTIVE_STATUSES, type CurrencyCode } from "@zarify/shared";
import { Card, ErrorBox, Loading } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useSummary } from "@/lib/queries";

export default function Dashboard() {
  const { t, money, num } = useI18n();
  const { data, error, refetch } = useSummary();
  if (error) return <ErrorBox error={error} onRetry={() => refetch()} />;
  if (!data) return <Loading />;

  const today = Object.entries(data.today) as [CurrencyCode, { orders: number; delivered: number; revenue: number }][];
  const cash = (Object.entries(data.courierCash) as [CurrencyCode, number][]).filter(([, v]) => v > 0);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("nav.dashboard")}</h1>
      </div>

      <div className="grid grid-4">
        <Card className="stat">
          <div className="label">{t("dashboard.couriersOnline")}</div>
          <div className="value num">{num(data.couriers.online)}</div>
          {data.couriers.pending > 0 && (
            <div className="sub">
              <Link href="/admin/couriers?filter=pending">
                {t("dashboard.couriersPending")}: {num(data.couriers.pending)}
              </Link>
            </div>
          )}
        </Card>
        <Card className="stat">
          <div className="label">{t("dashboard.storesOpen")}</div>
          <div className="value num">
            {num(data.stores.open)} <span className="muted small">/ {num(data.stores.total)}</span>
          </div>
        </Card>
        <Card className="stat">
          <div className="label">{t("dashboard.courierCash")}</div>
          {cash.length ? (
            cash.map(([c, v]) => (
              <div key={c} className="value num">
                {money(v, c)}
              </div>
            ))
          ) : (
            <div className="sub">{t("dashboard.noCash")}</div>
          )}
        </Card>
      </div>

      <Card title={t("dashboard.today")}>
        {today.length ? (
          <table>
            <thead>
              <tr>
                <th />
                <th className="end">{t("dashboard.orders")}</th>
                <th className="end">{t("dashboard.delivered")}</th>
                <th className="end">{t("dashboard.revenue")}</th>
              </tr>
            </thead>
            <tbody>
              {today.map(([c, v]) => (
                <tr key={c}>
                  <td>{c}</td>
                  <td className="end num">{num(v.orders)}</td>
                  <td className="end num">{num(v.delivered)}</td>
                  <td className="end num">{money(v.revenue, c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">{t("dashboard.noOrders")}</p>
        )}
      </Card>

      <Card title={t("dashboard.active")} actions={<Link href="/admin/orders?status=active">{t("dashboard.open")}</Link>}>
        <div className="row wrap gap-12">
          {ACTIVE_STATUSES.map((s) => (
            <Link key={s} href={`/admin/orders?status=${s}`} className="card stat" style={{ minWidth: 140, padding: "10px 14px" }}>
              <div className="label">{t(`status.${s}`)}</div>
              <div className="value num">{num(data.active[s] ?? 0)}</div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
