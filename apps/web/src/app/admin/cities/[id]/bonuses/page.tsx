"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@zarify/icons/web";
import type { CurrencyCode, LocalizedText } from "@zarify/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Loading, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/lib/toast";
import type { BonusRule } from "@/lib/types";

interface CityBonuses {
  city: { id: string; name: LocalizedText; currency: CurrencyCode; timezone: string };
  bonuses: BonusRule[];
}

/** Days in the order people read a week: Monday first (0 = Sunday, as the API counts). */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const HOURS = [1, 2, 3, 4, 6, 12, 24];
/** Weather bonuses that ended, still listed for reference. */
const PAST_SHOWN = 5;

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * A city's courier bonuses: extra pay per delivery for Shaeen Adolt couriers during peak hours (every week) or bad
 * weather (switched on by hand, for some hours). A bonus is fixed when the courier takes the order.
 */
export default function BonusesPage() {
  const { id } = useParams<{ id: string }>();
  const { t, loc } = useI18n();
  const key = ["admin", "bonuses", id];
  const q = useQuery({ queryKey: key, queryFn: () => api<CityBonuses>(`/admin/cities/${id}/bonuses`), refetchInterval: 60_000 });

  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Loading />;
  const { city, bonuses } = q.data;
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="small">
            <Link href="/admin/cities" className="with-icon">
              <Icon name="arrow-left" />
              {t("cities.title")}
            </Link>
          </p>
          <h1>{t("bonuses.title", { city: loc(city.name) })}</h1>
        </div>
      </div>
      <p className="muted" style={{ margin: "-10px 0 0" }}>
        {t("bonuses.hint")}
      </p>
      <div className="grid grid-2">
        <Weather city={city} rules={bonuses.filter((b) => b.kind === "weather")} />
        <Peak city={city} rules={bonuses.filter((b) => b.kind === "peak")} />
      </div>
    </div>
  );
}

function useBonusMutation(cityId: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["admin", "bonuses", cityId] });
}

