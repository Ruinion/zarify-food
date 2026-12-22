"use client";

import { Icon } from "@zarify/icons/web";
import { DEFAULT_MAP_CONFIG, pollMs, type OrderStatus } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CityMap, type MapLine, type MapMarker, type Pt } from "@/components/city-map";
import { Empty, ErrorBox, Loading, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import type { RoutePoints } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { useCities } from "@/lib/queries";

interface LiveMap {
  city: { id: string; lat: number; lng: number };
  couriers: { userId: string; kind: "platform" | "store"; lat: number; lng: number; locationAt: string | null; user: { name: string; phone: string }; store: { name: string } | null; orderNumber: number | null }[];
  stores: { id: string; name: string; lat: number; lng: number; isOpen: boolean }[];
  orders: { id: string; number: number; status: OrderStatus; storeId: string; courierId: string | null; createdAt: string; address: { street: string; lat: number; lng: number } | null; route: RoutePoints | null }[];
}

const STALE_MS = 10 * 60_000;

/** Live map of a city: online couriers, venues and delivery orders in progress. Refreshes every 10 seconds. */
export default function MapPage() {
  const { t, loc, num, date } = useI18n();
  const cities = useCities();
  const [picked, setPicked] = useState("");
  // By default the busiest live city.
  const cityId = picked || [...(cities.data ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || b._count.stores - a._count.stores)[0]?.id || "";
  const [focus, setFocus] = useState<Pt | null>(null);
  const q = useQuery({
    queryKey: ["admin", "map", cityId],
    queryFn: () => api<LiveMap>(`/admin/map?city=${cityId}`),
    enabled: !!cityId,
    refetchInterval: () => pollMs(10_000),
  });
  const d = q.data;
  const config = cities.data?.find((c) => c.id === cityId)?.map ?? DEFAULT_MAP_CONFIG;
  const now = Date.now();
  const stale = (at: string | null) => !at || now - new Date(at).getTime() > STALE_MS;

  const layers = useMemo(() => {
    if (!d) return { markers: [], lines: [] };
    const stores = new Map(d.stores.map((s) => [s.id, s]));
    const markers: MapMarker[] = [
      ...d.stores.map((s) => ({ id: `s${s.id}`, lat: s.lat, lng: s.lng, icon: "fork-knife" as const, label: s.isOpen ? s.name : `${s.name} · ${t("map.closed")}`, faded: !s.isOpen })),
      ...d.orders.flatMap((o) =>
        o.address ? [{ id: `o${o.id}`, lat: o.address.lat, lng: o.address.lng, icon: "house" as const, label: `№${o.number} · ${o.address.street}`, ring: o.courierId ? undefined : ("bad" as const), z: 100 }] : [],
      ),
      ...d.couriers.map((c) => ({
        id: `c${c.userId}`,
        lat: c.lat,
        lng: c.lng,
        icon: "moped" as const,
        label: `${c.user.name || c.user.phone}${c.orderNumber ? ` · №${c.orderNumber}` : ` · ${t("map.free")}`}`,
        ring: c.orderNumber ? ("warn" as const) : ("good" as const),
        faded: stale(c.locationAt),
        z: 200,
      })),
    ];
    const lines = d.orders.flatMap((o): MapLine[] => {
      const s = stores.get(o.storeId);
      const color = o.courierId ? "#0E7490" : "#DC2626";
      // The road route when the router found one, else a straight dashed line.
      if (o.route && o.route.length > 1) return [{ id: o.id, points: o.route.map(([lat, lng]) => ({ lat, lng })), color, road: true }];
      return s && o.address ? [{ id: o.id, points: [s, o.address], color }] : [];
    });
    return { markers, lines };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, t]);

  const waiting = d?.orders.filter((o) => !o.courierId) ?? [];
  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("map.title")}</h1>
        <select aria-label={t("map.city")} value={cityId} onChange={(e) => setPicked(e.target.value)}>
          {cities.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {loc(c.name)}
            </option>
          ))}
        </select>
      </div>
      {cities.error || q.error ? (
        <ErrorBox error={cities.error ?? q.error} onRetry={() => q.refetch()} />
      ) : cities.data && !cities.data.length ? (
        <Empty>
          {t("cities.empty")} · <Link href="/admin/cities">{t("cities.add")}</Link>
        </Empty>
      ) : !d ? (
        <Loading />
      ) : (
        <div className="map-layout">
          <CityMap key={d.city.id} config={config} center={d.city} zoom={13} markers={layers.markers} lines={layers.lines} focus={focus} height="72vh" />
          <aside className="map-side">
            <section className="card pad">
              <h2>
                {t("map.couriers")} <span className="muted num">{num(d.couriers.length)}</span>
              </h2>
              {d.couriers.length ? (
                <ul>
                  {d.couriers.map((c) => (
                    <li key={c.userId}>
                      <button type="button" onClick={() => setFocus({ lat: c.lat, lng: c.lng })}>
                        <span className={`status-dot ${c.orderNumber ? "warn" : "good"}`} aria-hidden />
                        <span className="grow">
                          {c.user.name || <span className="ltr">{c.user.phone}</span>}
                          <span className="small muted" style={{ display: "block" }}>
                            {c.orderNumber ? t("map.onOrder", { n: num(c.orderNumber) }) : t("map.free")}
                            {c.store ? ` · ${c.store.name}` : ""}
                            {stale(c.locationAt) ? ` · ${t("map.stale")}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>{t("map.noCouriers")}</Empty>
              )}
            </section>
            <section className="card pad">
              <h2>
                {t("map.waiting")} <span className="muted num">{num(waiting.length)}</span>
              </h2>
              {waiting.length ? (
                <ul>
                  {waiting.map((o) => (
                    <li key={o.id}>
                      <button type="button" onClick={() => o.address && setFocus({ lat: o.address.lat, lng: o.address.lng })}>
                        <span className="num">№{num(o.number)}</span>
                        <span className="grow small muted">{date(o.createdAt)}</span>
                        <StatusBadge status={o.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">{t("map.noneWaiting")}</p>
              )}
              <p className="small" style={{ marginTop: 8 }}>
                <Link href="/admin/orders">{t("map.allOrders", { n: num(d.orders.length) })}</Link>
              </p>
            </section>
            <ul className="legend muted small">
              <li>
                <Icon name="moped" /> {t("map.legend.couriers")}
              </li>
              <li>
                <Icon name="house" /> {t("map.legend.orders")}
              </li>
              <li>{t("map.legend.refresh")}</li>
            </ul>
          </aside>
        </div>
      )}
    </div>
  );
}
