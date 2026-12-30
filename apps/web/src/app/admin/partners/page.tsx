"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Badge, Button, Dialog, Empty, ErrorBox, Field, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { usePartners } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { Partner } from "@/lib/types";

export default function PartnersPage() {
  const { t, num } = useI18n();
  const partners = usePartners();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Partner | "new" | null>(null);
  const needle = q.trim().toLowerCase();
  const rows = (partners.data ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.stores.some((s) => s.name.toLowerCase().includes(needle) || s.slug.includes(needle)));

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("partners.title")}</h1>
        <Button onClick={() => setEditing("new")}>{t("partners.add")}</Button>
      </div>
      <div className="filters">
        <input type="search" aria-label={t("app.search")} placeholder={t("partners.searchHint")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {partners.error ? (
        <ErrorBox error={partners.error} onRetry={() => partners.refetch()} />
      ) : !partners.data ? (
        <Loading />
      ) : !rows.length ? (
        <Empty>{t("partners.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("partners.name")}</th>
                <th>{t("partners.type")}</th>
                <th className="end">{t("partners.commission")}</th>
                <th>{t("partners.venues")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>
                    <Badge tone="info">{t(`stores.type.${p.type}`)}</Badge>
                  </td>
                  <td className="end num">{num(p.commissionPercent)}%</td>
                  <td>
                    {p.stores.length ? (
                      <div className="row wrap gap-8">
                        {p.stores.map((s) => (
                          <Link key={s.id} href={`/admin/stores/${s.id}`}>
                            {s.name}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">{t("partners.noVenues")}</span>
                    )}
                  </td>
                  <td className="end">
                    <Button variant="secondary" onClick={() => setEditing(p)}>
                      {t("app.edit")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">{t("partners.hint")}</p>
      {editing && <PartnerDialog partner={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PartnerDialog({ partner, onClose }: { partner: Partner | null; onClose: () => void }) {
  const { t, error } = useI18n();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: partner?.name ?? "", type: partner?.type ?? ("restaurant" as Partner["type"]), commission: String(partner?.commissionPercent ?? 15) });
  const save = useMutation({
    mutationFn: () => {
      const body = { name: f.name.trim(), type: f.type, commissionPercent: Number(f.commission) };
      return partner ? api(`/admin/partners/${partner.id}`, { method: "PATCH", body }) : api("/admin/partners", { body });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "partners"] });
      qc.invalidateQueries({ queryKey: ["admin", "stores"] });
      toast(t("app.saved"));
      onClose();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <Dialog open onClose={onClose} title={partner ? t("partners.edit") : t("partners.add")}>
      <form className="form" onSubmit={submit}>
        <Field label={t("partners.name")}>
          <input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div className="form-row">
          <Field label={t("partners.type")}>
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Partner["type"] })}>
              <option value="restaurant">{t("stores.type.restaurant")}</option>
              <option value="shop">{t("stores.type.shop")}</option>
            </select>
          </Field>
          <Field label={t("partners.commission")} hint={partner?.stores.length ? t("partners.commissionHint") : undefined}>
            <input dir="ltr" type="number" required min={0} max={100} step={1} value={f.commission} onChange={(e) => setF({ ...f, commission: e.target.value })} />
          </Field>
        </div>
        {save.error && <p className="form-error">{error(save.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={save.isPending}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
