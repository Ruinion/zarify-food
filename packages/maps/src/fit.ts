import type { Pt } from "./types";

const TILE = 256;
const y = (lat: number) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

/** Centre and zoom that show all `points` in a `width`×`height` box with `pad` pixels to spare (Web Mercator). */
export function fitView(points: Pt[], width: number, height: number, pad = 40, maxZoom = 17): { center: Pt; zoom: number } {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const center = { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };
  const dx = (maxLng - minLng) / 360;
  const dy = Math.abs(y(minLat) - y(maxLat));
  const w = Math.max(1, width - 2 * pad);
  const h = Math.max(1, height - 2 * pad);
  const zx = dx > 0 ? Math.log2(w / TILE / dx) : maxZoom;
  const zy = dy > 0 ? Math.log2(h / TILE / dy) : maxZoom;
  return { center, zoom: Math.max(1, Math.min(maxZoom, Math.floor(Math.min(zx, zy)))) };
}
