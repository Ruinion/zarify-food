"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Icon } from "@zarify/icons/web";
import { CURRENCIES, type CurrencyCode, type MapProviderId } from "@zarify/shared";
import { EMPTY_TARIFF, TariffFields, tariffFromDraft, type TariffDraft } from "@/components/tariff-fields";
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
                    <div className="muted small" title={t("cities.mapProvider")}>
                      <Icon name="map-trifold" /> {t(`cities.providers.${c.mapProvider}`)}
                      {c.map.provider !== c.mapProvider && ` · ${t("cities.providerNoKeys")}`}
                    </div>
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
                    <div className="muted">
                      {c.newCustomerCashMax > 0 ? t("cities.cashNewShort", { amount: money(c.newCustomerCashMax, c.currency) }) : t("cities.cashNoLimit")}
                      {" · "}
                      {c.noShowsToBlockCash > 0 ? t("cities.cashBlockShort", { n: c.noShowsToBlockCash }) : t("cities.cashNeverBlock")}
                    </div>
                  </td>
                  <td className="end num">{num(c._count.stores)}</td>
                  <td className="end">
                    <Switch label={`${loc(c.name)}: ${t("cities.active")}`} checked={c.active} disabled={toggle.isPending} onChange={() => toggle.mutate(c)} />
                  </td>
                  <td className="end">
                    <span className="row gap-8" style={{ justifyContent: "flex-end" }}>
                      <Link className="btn btn-secondary" href={`/admin/cities/${c.id}/zones`}>
                        {t("zones.short")}
                      </Link>
                      <Link className="btn btn-secondary" href={`/admin/cities/${c.id}/bonuses`}>
                        {t("bonuses.short")}
                      </Link>
                      <Button variant="secondary" onClick={() => setEditing(c)}>
                        {t("app.edit")}
                      </Button>
                    </span>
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
  const { t, error, money } = useI18n();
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
    mapProvider: city?.mapProvider ?? ("osm" as MapProviderId),
  });
  const providers = useQuery({ queryKey: ["admin", "map-providers"], queryFn: () => api<{ id: MapProviderId; maps: boolean; lookup: boolean }[]>("/admin/map-providers") });
  const [tf, setTf] = useState<TariffDraft>(
    city?.tariff ?? EMPTY_TARIFF,
  );
  const [cash, setCash] = useState({ newCustomerCashMax: city?.newCustomerCashMax ?? 0, noShowsToBlockCash: String(city?.noShowsToBlockCash ?? 2), courierCashLimit: (city?.courierCashLimit ?? "") as number | "" });
  const [maxKm, setMaxKm] = useState(String(city?.maxDeliveryKm ?? 15));
  const save = useMutation({
    mutationFn: () => {
      const body = { name: fromDraft(name), currency: f.currency, timezone: f.timezone.trim(), phoneCode: f.phoneCode.trim(), lat: Number(f.lat), lng: Number(f.lng),
        mapProvider: f.mapProvider, tariff: tariffFromDraft(tf), maxDeliveryKm: Number(maxKm),
        newCustomerCashMax: cash.newCustomerCashMax, noShowsToBlockCash: Number(cash.noShowsToBlockCash) || 0, courierCashLimit: cash.courierCashLimit || null };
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
        <Field label={t("cities.mapProvider")} hint={t("cities.mapProviderHint")}>
          <select value={f.mapProvider} onChange={(e) => setF({ ...f, mapProvider: e.target.value as MapProviderId })}>
            {(providers.data ?? [{ id: f.mapProvider, maps: true, lookup: true }]).map((p) => (
              <option key={p.id} value={p.id}>
                {t(`cities.providers.${p.id}`)}
                {!p.maps ? ` · ${t("cities.providerNoKeys")}` : !p.lookup ? ` · ${t("cities.providerNoGeocoder")}` : ""}
              </option>
            ))}
          </select>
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
          <TariffFields value={tf} onChange={setTf} />
          <Field label={t("cities.maxKm")} hint={t("cities.maxKmHint")}>
            <input type="number" dir="ltr" min={1} max={200} step={1} required inputMode="numeric" value={maxKm} onChange={(e) => setMaxKm(e.target.value)} />
          </Field>
        </fieldset>
        <fieldset className="fieldset">
          <legend>{t("cities.cash")}</legend>
          <p className="muted small" style={{ margin: "0 0 8px" }}>
            {t("cities.cashHint")}
          </p>
          <div className="form-row">
            <Field label={`${t("cities.cashNewMax")} · ${f.currency}`} hint={t("cities.cashNewMaxHint")}>
              <MoneyInput value={cash.newCustomerCashMax} onChange={(v) => setCash({ ...cash, newCustomerCashMax: v === "" ? 0 : v })} />
            </Field>
            <Field label={t("cities.cashBlockAfter")} hint={t("cities.cashBlockAfterHint")}>
              <input type="number" min={0} max={20} inputMode="numeric" value={cash.noShowsToBlockCash} onChange={(e) => setCash({ ...cash, noShowsToBlockCash: e.target.value })} />
            </Field>
          </div>
          <Field label={`${t("cities.courierCash")} · ${f.currency}`} hint={t("cities.courierCashHint", { amount: money(CURRENCIES[f.currency].courierCashLimit, f.currency) })}>
            <MoneyInput value={cash.courierCashLimit} onChange={(v) => setCash({ ...cash, courierCashLimit: v })} />
          </Field>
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
