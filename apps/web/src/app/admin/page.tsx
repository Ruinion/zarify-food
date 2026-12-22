"use client";

import { Icon } from "@zarify/icons/web";
import Link from "next/link";
import { ACTIVE_STATUSES, type CurrencyCode } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { Card, ErrorBox, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSummary } from "@/lib/queries";

type CodeChannel = { channel: string; sent: number; delivered: number; undeliverable: number; pending: number; signedIn: number };
type CodeStats = { days: number; channels: CodeChannel[]; cost: { currency: string; amount: number }[] };
const CHANNELS = new Set(["telegram", "whatsapp", "viber", "sms", "rcs", "zalo", "voice", "silent"]);

/** How sign-in codes sent through Prelude fared, per channel (from its delivery reports). Hidden until there are any. */
function SignInCodes() {
  const { t, num } = useI18n();
  const { data } = useQuery({ queryKey: ["admin", "sign-in-codes"], queryFn: () => api<CodeStats>("/admin/sign-in-codes?days=7") });
  if (!data?.channels.length) return null;
  const pct = (n: number, of: number) => (of ? ` (${num(Math.round((n / of) * 100))}%)` : "");
  return (
    <Card title={t("dashboard.codes.title")}>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t("dashboard.codes.channel")}</th>
              <th className="end">{t("dashboard.codes.sent")}</th>
              <th className="end">{t("dashboard.codes.delivered")}</th>
              <th className="end">{t("dashboard.codes.undeliverable")}</th>
              <th className="end">{t("dashboard.codes.signedIn")}</th>
            </tr>
          </thead>
          <tbody>
            {data.channels.map((c) => (
              <tr key={c.channel}>
                <td>{t(`dashboard.codes.channels.${CHANNELS.has(c.channel) ? c.channel : "unknown"}`)}</td>
                <td className="end num">{num(c.sent)}</td>
                <td className="end num">
                  {num(c.delivered)}
                  {pct(c.delivered, c.sent)}
                </td>
                <td className="end num">{num(c.undeliverable)}</td>
                <td className="end num">
                  {num(c.signedIn)}
                  {pct(c.signedIn, c.sent)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.cost.length > 0 && (
        <p className="small muted" style={{ marginBottom: 0 }}>
          {t("dashboard.codes.cost", { list: data.cost.map((c) => `${num(c.amount)} ${c.currency}`).join(", ") })}
        </p>
      )}
    </Card>
  );
}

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

      {data.unanswered > 0 && (
        <Link className="alert-link" href="/admin/orders?status=placed" role="status">
          <Icon name="warning" />
          <span className="grow">{t("dashboard.unanswered", { n: num(data.unanswered) })}</span>
          <Icon name="caret-right" />
        </Link>
      )}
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
          <div className="table-scroll">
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
          </div>
        ) : (
          <p className="muted">{t("dashboard.noOrders")}</p>
        )}
      </Card>

      <Card title={t("dashboard.active")} actions={<Link href="/admin/orders?status=active">{t("dashboard.open")}</Link>}>
        <div className="tiles">
          {ACTIVE_STATUSES.map((s) => (
            <Link key={s} href={`/admin/orders?status=${s}`} className="tile stat">
              <div className="label">{t(`status.${s}`)}</div>
              <div className="value num">{num(data.active[s] ?? 0)}</div>
            </Link>
          ))}
        </div>
      </Card>

      <SignInCodes />
    </div>
  );
}
