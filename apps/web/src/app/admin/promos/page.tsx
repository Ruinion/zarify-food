"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Badge, Button, Dialog, Empty, ErrorBox, Field, Loading, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/lib/toast";
import type { Promo } from "@/lib/types";

export default function PromosPage() {
  const { t, num, loc, dict } = useI18n();
  const qc = useQueryClient();
  const promos = useQuery({ queryKey: ["admin", "promos"], queryFn: () => api<Promo[]>("/admin/promos") });
  const [adding, setAdding] = useState(false);
  const toggle = useMutation({
    mutationFn: (p: Promo) => api(`/admin/promos/${p.code}`, { method: "PATCH", body: { active: !p.active } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "promos"] }),
  });

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("promos.title")}</h1>
        <Button onClick={() => setAdding(true)}>{t("promos.add")}</Button>
      </div>
      {toggle.error && <ErrorBox error={toggle.error} />}
      {promos.error ? (
        <ErrorBox error={promos.error} onRetry={() => promos.refetch()} />
      ) : !promos.data ? (
        <Loading />
      ) : !promos.data.length ? (
        <Empty>{t("promos.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("promos.code")}</th>
                <th>{t("promos.name")}</th>
                <th>{t("promos.kind")}</th>
                <th>{t("promos.weekday")}</th>
                <th className="end">{t("promos.active")}</th>
              </tr>
            </thead>
            <tbody>
              {promos.data.map((p) => (
                <tr key={p.code}>
                  <td className="ltr">
                    <strong>{p.code}</strong>
                  </td>
                  <td>{loc(p.title)}</td>
                  <td>
                    {p.kind === "percent" ? (
                      <Badge tone="info">
                        −{num(p.percent)}%{p.maxDiscount > 0 && ` · ≤ ${num(p.maxDiscount / 100)}`}
                      </Badge>
                    ) : (
                      <Badge tone="good">{t("promos.kinds.free_delivery")}</Badge>
                    )}
                  </td>
                  <td>{p.weekday == null ? <span className="muted">{t("promos.anyDay")}</span> : dict.weekdays[p.weekday]}</td>
                  <td className="end">
                    <Switch label={`${p.code}: ${t("promos.active")}`} checked={p.active} disabled={toggle.isPending} onChange={() => toggle.mutate(p)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <PromoDialog onClose={() => setAdding(false)} />}
    </div>
  );
}

function PromoDialog({ onClose }: { onClose: () => void }) {
  const { t, error, dict } = useI18n();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({
    code: "",
    ru: "",
    en: "",
    uz: "",
    fa: "",
    kind: "percent" as Promo["kind"],
    percent: 10 as number | "",
    maxDiscount: 0 as number | "",
    weekday: "" as number | "",
  });
  const create = useMutation({
    mutationFn: () =>
      api("/admin/promos", {
        body: {
          code: f.code.trim(),
          title: Object.fromEntries(Object.entries({ ru: f.ru, en: f.en, uz: f.uz, fa: f.fa }).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])),
          kind: f.kind,
          percent: f.kind === "percent" ? f.percent || 0 : 0,
          maxDiscount: f.kind === "percent" ? f.maxDiscount || 0 : 0,
          weekday: f.weekday === "" ? null : f.weekday,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "promos"] });
      toast(t("promos.created"));
      onClose();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <Dialog open onClose={onClose} title={t("promos.add")}>
      <form className="form" onSubmit={submit}>
        <Field label={t("promos.code")} hint={t("promos.codeHint")}>
          <input dir="ltr" required pattern="[A-Za-z0-9]{3,20}" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
        </Field>
        <Field label={t("promos.name")}>
          <input required value={f.ru} onChange={(e) => setF({ ...f, ru: e.target.value })} />
        </Field>
        <div className="form-row">
          <Field label={t("promos.nameEn")}>
            <input dir="ltr" value={f.en} onChange={(e) => setF({ ...f, en: e.target.value })} />
          </Field>
          <Field label={t("promos.nameUz")}>
            <input dir="ltr" value={f.uz} onChange={(e) => setF({ ...f, uz: e.target.value })} />
          </Field>
        </div>
        <Field label={t("promos.nameFa")}>
          <input dir="rtl" value={f.fa} onChange={(e) => setF({ ...f, fa: e.target.value })} />
        </Field>
        <div className="form-row">
          <Field label={t("promos.kind")}>
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Promo["kind"] })}>
              <option value="percent">{t("promos.kinds.percent")}</option>
              <option value="free_delivery">{t("promos.kinds.free_delivery")}</option>
            </select>
          </Field>
          <Field label={t("promos.weekday")}>
            <select value={f.weekday} onChange={(e) => setF({ ...f, weekday: e.target.value === "" ? "" : Number(e.target.value) })}>
              <option value="">{t("promos.anyDay")}</option>
              {dict.weekdays.map((d, i) => (
                <option key={i} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {f.kind === "percent" && (
          <div className="form-row">
            <Field label={t("promos.percent")}>
              <input
                type="number"
                dir="ltr"
                min={1}
                max={90}
                required
                value={f.percent}
                onChange={(e) => setF({ ...f, percent: e.target.value === "" ? "" : Math.round(Number(e.target.value)) })}
              />
            </Field>
            <Field label={t("promos.maxDiscount")} hint={t("promos.maxDiscountHint")}>
              <MoneyInput value={f.maxDiscount} onChange={(v) => setF({ ...f, maxDiscount: v })} />
            </Field>
          </div>
        )}
        {create.error && <p className="form-error">{error(create.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={create.isPending}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
