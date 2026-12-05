"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { OSM_TILES } from "@zarify/shared";
import type { MapProps, Pt } from "./osm-map";

const TILE_URL = process.env.NEXT_PUBLIC_TILE_URL || OSM_TILES.url;
const close = (a: Pt, b: Pt) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;
/** Text for a tooltip, never HTML: names and streets are typed by users. */
const text = (s: string) => {
  const el = document.createElement("span");
  el.textContent = s;
  return el;
};

export default function OsmMapInner({ center, zoom = 13, markers = [], lines = [], polygons = [], edit, focus, height = 480 }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const editLayer = useRef<L.LayerGroup | null>(null);
  const editRef = useRef(edit);
  editRef.current = edit;

  useEffect(() => {
    const m = L.map(box.current!, { attributionControl: false }).setView([center.lat, center.lng], zoom);
    L.tileLayer(TILE_URL, { maxZoom: OSM_TILES.maxZoom }).addTo(m);
    L.control.attribution({ prefix: '<a href="https://leafletjs.com">Leaflet</a>' }).addAttribution(OSM_TILES.attribution).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    editLayer.current = L.layerGroup().addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => {
      const ed = editRef.current;
      if (ed) ed.onChange([...ed.points, { lat: round(e.latlng.lat), lng: round(e.latlng.lng) }]);
    });
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current!);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const centerKey = `${center.lat},${center.lng}`;
  const last = useRef(centerKey);
  useEffect(() => {
    if (!map.current || last.current === centerKey) return;
    last.current = centerKey;
    map.current.setView([center.lat, center.lng], zoom);
  }, [centerKey, center.lat, center.lng, zoom]);

  useEffect(() => {
    if (focus && map.current) map.current.flyTo([focus.lat, focus.lng], Math.max(map.current.getZoom(), 15), { duration: 0.6 });
  }, [focus]);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const p of polygons) {
      if (p.points.length < 3) continue;
      const poly = L.polygon(p.points.map((x) => [x.lat, x.lng] as [number, number]), { color: p.color ?? "#0E7490", weight: 2, fillOpacity: p.muted ? 0.05 : 0.15, dashArray: p.muted ? "4 6" : undefined, interactive: !!p.label });
      if (p.label) poly.bindTooltip(text(p.label), { sticky: true });
      poly.addTo(g);
    }
    for (const l of lines) {
      L.polyline(l.points.map((x) => [x.lat, x.lng] as [number, number]), { color: l.color ?? "#0E7490", weight: 3, opacity: 0.7, dashArray: "6 6", interactive: false }).addTo(g);
    }
    for (const mk of markers) {
      const icon = L.divIcon({ className: `zf-marker${mk.faded ? " faded" : ""}${mk.ring ? ` ring-${mk.ring}` : ""}`, html: `<span>${mk.emoji}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
      const marker = L.marker([mk.lat, mk.lng], { icon, keyboard: false, zIndexOffset: mk.z ?? 0 }).addTo(g);
      if (mk.label) marker.bindTooltip(text(mk.label), { direction: "top", offset: [0, -14] });
      if (mk.onClick) marker.on("click", mk.onClick);
    }
  }, [markers, lines, polygons]);

  // The polygon being drawn: click the map to add a corner, drag a corner to move it, click a corner to remove it.
  const editKey = edit ? edit.points.map((p) => `${p.lat},${p.lng}`).join(";") : "";
  useEffect(() => {
    const g = editLayer.current;
    if (!g) return;
    g.clearLayers();
    const ed = editRef.current;
    if (!ed) return;
    const pts = ed.points.map((p) => [p.lat, p.lng] as [number, number]);
    if (pts.length >= 2) L.polygon(pts, { color: "#D97706", weight: 2, fillOpacity: 0.2, interactive: false }).addTo(g);
    ed.points.forEach((p, i) => {
      const v = L.marker([p.lat, p.lng], { draggable: true, icon: L.divIcon({ className: "zf-vertex", iconSize: [14, 14], iconAnchor: [7, 7] }), keyboard: false }).addTo(g);
      v.on("dragend", () => {
        const at = v.getLatLng();
        const cur = editRef.current!;
        cur.onChange(cur.points.map((x, j) => (j === i ? { lat: round(at.lat), lng: round(at.lng) } : x)));
      });
      v.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        const cur = editRef.current!;
        if (!close(cur.points[i]!, p)) return;
        cur.onChange(cur.points.filter((_, j) => j !== i));
      });
    });
  }, [editKey, !!edit]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} dir="ltr" className={`osm-map${edit ? " editing" : ""}`} style={{ height }} />;
}

const round = (x: number) => Math.round(x * 1e6) / 1e6;
