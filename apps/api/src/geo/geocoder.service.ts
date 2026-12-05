import { Injectable, ServiceUnavailableException } from "@nestjs/common";

export interface Place {
  /** Street and house number, ready for the address's street field. */
  street: string;
  /** A longer description (district, city) to tell similar results apart. */
  label: string;
  lat: number;
  lng: number;
}

type NominatimPlace = {
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
};

const TTL_MS = 7 * 24 * 3600_000;
const MAX_CACHE = 5000;

/**
 * Address lookup on OpenStreetMap data through a Nominatim server (GEOCODER_URL, default the public
 * nominatim.openstreetmap.org). Phones ask the API rather than Nominatim, so their IPs stay with us, answers
 * are cached, and the public server's rule of at most one request a second (GEOCODER_MIN_GAP_MS) holds for
 * the whole API. For real traffic run your own Nominatim or use a paid one.
 */
@Injectable()
export class GeocoderService {
  private readonly base = (process.env.GEOCODER_URL ?? "https://nominatim.openstreetmap.org").replace(/\/$/, "");
  private readonly gapMs = Number(process.env.GEOCODER_MIN_GAP_MS ?? 1000);
  private readonly cache = new Map<string, { at: number; value: unknown }>();
  private queue: Promise<unknown> = Promise.resolve();
  private last = 0;

  async reverse(lat: number, lng: number, lang: string): Promise<Place | null> {
    // About a metre: a pin dragged a little reuses the answer.
    const key = `r:${lang}:${lat.toFixed(5)},${lng.toFixed(5)}`;
    return this.cached(key, async () => {
      const p = await this.get<NominatimPlace & { error?: string }>("/reverse", { lat: String(lat), lon: String(lng), zoom: "18", addressdetails: "1" }, lang);
      return p.error ? null : toPlace(p, lang);
    });
  }

  /** Places matching `q`, near `near` (within about 30 km) when given. */
  async search(q: string, lang: string, near?: { lat: number; lng: number }): Promise<Place[]> {
    const key = `s:${lang}:${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ""}:${q.toLowerCase()}`;
    return this.cached(key, async () => {
      const params: Record<string, string> = { q, limit: "6", addressdetails: "1" };
      if (near) Object.assign(params, { viewbox: [near.lng - 0.3, near.lat + 0.3, near.lng + 0.3, near.lat - 0.3].join(","), bounded: "1" });
      return (await this.get<NominatimPlace[]>("/search", params, lang)).map((p) => toPlace(p, lang));
    });
  }

  private async cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
    const value = await load();
    if (this.cache.size >= MAX_CACHE) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { at: Date.now(), value });
    return value;
  }

  /** One request at a time, at least gapMs apart. */
  private get<T>(path: string, params: Record<string, string>, lang: string): Promise<T> {
    const run = async () => {
      const wait = this.last + this.gapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.last = Date.now();
      const url = `${this.base}${path}?${new URLSearchParams({ format: "jsonv2", ...params })}`;
      try {
        const res = await fetch(url, {
          headers: { "User-Agent": process.env.GEOCODER_USER_AGENT ?? "ZarifyFood/1.0", "Accept-Language": lang },
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as T;
      } catch {
        throw new ServiceUnavailableException({ code: "geocoder_unavailable" });
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }
}

function toPlace(p: NominatimPlace, lang: string): Place {
  const a = p.address ?? {};
  const sep = lang === "fa" ? "، " : ", ";
  const road = a.road ?? a.pedestrian ?? a.footway ?? a.residential ?? a.neighbourhood ?? a.quarter ?? p.name ?? "";
  const street = [road, a.house_number].filter(Boolean).join(sep);
  const area = [a.suburb ?? a.city_district ?? a.neighbourhood, a.city ?? a.town ?? a.village].filter((x) => x && x !== road);
  return {
    street: street || p.name || (p.display_name ?? "").split(",")[0]!.trim(),
    label: [...new Set(area)].join(sep),
    lat: Number(p.lat),
    lng: Number(p.lon),
  };
}
