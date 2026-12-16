import { Injectable, Logger } from "@nestjs/common";

export type Pt = { lat: number; lng: number };
export type RouteProfile = "driving" | "cycling" | "walking";

export interface Route {
  /** The road, [[lat, lng], ...], simplified for drawing. */
  points: [number, number][];
  distanceKm: number;
  minutes: number;
}

/** How a vehicle travels. */
export const profileFor = (vehicle: string | null | undefined): RouteProfile => (vehicle === "foot" ? "walking" : vehicle === "bike" ? "cycling" : "driving");

const MAX_CACHE = 5000;
const CACHE_MS = 24 * 3600_000;
const MAX_POINTS = 400;
/** After the router fails, don't ask it again for this long (maps draw straight lines meanwhile). */
const PAUSE_AFTER_FAILURE_MS = 30_000;

/**
 * Road routes from an OSRM server (https://project-osrm.org), for drawing on maps. One server per way of
 * travelling: OSRM_URL (cars and scooters; default the public demo server, which allows light use only),
 * OSRM_BIKE_URL and OSRM_FOOT_URL (default OSRM_URL). ROUTING=off turns routes off. When the router does
 * not answer, callers get null and the maps draw a straight line as before.
 */
@Injectable()
export class RouterService {
  private readonly log = new Logger("Router");
  private readonly cache = new Map<string, { at: number; route: Route }>();
  private pausedUntil = 0;
  readonly enabled = process.env.ROUTING !== "off";
  private readonly urls: Record<RouteProfile, string>;
  private readonly timeoutMs = Number(process.env.OSRM_TIMEOUT_MS ?? 3000);

  constructor() {
    const car = (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/$/, "");
    this.urls = {
      driving: car,
      cycling: (process.env.OSRM_BIKE_URL || car).replace(/\/$/, ""),
      walking: (process.env.OSRM_FOOT_URL || car).replace(/\/$/, ""),
    };
  }

  /** The road route through `points` (2 or more), or null if there is none or the router is unavailable. */
  async route(points: Pt[], profile: RouteProfile = "driving"): Promise<Route | null> {
    if (!this.enabled || points.length < 2 || Date.now() < this.pausedUntil) return null;
    // About a metre: the same trip asked again (another screen, another server tick) is not asked again.
    const coords = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
    const key = `${profile}:${coords}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.route;
    try {
      const res = await fetch(`${this.urls[profile]}/route/v1/${profile}/${coords}?overview=simplified&geometries=geojson&steps=false`, {
        headers: { "User-Agent": process.env.GEOCODER_USER_AGENT ?? "ShaeenAdolt/1.0" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const body = (await res.json().catch(() => null)) as { code?: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] } | null;
      // NoRoute / NoSegment: no road between these points (an island, a point far off the roads).
      if (res.ok && body?.code && body.code !== "Ok") return null;
      const r = body?.routes?.[0];
      if (!res.ok || !r) throw new Error(`HTTP ${res.status}`);
      const route: Route = {
        points: thin(r.geometry.coordinates.map(([lng, lat]) => [round5(lat), round5(lng)] as [number, number])),
        distanceKm: Math.round(r.distance / 10) / 100,
        minutes: Math.max(1, Math.round(r.duration / 60)),
      };
      if (this.cache.size >= MAX_CACHE) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(key, { at: Date.now(), route });
      return route;
    } catch (e) {
      this.pausedUntil = Date.now() + PAUSE_AFTER_FAILURE_MS;
      this.log.warn(`OSRM unavailable (${(e as Error).message}); drawing straight lines for ${PAUSE_AFTER_FAILURE_MS / 1000} s`);
      return null;
    }
  }

  /**
   * Road time and distance from each of `from` to `to` (OSRM's table service, one request), for dispatch.
   * Null for the whole call when routing is off or the router does not answer; null entries where there is no road.
   */
  async table(from: Pt[], to: Pt, profile: RouteProfile = "driving"): Promise<({ km: number; minutes: number } | null)[] | null> {
    if (!this.enabled || !from.length || Date.now() < this.pausedUntil) return null;
    const coords = [...from, to].map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
    const sources = from.map((_, i) => i).join(";");
    try {
      const res = await fetch(`${this.urls[profile]}/table/v1/${profile}/${coords}?sources=${sources}&destinations=${from.length}&annotations=duration,distance`, {
        headers: { "User-Agent": process.env.GEOCODER_USER_AGENT ?? "ShaeenAdolt/1.0" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const body = (await res.json().catch(() => null)) as { code?: string; durations?: (number | null)[][]; distances?: (number | null)[][] } | null;
      if (!res.ok || body?.code !== "Ok" || !body.durations) throw new Error(`HTTP ${res.status} ${body?.code ?? ""}`.trim());
      return from.map((_, i) => {
        const sec = body.durations![i]?.[0];
        const m = body.distances?.[i]?.[0];
        return sec == null ? null : { minutes: sec / 60, km: m == null ? 0 : Math.round(m / 10) / 100 };
      });
    } catch (e) {
      this.pausedUntil = Date.now() + PAUSE_AFTER_FAILURE_MS;
      this.log.warn(`OSRM table unavailable (${(e as Error).message}); estimating for ${PAUSE_AFTER_FAILURE_MS / 1000} s`);
      return null;
    }
  }
}

const round5 = (x: number) => Math.round(x * 1e5) / 1e5;

/** At most MAX_POINTS points, keeping both ends. */
function thin(points: [number, number][]): [number, number][] {
  if (points.length <= MAX_POINTS) return points;
  const step = (points.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => points[Math.round(i * step)]!);
}
