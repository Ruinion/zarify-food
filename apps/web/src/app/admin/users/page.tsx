"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Badge, Button, Empty, ErrorBox, Loading, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import type { AdminUser, Page } from "@/lib/types";

const ROLES = ["", "customer", "courier", "store_staff", "admin"] as const;

export default function UsersPage() {
  const { t, num, date } = useI18n();
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("");
  const [blocked, setBlocked] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const query = new URLSearchParams({ ...(q && { q }), ...(role && { role }), ...(blocked && { blocked: "true" }), page: String(page) });
  const list = useQuery({ queryKey: ["admin", "users", query.toString()], queryFn: () => api<Page<AdminUser>>(`/admin/users?${query}`), placeholderData: keepPreviousData });
  const block = useMutation({
    mutationFn: (u: AdminUser) => api(`/admin/users/${u.id}`, { method: "PATCH", body: { blocked: !u.blocked } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "users"] }),
  });
  const forgive = useMutation({
    mutationFn: (u: AdminUser) => api(`/admin/users/${u.id}/cash-reset`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "users"] }),
  });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("users.title")}</h1>
        {list.data && <span className="muted num">{num(list.data.total)}</span>}
      </div>
      <div className="row wrap gap-8">
        <input type="search" aria-label={t("app.search")} placeholder={t("users.searchHint")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} />
        <select
          aria-label={t("users.role")}
          value={role}
          onChange={(e) => {
            setRole(e.target.value as typeof role);
            setPage(1);
          }}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {t("users.role")}: {r ? t(`users.roles.${r}`) : t("app.all")}
            </option>
          ))}
        </select>
        <label className="check">
          <input
            type="checkbox"
            checked={blocked}
            onChange={(e) => {
              setBlocked(e.target.checked);
              setPage(1);
            }}
          />
          {t("users.onlyBlocked")}
        </label>
      </div>
      {block.error && <ErrorBox error={block.error} />}
      {forgive.error && <ErrorBox error={forgive.error} />}
      {list.error ? (
        <ErrorBox error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <Loading />
      ) : !list.data.rows.length ? (
        <Empty>{t("users.empty")}</Empty>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("users.name")}</th>
                  <th>{t("users.phone")}</th>
                  <th>{t("users.role")}</th>
                  <th className="end">{t("users.orders")}</th>
                  <th className="end" title={t("users.noShowsHint")}>
                    {t("users.noShows")}
                  </th>
                  <th>{t("users.since")}</th>
                  <th className="end">{t("users.blocked")}</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name || <span className="muted">{t("app.none")}</span>}</td>
                    <td className="num">
                      <span className="ltr">{u.phone}</span>
                    </td>
                    <td>
                      <Badge tone={u.role === "admin" ? "warn" : u.role === "customer" ? "neutral" : "info"}>{t(`users.roles.${u.role}`)}</Badge>
                    </td>
                    <td className="end num">{num(u._count.orders)}</td>
                    <td className="end">
                      {u.noShows > 0 ? (
                        <span className="row gap-8" style={{ justifyContent: "flex-end" }}>
                          <Badge tone="warn">{num(u.noShows)}</Badge>
                          <Button
                            variant="secondary"
                            disabled={forgive.isPending}
                            onClick={() => {
                              if (window.confirm(t("users.forgiveConfirm", { name: u.name || u.phone }))) forgive.mutate(u);
                            }}
                          >
                            {t("users.forgive")}
                          </Button>
                        </span>
                      ) : (
                        <span className="muted num">{num(0)}</span>
                      )}
                    </td>
                    <td className="num">{date(u.createdAt, true)}</td>
                    <td className="end">
                      <Switch
                        label={`${u.name || u.phone}: ${t("users.blocked")}`}
                        checked={u.blocked}
                        disabled={block.isPending || u.id === me?.id}
                        onChange={() => {
                          if (u.blocked || window.confirm(t("users.blockConfirm", { name: u.name || u.phone }))) block.mutate(u);
                        }}
                      />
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
