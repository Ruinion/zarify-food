"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { CURRENCIES, type CurrencyCode, type Tariff } from "@zarify/shared";
import { emptyDraft, fromDraft, LocalizedFields, toDraft } from "@/components/localized";
import { Badge, Button, Dialog, Empty, ErrorBox, Field, Loading, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCities } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { City } from "@/lib/types";

export default function CitiesPage() {
  const { t, num, loc, money } = useI18n();
  const qc = useQueryClient();
  const cities = useCities();
  const [editing, setEditing] = useState<City | "new" | null>(null);
  const toggle = useMutation({
    mutationFn: (c: City) => api(`/admin/cities/${c.id}`, { method: "PATCH", body: { active: !c.active } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "cities"] }),
  });

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("cities.title")}</h1>
        <Button onClick={() => setEditing("new")}>{t("cities.add")}</Button>
      </div>
      {toggle.error && <ErrorBox error={toggle.error} />}
      {cities.error ? (
        <ErrorBox error={cities.error} onRetry={() => cities.refetch()} />
      ) : !cities.data ? (
        <Loading />
      ) : !cities.data.length ? (
        <Empty>{t("cities.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("cities.name")}</th>
                <th>{t("cities.currency")}</th>
                <th>{t("cities.timezone")}</th>
                <th>{t("cities.phoneCode")}</th>
                <th>{t("cities.tariff")}</th>
                <th className="end">{t("cities.stores")}</th>
                <th className="end">{t("cities.active")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cities.data.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{loc(c.name)}</strong>
                    <div className="small muted">
                      <span className="ltr">{c.id}</span>
                    </div>
                  </td>
                  <td>
                    <Badge tone="info">{c.currency}</Badge>
                  </td>
                  <td>
                    <span className="ltr">{c.timezone}</span>
                  </td>
                  <td className="num">
                    <span className="ltr">{c.phoneCode}</span>
                  </td>
                  <td className="small">
                    {c.tariff ? (
                      <>
                        {t("cities.tariffShort", { base: money(c.tariff.baseDeliveryFee, c.currency), km: num(c.tariff.includedKm), perKm: money(c.tariff.perKmFee, c.currency) })}
                        <div className="muted">
                          {c.tariff.freeDeliveryFrom > 0 ? t("cities.freeFromShort", { amount: money(c.tariff.freeDeliveryFrom, c.currency) }) : t("cities.neverFree")}
                          {" · "}
                          {t("cities.serviceShort", { amount: money(c.tariff.serviceFee, c.currency) })}
                        </div>
                        <div className="muted">
                          {t("cities.courierShort", { base: money(c.tariff.courierBasePay ?? 0, c.currency), perKm: money(c.tariff.courierPerKm ?? 0, c.currency) })}
                        </div>
                      </>
                    ) : (
                      <Badge tone="warn">{t("cities.noTariff")}</Badge>
                    )}
                  </td>
                  <td className="end num">{num(c._count.stores)}</td>
                  <td className="end">
                    <Switch label={`${loc(c.name)}: ${t("cities.active")}`} checked={c.active} disabled={toggle.isPending} onChange={() => toggle.mutate(c)} />
                  </td>
                  <td className="end">
                    <Button variant="secondary" onClick={() => setEditing(c)}>
                      {t("app.edit")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">{t("cities.hint")}</p>
      {editing && <CityDialog city={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CityDialog({ city, onClose }: { city: City | null; onClose: () => void }) {
  const { t, error } = useI18n();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(city ? toDraft(city.name) : emptyDraft());
  const [f, setF] = useState({
    id: city?.id ?? "",
    currency: city?.currency ?? ("UZS" as CurrencyCode),
    timezone: city?.timezone ?? "Asia/Tashkent",
    phoneCode: city?.phoneCode ?? "+998",
    lat: city ? String(city.lat) : "",
    lng: city ? String(city.lng) : "",
  });
  type Draft = { [K in keyof Tariff]: number | "" };
  const [tf, setTf] = useState<Draft>(
    city?.tariff ?? { baseDeliveryFee: "", includedKm: 1.5, perKmFee: "", freeDeliveryFrom: 0, serviceFee: 0, courierBasePay: "", courierPerKm: 0 },
  );
  const n = (v: number | "") => (v === "" ? 0 : v);
  const save = useMutation({
    mutationFn: () => {
      const body = { name: fromDraft(name), currency: f.currency, timezone: f.timezone.trim(), phoneCode: f.phoneCode.trim(), lat: Number(f.lat), lng: Number(f.lng),
        tariff: { baseDeliveryFee: n(tf.baseDeliveryFee), includedKm: n(tf.includedKm), perKmFee: n(tf.perKmFee), freeDeliveryFrom: n(tf.freeDeliveryFrom), serviceFee: n(tf.serviceFee), courierBasePay: n(tf.courierBasePay), courierPerKm: n(tf.courierPerKm) } };
      return city ? api(`/admin/cities/${city.id}`, { method: "PATCH", body }) : api("/admin/cities", { body: { ...body, id: f.id.trim() } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "cities"] });
      toast(t("app.saved"));
      onClose();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <Dialog open onClose={onClose} className="wide" title={city ? t("cities.edit") : t("cities.add")}>
      <form className="form" onSubmit={submit}>
        <LocalizedFields values={{ name }} onChange={(_, v) => setName(v)} fields={[{ key: "name", label: t("cities.name"), required: true }]} />
        {!city && (
          <Field label={t("cities.id")} hint={t("cities.idHint")}>
            <input dir="ltr" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value.toLowerCase() })} />
          </Field>
        )}
        <div className="form-row">
          <Field label={t("cities.currency")} hint={city ? t("cities.currencyHint") : undefined}>
            <select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value as CurrencyCode })}>
              {Object.keys(CURRENCIES).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("cities.phoneCode")}>
            <input dir="ltr" required pattern="\+\d{1,4}" value={f.phoneCode} onChange={(e) => setF({ ...f, phoneCode: e.target.value })} />
          </Field>
        </div>
        <Field label={t("cities.timezone")} hint={t("cities.timezoneHint")}>
          <input dir="ltr" required value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })} />
        </Field>
        <div className="form-row">
          <Field label={t("cities.lat")}>
            <input dir="ltr" required inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} />
          </Field>
          <Field label={t("cities.lng")}>
            <input dir="ltr" required inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} />
          </Field>
        </div>
        <fieldset className="fieldset">
          <legend>
            {t("cities.tariff")} · {f.currency}
          </legend>
          <p className="muted small" style={{ margin: "0 0 8px" }}>
            {t("cities.tariffHint")}
          </p>
          <div className="form-row">
            <Field label={t("cities.baseFee")}>
              <MoneyInput required value={tf.baseDeliveryFee} onChange={(v) => setTf({ ...tf, baseDeliveryFee: v })} />
            </Field>
            <Field label={t("cities.includedKm")}>
              <input
                type="number"
                dir="ltr"
                min={0}
                max={50}
                step={0.1}
                required
                value={tf.includedKm}
                onChange={(e) => setTf({ ...tf, includedKm: e.target.value === "" ? "" : Number(e.target.value) })}
              />
            </Field>
          </div>
          <div className="form-row">
            <Field label={t("cities.perKm")}>
              <MoneyInput required value={tf.perKmFee} onChange={(v) => setTf({ ...tf, perKmFee: v })} />
            </Field>
            <Field label={t("cities.serviceFee")} hint={t("cities.serviceFeeHint")}>
              <MoneyInput value={tf.serviceFee} onChange={(v) => setTf({ ...tf, serviceFee: v })} />
            </Field>
          </div>
          <Field label={t("cities.freeFrom")} hint={t("cities.freeFromHint")}>
            <MoneyInput value={tf.freeDeliveryFrom} onChange={(v) => setTf({ ...tf, freeDeliveryFrom: v })} />
          </Field>
          <div className="form-row">
            <Field label={t("cities.courierBasePay")} hint={t("cities.courierPayHint")}>
              <MoneyInput required value={tf.courierBasePay} onChange={(v) => setTf({ ...tf, courierBasePay: v })} />
            </Field>
            <Field label={t("cities.courierPerKm")}>
              <MoneyInput value={tf.courierPerKm} onChange={(v) => setTf({ ...tf, courierPerKm: v })} />
            </Field>
          </div>
        </fieldset>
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
