import L from "leaflet";
import type { MapClientConfig } from "@zarify/shared";
import { iconElement } from "@zarify/icons/dom";
import { injectStyle } from "./style";
import { round6, samePoint, type EngineOptions, type MapEngine, type MapLayers, type Pt, type ZoomLabels } from "./types";

/** Text for a tooltip, never HTML. */
const text = (s: string) => {
  const el = document.createElement("span");
  el.textContent = s;
  return el;
};

/** Leaflet with raster tiles (OpenStreetMap or any {z}/{x}/{y} tile server). */
export function createLeafletEngine(el: HTMLElement, cfg: MapClientConfig, opts: EngineOptions): MapEngine {
  injectStyle();
  const m = L.map(el, { zoomControl: false, attributionControl: false }).setView([opts.center.lat, opts.center.lng], opts.zoom);
  L.tileLayer(cfg.tiles.url, { maxZoom: cfg.tiles.maxZoom }).addTo(m);
  L.control.attribution({ prefix: '<a href="https://leafletjs.com">Leaflet</a>' }).addAttribution(cfg.tiles.attribution).addTo(m);
  const zoomButtons = L.control.zoom({ position: opts.zoomControl ?? "bottomright" }).addTo(m) as unknown as { _zoomInButton: HTMLElement; _zoomOutButton: HTMLElement };
  const setLabels = (labels: ZoomLabels) => {
    for (const [button, text] of [[zoomButtons._zoomInButton, labels.zoomIn], [zoomButtons._zoomOutButton, labels.zoomOut]] as const) {
      button.title = text;
      button.setAttribute("aria-label", text);
    }
  };
  if (opts.labels) setLabels(opts.labels);
  const layer = L.layerGroup().addTo(m);
  const editLayer = L.layerGroup().addTo(m);
  let edit: { points: Pt[]; onChange?: (p: Pt[]) => void } | null = null;
  let moveCb: ((c: Pt) => void) | null = null;
  let clickCb: ((at: Pt) => void) | null = null;

  m.on("moveend", () => {
    const c = m.getCenter();
    moveCb?.({ lat: round6(c.lat), lng: round6(c.lng) });
  });
  m.on("click", (e: L.LeafletMouseEvent) => {
    const at = { lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) };
    if (edit?.onChange) edit.onChange([...edit.points, at]);
    else if (!edit) clickCb?.(at);
  });

  const drawEdit = () => {
    editLayer.clearLayers();
    if (!edit) return;
    const pts = edit.points.map((p) => [p.lat, p.lng] as [number, number]);
    if (pts.length >= 2) L.polygon(pts, { color: "#D97706", weight: 2, fillOpacity: 0.2, interactive: false }).addTo(editLayer);
    edit.points.forEach((p, i) => {
      const v = L.marker([p.lat, p.lng], { draggable: true, icon: L.divIcon({ className: "zf-vertex", iconSize: [14, 14], iconAnchor: [7, 7] }), keyboard: false }).addTo(editLayer);
      v.on("dragend", () => {
        const at = v.getLatLng();
        edit?.onChange?.(edit.points.map((x, j) => (j === i ? { lat: round6(at.lat), lng: round6(at.lng) } : x)));
      });
      v.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        if (edit && edit.points[i] && samePoint(edit.points[i], p)) edit.onChange?.(edit.points.filter((_, j) => j !== i));
      });
    });
  };

  return {
    provider: "osm",
    setLabels,
    setView: (c, zoom) => m.setView([c.lat, c.lng], zoom ?? m.getZoom()),
    fit: (points, maxZoom = 17) => {
      if (points.length === 1) m.setView([points[0]!.lat, points[0]!.lng], maxZoom);
      else if (points.length > 1) m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [40, 40], maxZoom });
    },
    getZoom: () => m.getZoom(),
    setLayers: ({ markers = [], lines = [], polygons = [] }: MapLayers) => {
      layer.clearLayers();
      for (const p of polygons) {
        if (p.points.length < 3) continue;
        const poly = L.polygon(p.points.map((x) => [x.lat, x.lng] as [number, number]), {
          color: p.color ?? "#0E7490", weight: 2, fillOpacity: p.muted ? 0.05 : 0.15, dashArray: p.muted ? "4 6" : undefined, interactive: !!p.label,
        });
        if (p.label) poly.bindTooltip(text(p.label), { sticky: true });
        poly.addTo(layer);
      }
      for (const l of lines) {
        L.polyline(l.points.map((x) => [x.lat, x.lng] as [number, number]), { color: l.color ?? "#0E7490", weight: l.road ? 4 : 3, opacity: l.road ? 0.8 : 0.7, dashArray: l.road ? undefined : "6 6", interactive: false }).addTo(layer);
      }
      for (const mk of markers) {
        const icon = L.divIcon({ className: `zf-marker${mk.faded ? " faded" : ""}${mk.ring ? ` ring-${mk.ring}` : ""}`, html: "", iconSize: [32, 32], iconAnchor: [16, 16] });
        const marker = L.marker([mk.lat, mk.lng], { icon, keyboard: false, zIndexOffset: mk.z ?? 0 }).addTo(layer);
        // The icon is drawn into the marker once it is in the page.
        marker.getElement()?.replaceChildren(iconElement(mk.icon, { size: 18 }));
        if (mk.label) marker.bindTooltip(text(mk.label), { direction: "top", offset: [0, -14] });
        if (mk.onClick) marker.on("click", mk.onClick);
      }
    },
    setEdit: (points, onChange) => {
      edit = points ? { points, onChange } : null;
      el.style.cursor = points ? "crosshair" : "";
      drawEdit();
    },
    onMoveEnd: (cb) => {
      moveCb = cb;
    },
    onClick: (cb) => {
      clickCb = cb;
    },
    resize: () => m.invalidateSize(),
    destroy: () => {
      // Leaflet ends a zoom animation 250 ms later by reading the panes that remove() deletes; end it now.
      (m as unknown as { _animatingZoom: boolean })._animatingZoom = false;
      m.remove();
    },
  };
}
