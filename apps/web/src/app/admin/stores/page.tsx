"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BalanceCell } from "@/components/balance";
import { NewStoreDialog } from "@/components/store-forms";
import { Badge, Button, Empty, ErrorBox, Loading } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useStores } from "@/lib/queries";

export default function StoresPage() {
  const { t, money, num, loc } = useI18n();
  const router = useRouter();
  const stores = useStores();
  const [adding, setAdding] = useState(false);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("stores.title")}</h1>
        <Button onClick={() => setAdding(true)}>{t("stores.add")}</Button>
      </div>
      {stores.error ? (
        <ErrorBox error={stores.error} onRetry={() => stores.refetch()} />
      ) : !stores.data ? (
        <Loading />
      ) : !stores.data.length ? (
        <Empty>{t("stores.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("stores.name")}</th>
                <th />
                <th>{t("stores.deliveryMode")}</th>
                <th className="end">{t("stores.minOrder")}</th>
                <th className="end">{t("stores.commission")}</th>
                <th className="end">{t("stores.rating")}</th>
                <th className="end">{t("stores.staff")}</th>
                <th className="end" title={`+ ${t("stores.owesStore")} / − ${t("stores.storeOwes")}`}>
                  {t("stores.balance")}
                </th>
              </tr>
            </thead>
            <tbody>
              {stores.data.map((s) => (
                <tr key={s.id} className="click" onClick={() => router.push(`/admin/stores/${s.id}`)}>
                  <td>
                    <a href={`/admin/stores/${s.id}`} onClick={(e) => e.preventDefault()}>
                      {s.name}
                    </a>
                    <div className="small muted">
                      {t(`stores.type.${s.partner.type}`)} · {loc(s.cuisine)}
                    </div>
                  </td>
                  <td>
                    <Badge tone={s.isOpen ? "good" : "neutral"}>{s.isOpen ? t("stores.open") : t("stores.closed")}</Badge>
                  </td>
                  <td>{t(`stores.modes.${s.deliveryMode}`)}</td>
                  <td className="end num">{money(s.minOrder, s.city.currency)}</td>
                  <td className="end num">{num(s.partner.commissionPercent)}%</td>
                  <td className="end num">
                    {s.ratingCount ? (
                      <>
                        {num(s.rating)} <span className="muted small">({num(s.ratingCount)})</span>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="end num">{num(s._count.staff)}</td>
                  <td className="end">
                    <BalanceCell balance={s.balance} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <NewStoreDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
