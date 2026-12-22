"use client";

import { pollMs } from "@zarify/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { ACTIVE_STATUSES, ORDER_STATUSES } from "@zarify/shared";
import { Button, Empty, ErrorBox, Loading, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStores } from "@/lib/queries";
import type { AdminOrderRow } from "@/lib/types";

const STATUS_FILTERS = ["", "active", ...ORDER_STATUSES.filter((s) => s !== "awaiting_payment")] as const;

export default function OrdersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Orders />
    </Suspense>
  );
}

function Orders() {
  const { t, money, num, date } = useI18n();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const status = params.get("status") ?? "";
  const storeId = params.get("storeId") ?? "";
  const q = params.get("q") ?? "";
  const page = Number(params.get("page") ?? 1) || 1;
  const [search, setSearch] = useState(q);
  const stores = useStores();

  // Filters live in the URL so a filtered list can be shared and survives reload.
  const setParams = (next: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) v ? p.set(k, String(v)) : p.delete(k);
    if (!("page" in next)) p.delete("page");
    router.replace(`${path}?${p}`);
  };

  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (search === q) return;
    typing.current = setTimeout(() => setParams({ q: search.trim() }), 350);
    return () => clearTimeout(typing.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  // Opening an order or another page right after typing: the search must not rewrite the address meanwhile, which
  // would cancel the page being opened.
  useEffect(() => {
    const leave = (e: MouseEvent) => {
      if ((e.target as Element).closest("a[href], tr.click")) clearTimeout(typing.current);
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, []);

  const query = new URLSearchParams({ ...(status && { status }), ...(storeId && { storeId }), ...(q && { q }), page: String(page) });
  const list = useQuery({
    queryKey: ["admin", "orders", query.toString()],
    queryFn: () => api<{ total: number; page: number; pageSize: number; rows: AdminOrderRow[] }>(`/admin/orders?${query}`),
    placeholderData: keepPreviousData,
    refetchInterval: () => pollMs(10_000),
  });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("orders.title")}</h1>
        {list.data && <span className="muted num">{num(list.data.total)}</span>}
      </div>

      <div className="row wrap gap-8">
        <input type="search" aria-label={t("app.search")} placeholder={t("orders.searchHint")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} />
        <select aria-label={t("orders.store")} value={storeId} onChange={(e) => setParams({ storeId: e.target.value })}>
          <option value="">
            {t("orders.store")}: {t("app.all")}
          </option>
          {stores.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="tabs" role="group" aria-label={t("orders.title")}>
        {STATUS_FILTERS.map((s) => (
          <button key={s || "all"} type="button" aria-pressed={status === s} onClick={() => setParams({ status: s })}>
            {s ? t(`status.${s}`) : t("app.all")}
          </button>
        ))}
      </div>

      {list.error ? (
        <ErrorBox error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <Loading />
      ) : !list.data.rows.length ? (
        <Empty>{t("orders.empty")}</Empty>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("orders.number")}</th>
                  <th>{t("orders.created")}</th>
                  <th>{t("orders.store")}</th>
                  <th>{t("orders.customer")}</th>
                  <th>{t("orders.courier")}</th>
                  <th />
                  <th className="end">{t("orders.total")}</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((o) => (
                  <tr key={o.id} className="click" onClick={() => router.push(`/admin/orders/${o.id}`)}>
                    <td className="num">
                      <a href={`/admin/orders/${o.id}`} onClick={(e) => e.preventDefault()}>
                        {num(o.number)}
                      </a>
                    </td>
                    <td className="num muted">{date(o.createdAt)}</td>
                    <td>{o.store.name}</td>
                    <td>
                      {o.customer.name || <span className="muted">—</span>}
                      <div className="small muted ltr">{o.customer.phone}</div>
                    </td>
                    <td>
                      {o.fulfillment === "pickup" ? (
                        <span className="muted">{t("orders.pickup")}</span>
                      ) : o.courier ? (
                        o.courier.user.name
                      ) : ACTIVE_STATUSES.includes(o.status) ? (
                        <span className="danger">{t("orders.noCourier")}</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                      {o.fulfillment === "delivery" && <div className="small muted">{t(`orders.${o.deliveryMode}`)}</div>}
                    </td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="end num">{money(o.total, o.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="row gap-12" style={{ justifyContent: "center" }}>
              <Button variant="secondary" disabled={page <= 1} onClick={() => setParams({ page: page - 1 })}>
                {t("orders.prev")}
              </Button>
              <span className="muted">{t("orders.page", { page, pages })}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setParams({ page: page + 1 })}>
                {t("orders.next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