function Weather({ city, rules }: { city: CityBonuses["city"]; rules: BonusRule[] }) {
  const { t, error, money, num, date } = useI18n();
  const toast = useToast();
  const refresh = useBonusMutation(city.id);
  const [amount, setAmount] = useState<number | "">("");
  const [hours, setHours] = useState<number | "">(3);
  const add = useMutation({
    mutationFn: () => api(`/admin/cities/${city.id}/bonuses`, { body: { kind: "weather", amount, hours: hours || null } }),
    onSuccess: () => {
      refresh();
      setAmount("");
      toast(t("bonuses.weatherOn"));
    },
  });
  const end = useMutation({ mutationFn: (r: BonusRule) => api(`/admin/bonuses/${r.id}`, { method: "PATCH", body: { end: true } }), onSuccess: refresh });
  const live = rules.filter((r) => r.live);
  const past = rules.filter((r) => !r.live).slice(0, PAST_SHOWN);
  function submit(e: FormEvent) {
    e.preventDefault();
    add.mutate();
  }
  return (
    <Card title={t("bonuses.weather")}>
      <p className="muted small" style={{ marginTop: 0 }}>
        {t("bonuses.weatherHint")}
      </p>
      {live.length > 0 && (
        <ul className="list-plain stack" style={{ gap: 8, marginBottom: 12 }}>
          {live.map((r) => (
            <li key={r.id} className="row gap-8 wrap">
              <Badge tone="info">{t("bonuses.live")}</Badge>
              <strong className="num">+{money(r.amount, city.currency)}</strong>
              <span className="grow small muted">{r.endsAt ? t("bonuses.until", { time: date(r.endsAt) }) : t("bonuses.untilOff")}</span>
              <Button variant="secondary" busy={end.isPending && end.variables?.id === r.id} onClick={() => end.mutate(r)}>
                {t("bonuses.end")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label={`${t("bonuses.amount")}, ${city.currency}`} hint={t("bonuses.amountHint")}>
            <MoneyInput required value={amount} onChange={setAmount} />
          </Field>
          <Field label={t("bonuses.for")}>
            <select value={hours} onChange={(e) => setHours(e.target.value ? Number(e.target.value) : "")}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {t("bonuses.hours", { n: num(h) })}
                </option>
              ))}
              <option value="">{t("bonuses.untilOff")}</option>
            </select>
          </Field>
        </div>
        {add.error && <p className="form-error">{error(add.error)}</p>}
        <div>
          <Button type="submit" busy={add.isPending} disabled={!amount}>
            <Icon name="cloud-rain" /> {t("bonuses.weatherStart")}
          </Button>
        </div>
      </form>
      {end.error && <p className="form-error">{error(end.error)}</p>}
      {past.length > 0 && (
        <>
          <h3 className="small">{t("bonuses.past")}</h3>
          <ul className="list-plain small muted">
            {past.map((r) => (
              <li key={r.id}>
                +{money(r.amount, city.currency)} · {r.startsAt ? date(r.startsAt, true) : ""}
                {r.endsAt ? ` – ${date(r.endsAt)}` : ""}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Peak({ city, rules }: { city: CityBonuses["city"]; rules: BonusRule[] }) {
  const { t, error, money, dict } = useI18n();
  const toast = useToast();
  const refresh = useBonusMutation(city.id);
  const [f, setF] = useState({ days: [1, 2, 3, 4, 5] as number[], from: "12:00", to: "14:00", amount: "" as number | "" });
  const add = useMutation({
    mutationFn: () => api(`/admin/cities/${city.id}/bonuses`, { body: { kind: "peak", amount: f.amount, weekdays: f.days, fromMin: toMinutes(f.from), toMin: toMinutes(f.to) || 1440 } }),
    onSuccess: () => {
      refresh();
      toast(t("app.saved"));
    },
  });
  const patch = useMutation({ mutationFn: ({ r, body }: { r: BonusRule; body: Record<string, unknown> }) => api(`/admin/bonuses/${r.id}`, { method: "PATCH", body }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (r: BonusRule) => api(`/admin/bonuses/${r.id}`, { method: "DELETE" }), onSuccess: refresh });
  const days = (list: number[]) => (list.length === 7 ? t("bonuses.everyDay") : WEEK.filter((d) => list.includes(d)).map((d) => dict.weekdays[d]).join(", "));
  function submit(e: FormEvent) {
    e.preventDefault();
    add.mutate();
  }
  const toggleDay = (d: number) => setF((x) => ({ ...x, days: x.days.includes(d) ? x.days.filter((y) => y !== d) : [...x.days, d] }));
  return (
    <Card title={t("bonuses.peak")}>
      <p className="muted small" style={{ marginTop: 0 }}>
        {t("bonuses.peakHint", { tz: city.timezone })}
      </p>
      {rules.length ? (
        <div className="table-wrap" style={{ marginBottom: 12 }}>
          <table>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="row gap-8 wrap">
                      <span className="num ltr">
                        {r.from}–{r.to}
                      </span>
                      {r.live && <Badge tone="info">{t("bonuses.live")}</Badge>}
                    </span>
                    <div className="small muted">{days(r.weekdays)}</div>
                  </td>
                  <td className="end num">+{money(r.amount, city.currency)}</td>
                  <td className="end">
                    <span className="row gap-8" style={{ justifyContent: "flex-end" }}>
                      <Switch label={`${r.from}–${r.to}: ${t("bonuses.on")}`} checked={r.active} disabled={patch.isPending} onChange={(v) => patch.mutate({ r, body: { active: v } })} />
                      <Button variant="ghost" busy={remove.isPending && remove.variables?.id === r.id} onClick={() => remove.mutate(r)} aria-label={t("bonuses.delete")} title={t("bonuses.delete")}>
                        <Icon name="trash" />
                      </Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{t("bonuses.noPeak")}</Empty>
      )}
      {(patch.error || remove.error) && <p className="form-error">{error(patch.error ?? remove.error)}</p>}
      <form className="form" onSubmit={submit}>
        <h3 className="small" style={{ margin: 0 }}>
          {t("bonuses.addPeak")}
        </h3>
        <fieldset className="fieldset">
          <legend>{t("bonuses.days")}</legend>
          <div className="bonus-days">
            {WEEK.map((d) => (
              <label key={d}>
                <input type="checkbox" checked={f.days.includes(d)} onChange={() => toggleDay(d)} />
                {dict.weekdays[d]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="form-row">
          <Field label={t("bonuses.from")}>
            <input type="time" required step={300} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          </Field>
          <Field label={t("bonuses.to")} hint={t("bonuses.toHint")}>
            <input type="time" required step={300} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          </Field>
          <Field label={`${t("bonuses.amount")}, ${city.currency}`}>
            <MoneyInput required value={f.amount} onChange={(v) => setF({ ...f, amount: v })} />
          </Field>
        </div>
        {add.error && <p className="form-error">{error(add.error)}</p>}
        <div>
          <Button type="submit" busy={add.isPending} disabled={!f.amount || !f.days.length || f.from === f.to}>
            {t("bonuses.addPeak")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
