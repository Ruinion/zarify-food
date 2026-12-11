"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Empty, ErrorBox, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { AuditRow, Page } from "@/lib/types";

/** "PATCH /admin/stores/:id" → a readable label when we have one, else the raw action. */
function useActionLabel() {
  const { t, dict } = useI18n();
  const known = dict.audit.actions as Record<string, string>;
  return (action: string) => known[action] ?? t("audit.other", { action });
}

export default function AuditPage() {
  const { t, num, date } = useI18n();
  const label = useActionLabel();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "audit", page], queryFn: () => api<Page<AuditRow>>(`/admin/audit?page=${page}`), placeholderData: keepPreviousData });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("audit.title")}</h1>
        {list.data && <span className="muted num">{num(list.data.total)}</span>}
      </div>
      <p className="muted" style={{ margin: "-10px 0 0" }}>
        {t("audit.hint")}
      </p>
      {list.error ? (
        <ErrorBox error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <Loading />
      ) : !list.data.rows.length ? (
        <Empty>{t("audit.empty")}</Empty>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("audit.when")}</th>
                  <th>{t("audit.who")}</th>
                  <th>{t("audit.what")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>
                      {date(r.createdAt, true)}
                    </td>
                    <td>
                      {r.actor.name || <span className="ltr">{r.actor.phone}</span>}
                    </td>
                    <td>
                      {label(r.action)}
                      {r.entityId && (
                        <div className="small muted">
                          <span className="ltr">{r.entityId}</span>
                        </div>
                      )}
                      {open === r.id && <pre className="audit-data ltr">{JSON.stringify(r.data, null, 2)}</pre>}
                    </td>
                    <td className="end">
                      <Button variant="secondary" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                        {open === r.id ? t("audit.hide") : t("audit.details")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="row gap-12" style={{ justifyContent: "center" }}>
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t("orders.prev")}
              </Button>
              <span className="muted">{t("orders.page", { page, pages })}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                {t("orders.next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
