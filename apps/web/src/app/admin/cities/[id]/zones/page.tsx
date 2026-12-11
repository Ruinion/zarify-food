"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@zarify/icons/web";
import type { LocalizedText, Tariff } from "@zarify/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { emptyDraft, fromDraft, LocalizedFields, toDraft } from "@/components/localized";
import { CityMap, type Pt } from "@/components/city-map";
import { EMPTY_TARIFF, TariffFields, tariffFromDraft, type TariffDraft } from "@/components/tariff-fields";
import { Badge, Button, Empty, ErrorBox, Loading, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCities } from "@/lib/queries";
import { useToast } from "@/lib/toast";

interface Zone {
  id: string;
  name: LocalizedText;
  polygon: Pt[];
  tariff: Tariff | null;
  active: boolean;
  sort: number;
}

const COLORS = ["#0E7490", "#7C3AED", "#059669", "#DB2777", "#2563EB", "#CA8A04"];

/** A city's delivery zones, drawn on the map. Once one is active, only addresses inside a zone get deliveries. */
export default function ZonesPage() {
  const { id } = useParams<{ id: string }>();
  const { t, loc, money } = useI18n();
  const qc = useQueryClient();
  const cities = useCities();
  const city = cities.data?.find((c) => c.id === id);
  const key = ["admin", "zones", id];
  const zones = useQuery({ queryKey: key, queryFn: () => api<Zone[]>(`/admin/cities/${id}/zones`) });
  const [editing, setEditing] = useState<Zone | "new" | null>(null);
  const [points, setPoints] = useState<Pt[]>([]);
  const stores = useQuery({ queryKey: ["admin", "map", id], queryFn: () => api<{ stores: { id: string; name: string; lat: number; lng: number }[] }>(`/admin/map?city=${id}`) });
  const patch = useMutation({
    mutationFn: ({ zone, body }: { zone: Zone; body: Partial<Omit<Zone, "id">> }) => api(`/admin/zones/${zone.id}`, { method: "PATCH", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const list = zones.data ?? [];
  const move = async (i: number, dir: -1 | 1) => {
    const a = list[i]!;
    const b = list[i + dir]!;
    // Renumber so the order is explicit, then swap the two.
    const order = list.map((z) => z.id);
    [order[i], order[i + dir]] = [b.id, a.id];
    await Promise.all(order.map((zid, sort) => (list.find((z) => z.id === zid)!.sort !== sort ? api(`/admin/zones/${zid}`, { method: "PATCH", body: { sort } }) : null)));
    await qc.invalidateQueries({ queryKey: key });
  };

  const polygons = useMemo(
    () =>
      list
        .filter((z) => editing === null || editing === "new" || z.id !== editing.id)
        .map((z, i) => ({ id: z.id, points: z.polygon, color: COLORS[i % COLORS.length], label: loc(z.name), muted: !z.active })),
    [list, editing, loc],
  );
  const markers = useMemo(() => (stores.data?.stores ?? []).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, icon: "fork-knife" as const, label: s.name, faded: true })), [stores.data]);
  const open = (z: Zone | "new") => {
    setEditing(z);
    setPoints(z === "new" ? [] : z.polygon);
  };

  if (cities.error || zones.error) return <ErrorBox error={cities.error ?? zones.error} onRetry={() => zones.refetch()} />;
  if (!city || !zones.data) return <Loading />;
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="small">
            <Link href="/admin/cities" className="with-icon"><Icon name="arrow-left" />{t("cities.title")}</Link>
          </p>
          <h1>{t("zones.title", { city: loc(city.name) })}</h1>
        </div>
        {!editing && <Button onClick={() => open("new")}>{t("zones.add")}</Button>}
      </div>
      <p className="muted small">{list.some((z) => z.active) ? t("zones.hintActive") : t("zones.hintNone")}</p>
      <div className="map-layout wide-side">
        <CityMap config={city.map} center={city} zoom={12} polygons={polygons} markers={markers} edit={editing ? { points, onChange: setPoints } : undefined} height="72vh" />
        <aside className="map-side">
          {editing ? (
            <ZoneForm key={editing === "new" ? "new" : editing.id} cityId={id} zone={editing === "new" ? null : editing} points={points} onClose={() => setEditing(null)} />
          ) : !list.length ? (
            <Empty>{t("zones.empty")}</Empty>
          ) : (
            <section className="card pad">
              <ul className="zone-list">
                {list.map((z, i) => (
                  <li key={z.id}>
                    <span className="swatch" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="grow">
                      <strong>{loc(z.name)}</strong>
                      <span className="small muted" style={{ display: "block" }}>
                        {z.tariff ? t("zones.ownTariff", { base: money(z.tariff.baseDeliveryFee, city.currency) }) : t("zones.cityTariff")}
                      </span>
                    </span>
                    <Switch label={`${loc(z.name)}: ${t("zones.active")}`} checked={z.active} disabled={patch.isPending} onChange={() => patch.mutate({ zone: z, body: { active: !z.active } })} />
                    <span className="row">
                      <button type="button" className="icon-btn" aria-label={t("zones.up")} disabled={i === 0} onClick={() => void move(i, -1)}>
                        <Icon name="arrow-up" />
                      </button>
                      <button type="button" className="icon-btn" aria-label={t("zones.down")} disabled={i === list.length - 1} onClick={() => void move(i, 1)}>
                        <Icon name="arrow-down" />
                      </button>
                    </span>
                    <Button variant="secondary" onClick={() => open(z)}>
                      {t("app.edit")}
                    </Button>
                  </li>
                ))}
              </ul>
              <p className="muted small" style={{ marginTop: 8 }}>
                {t("zones.orderHint")}
              </p>
            </section>
          )}
          {patch.error && <ErrorBox error={patch.error} />}
        </aside>
      </div>
    </div>
  );
}

