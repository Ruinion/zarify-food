/**
 * Map tiles: OpenStreetMap raster tiles. The public tile.openstreetmap.org server is fine for development and
 * light use, but its usage policy rules out heavy commercial traffic: in production point the apps at a paid
 * OSM tile service or your own tile server (EXPO_PUBLIC_TILE_URL / NEXT_PUBLIC_TILE_URL). The attribution
 * must stay visible on every map.
 */
export const OSM_TILES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
} as const;

export type LatLng = { lat: number; lng: number };

/** Whether a point lies inside a polygon (ray casting; fine for city-sized areas). */
export function inPolygon(p: LatLng, polygon: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

/**
 * Map providers. A city picks one for its maps and its address lookup together (Yandex's terms
 * require its lookup results to be shown on a Yandex map).
 */
export const MAP_PROVIDERS = ["osm", "yandex"] as const;
export type MapProviderId = (typeof MAP_PROVIDERS)[number];

/** What an app needs to draw a city's maps. `tiles` is always there: the fallback when another provider can't load. */
export interface MapClientConfig {
  provider: MapProviderId;
  tiles: { url: string; attribution: string; maxZoom: number };
  /** Yandex Maps JS API v3 key (a browser key, restricted by HTTP referrer). */
  yandex?: { apiKey: string };
}

/** Default config: the public OpenStreetMap tiles. */
export const DEFAULT_MAP_CONFIG: MapClientConfig = { provider: "osm", tiles: { ...OSM_TILES } };
