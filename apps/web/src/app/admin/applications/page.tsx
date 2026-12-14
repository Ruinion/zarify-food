"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { VerificationBadge } from "@/components/venue";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { VenueApplicationRow, VenueVerification } from "@/lib/types";

const FILTERS: ("" | VenueVerification)[] = ["", "pending", "changes", "draft", "rejected", "approved"];

/** Venues that signed up by themselves: the ones waiting for a check first. */
export default function ApplicationsPage() {
  const { t, loc, date, num } = useI18n();
  const [status, setStatus] = useState<"" | VenueVerification>("");
  const q = useQuery({ queryKey: ["admin", "applications", status], queryFn: () => api<VenueApplicationRow[]>(`/admin/applications${status ? `?status=${status}` : ""}`) });
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{t("applications.title")}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t("applications.hint")}
          </p>
        </div>
        <select aria-label={t("applications.status")} value={status} onChange={(e) => setStatus(e.target.value as "" | VenueVerification)}>
          {FILTERS.map((s) => (
            <option key={s} value={s}>
              {s ? t(`venue.status.${s}`) : t("applications.notApproved")}
            </option>
          ))}
        </select>
      </div>
      {q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <Loading />
      ) : !q.data.length ? (
        <Empty>{t("applications.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("applications.venue")}</th>
                <th>{t("applications.owner")}</th>
                <th>{t("applications.sent")}</th>
                <th>{t("applications.status")}</th>
                <th>{t("applications.items")}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link href={`/admin/applications/${a.id}`}>
                      <strong>{a.name}</strong>
                    </Link>
                    <div className="small muted">
                      {t(`join.types.${a.type}`)} · {loc(a.city)}
                    </div>
                  </td>
                  <td>
                    {a.owner?.name}
                    <div className="small muted ltr">{a.owner?.phone}</div>
                  </td>
                  <td>{a.submittedAt ? date(a.submittedAt, true) : <span className="muted">{t("applications.notSent")}</span>}</td>
                  <td>
                    <VerificationBadge status={a.verification} />
                  </td>
                  <td className="small">
                    {a.unchecked > 0 && a.verification === "pending" && <div>{t("applications.toCheck", { n: num(a.unchecked) })}</div>}
                    {a.rejected > 0 && <div>{t("applications.sentBack", { n: num(a.rejected) })}</div>}
                    {a.renewals > 0 && <div>{t("applications.renewals", { n: num(a.renewals) })}</div>}
                    {a.due > 0 && <div>{t("applications.due", { n: num(a.due) })}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