function ZoneForm({ cityId, zone, points, onClose }: { cityId: string; zone: Zone | null; points: Pt[]; onClose: () => void }) {
  const { t, error } = useI18n();
  const qc = useQueryClient();
  const toast = useToast();
  const cities = useCities();
  const city = cities.data?.find((c) => c.id === cityId);
  const [name, setName] = useState(zone ? toDraft(zone.name) : emptyDraft());
  const [own, setOwn] = useState(!!zone?.tariff);
  const [tf, setTf] = useState<TariffDraft>(zone?.tariff ?? city?.tariff ?? EMPTY_TARIFF);
  const done = () => {
    qc.invalidateQueries({ queryKey: ["admin", "zones", cityId] });
    toast(t("app.saved"));
    onClose();
  };
  const save = useMutation({
    mutationFn: () => {
      const body = { name: fromDraft(name), polygon: points, tariff: own ? tariffFromDraft(tf) : null };
      return zone ? api(`/admin/zones/${zone.id}`, { method: "PATCH", body }) : api(`/admin/cities/${cityId}/zones`, { body });
    },
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => api(`/admin/zones/${zone!.id}`, { method: "DELETE" }), onSuccess: done });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <section className="card pad">
      <h2>{zone ? t("zones.edit") : t("zones.add")}</h2>
      <p className="small" style={{ margin: "0 0 10px" }}>
        {points.length < 3 ? <Badge tone="warn">{t("zones.drawHint", { n: points.length })}</Badge> : <span className="muted">{t("zones.editHint", { n: points.length })}</span>}
      </p>
      <form className="form" onSubmit={submit}>
        <LocalizedFields values={{ name }} onChange={(_, v) => setName(v)} fields={[{ key: "name", label: t("zones.name"), required: true }]} />
        <label className="check">
          <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /> {t("zones.useOwn")}
        </label>
        {own && (
          <fieldset className="fieldset">
            <legend>
              {t("cities.tariff")} · {city?.currency}
            </legend>
            <TariffFields value={tf} onChange={setTf} />
          </fieldset>
        )}
        {(save.error || remove.error) && <p className="form-error">{error(save.error ?? remove.error)}</p>}
        <div className="dialog-foot">
          {zone && (
            <Button type="button" variant="danger" busy={remove.isPending} onClick={() => window.confirm(t("zones.deleteConfirm")) && remove.mutate()}>
              {t("zones.delete")}
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={save.isPending} disabled={points.length < 3}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </section>
  );
}
