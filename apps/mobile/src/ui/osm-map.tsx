"use dom";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { DOMProps } from "expo/dom";

export type MapPoint = { lat: number; lng: number };
export type MapMarker = MapPoint & { id: string; emoji: string; label?: string };

export type OsmMapProps = {
  center: MapPoint;
  zoom?: number;
  markers?: MapMarker[];
  /** A straight line through these points (e.g. venue → customer). */
  line?: MapPoint[];
  /** Fit the view to the markers whenever their set changes. */
  fit?: boolean;
  /** A fixed pin in the middle: the user moves the map under it. */
  picker?: boolean;
  tileUrl: string;
  attribution: string;
  /** Picker: where the pin points once the map stops moving. */
  onCenter?: (c: MapPoint) => void;
  dom?: DOMProps;
};

const close = (a: MapPoint, b: MapPoint) => Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;

/** An OpenStreetMap map (Leaflet). On phones it runs in a web view; on the web, in the page itself. */
export default function OsmMap({ center, zoom = 16, markers = [], line, fit, picker, tileUrl, attribution, onCenter }: OsmMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const reported = useRef<MapPoint>(center);
  const fitted = useRef("");
  const onCenterRef = useRef(onCenter);
  onCenterRef.current = onCenter;

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false, attributionControl: false }).setView([center.lat, center.lng], zoom);
    L.tileLayer(tileUrl, { maxZoom: 19 }).addTo(m);
    L.control.attribution({ prefix: '<a href="https://leafletjs.com">Leaflet</a>' }).addAttribution(attribution).addTo(m);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on("moveend", () => {
      const c = m.getCenter();
      const p = { lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6 };
      if (close(p, reported.current)) return;
      reported.current = p;
      onCenterRef.current?.(p);
    });
    map.current = m;
    // The box may get its size after mounting (web views, sheets).
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current!);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tileUrl, attribution]);

  // Move when the centre changes from outside (search, "my location"), not when it echoes a drag.
  useEffect(() => {
    if (!map.current || close(center, reported.current)) return;
    reported.current = center;
    map.current.setView([center.lat, center.lng], Math.max(map.current.getZoom(), zoom));
  }, [center.lat, center.lng, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = layer.current;
    if (!g || !map.current) return;
    g.clearLayers();
    if (line && line.length > 1) L.polyline(line.map((p) => [p.lat, p.lng] as [number, number]), { color: "#0E7490", weight: 4, opacity: 0.7, dashArray: "8 8" }).addTo(g);
    for (const mk of markers) {
      const icon = L.divIcon({ className: "zf-marker", html: `<span>${mk.emoji}</span>`, iconSize: [36, 36], iconAnchor: [18, 18] });
      const marker = L.marker([mk.lat, mk.lng], { icon, title: mk.label ?? "", keyboard: false }).addTo(g);
      if (mk.label) {
        // Text, never HTML: streets and names are typed by users.
        const tip = document.createElement("span");
        tip.textContent = mk.label;
        marker.bindTooltip(tip, { direction: "top", offset: [0, -16] });
      }
    }
    const key = markers.map((m) => m.id).join("|");
    if (fit && markers.length > 1 && key !== fitted.current) {
      fitted.current = key;
      map.current.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number])), { padding: [40, 40], maxZoom: 17 });
    }
  }, [markers, line, fit]);

  return (
    <div dir="ltr" style={{ position: "relative", width: "100%", height: "100%" }}>
      <style>{CSS}</style>
      <div ref={box} style={{ position: "absolute", inset: 0 }} />
      {picker ? (
        <div aria-hidden style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -100%)", fontSize: 38, lineHeight: 1, zIndex: 500, pointerEvents: "none", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.35))" }}>
          📍
        </div>
      ) : null}
    </div>
  );
}

const CSS = `
html, body, #root { margin: 0; padding: 0; height: 100%; }
.zf-marker { display: flex; align-items: center; justify-content: center; background: #fff; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,.3); font-size: 20px; }
.leaflet-container { font-family: system-ui, sans-serif; background: #e8e4dc; }
`;
