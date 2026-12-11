import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import type { MapProvider } from "@prisma/client";
import type { Locale } from "@zarify/shared";
import { MapProviders } from "./providers";

export interface Place {
  /** Street and house number, ready for the address's street field. */
  street: string;
  /** A longer description (district, city) to tell similar results apart. */
  label: string;
  lat: number;
  lng: number;
}

type Near = { lat: number; lng: number };
const MAX_CACHE = 5000;
/** How long answers are kept in memory, per provider. Yandex's terms limit storing its results: keep it short. */
const TTL_MS: Record<MapProvider, number> = { osm: 7 * 24 * 3600_000, yandex: 3600_000 };

/**
 * Address lookup for the map pickers, by the city's provider (see MapProviders): OpenStreetMap's Nominatim
 * or the Yandex Geocoder. Phones ask the API, not the provider, so keys stay on the server and answers are
 * cached. Nominatim requests are spaced at least NOMINATIM_MIN_GAP_MS apart (the public server allows one a second).
 */
@Injectable()
export class GeocoderService {
  private readonly cache = new Map<string, { at: number; value: unknown }>();
  private readonly gapMs = Number(process.env.NOMINATIM_MIN_GAP_MS ?? process.env.GEOCODER_MIN_GAP_MS ?? 1000);
  private queue: Promise<unknown> = Promise.resolve();
  private last = 0;

  constructor(private readonly providers: MapProviders) {}

  async reverse(provider: MapProvider, lat: number, lng: number, lang: string): Promise<Place | null> {
    const p = this.providers.geocoder(provider);
    // About a metre: a pin dragged a little reuses the answer.
    return this.cached(p, `r:${p}:${lang}:${lat.toFixed(5)},${lng.toFixed(5)}`, () => (p === "yandex" ? this.yandexReverse(lat, lng, lang) : this.nominatimReverse(lat, lng, lang)));
  }

  /** Places matching `q`, near `near` (within about 30 km) when given. */
  async search(provider: MapProvider, q: string, lang: string, near?: Near): Promise<Place[]> {
    const p = this.providers.geocoder(provider);
    const key = `s:${p}:${lang}:${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ""}:${q.toLowerCase()}`;
    return this.cached(p, key, () => (p === "yandex" ? this.yandexSearch(q, lang, near) : this.nominatimSearch(q, lang, near)));
  }

  private async cached<T>(p: MapProvider, key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS[p]) return hit.value as T;
    const value = await load();
    if (this.cache.size >= MAX_CACHE) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { at: Date.now(), value });
    return value;
  }

  private async fetchJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as T;
    } catch {
      throw new ServiceUnavailableException({ code: "geocoder_unavailable" });
    }
  }

  // ---------- OpenStreetMap Nominatim ----------

  private nominatim<T>(path: string, params: Record<string, string>, lang: string): Promise<T> {
    const run = async () => {
      const wait = this.last + this.gapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.last = Date.now();
      return this.fetchJson<T>(`${this.providers.osm.nominatimUrl}${path}?${new URLSearchParams({ format: "jsonv2", ...params })}`, {
        "User-Agent": process.env.GEOCODER_USER_AGENT ?? "ZarifyFood/1.0",
        "Accept-Language": lang,
      });
    };
    // One request at a time, at least gapMs apart.
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async nominatimReverse(lat: number, lng: number, lang: string) {
    const p = await this.nominatim<NominatimPlace & { error?: string }>("/reverse", { lat: String(lat), lon: String(lng), zoom: "18", addressdetails: "1" }, lang);
    return p.error ? null : fromNominatim(p, lang);
  }

  private async nominatimSearch(q: string, lang: string, near?: Near) {
    const params: Record<string, string> = { q, limit: "6", addressdetails: "1" };
    if (near) Object.assign(params, { viewbox: [near.lng - 0.3, near.lat + 0.3, near.lng + 0.3, near.lat - 0.3].join(","), bounded: "1" });
    return (await this.nominatim<NominatimPlace[]>("/search", params, lang)).map((p) => fromNominatim(p, lang));
  }

  // ---------- Yandex Geocoder (HTTP API v1) ----------

  private yandex(params: Record<string, string>, lang: string) {
    const y = this.providers.yandex;
    return this.fetchJson<YandexResponse>(`${y.geocoderUrl}/?${new URLSearchParams({ apikey: y.geocoderKey, format: "json", lang: YANDEX_LANGS[lang as Locale] ?? "en_US", ...params })}`);
  }

  private async yandexReverse(lat: number, lng: number, lang: string) {
    const r = await this.yandex({ geocode: `${lng},${lat}`, results: "1" }, lang);
    const first = r.response?.GeoObjectCollection?.featureMember?.[0]?.GeoObject;
    return first ? fromYandex(first, lang) : null;
  }

  private async yandexSearch(q: string, lang: string, near?: Near) {
    const params: Record<string, string> = { geocode: q, results: "6" };
    if (near) Object.assign(params, { ll: `${near.lng},${near.lat}`, spn: "0.6,0.6", rspn: "1" });
    const r = await this.yandex(params, lang);
    return (r.response?.GeoObjectCollection?.featureMember ?? []).map((m) => fromYandex(m.GeoObject, lang));
  }
}

type NominatimPlace = { lat: string; lon: string; name?: string; display_name?: string; address?: Record<string, string | undefined> };

/** Yandex has no Persian: Farsi users get Latin-script names. */
/** Yandex answers in these languages only: Tajik readers get Russian, Farsi readers English. */
const YANDEX_LANGS: Record<Locale, string> = { ru: "ru_RU", en: "en_US", uz: "uz_UZ", fa: "en_US", tg: "ru_RU", tr: "tr_TR" };

type YandexObject = {
  name?: string;
  description?: string;
  Point?: { pos?: string };
  metaDataProperty?: { GeocoderMetaData?: { text?: string; Address?: { Components?: { kind: string; name: string }[] } } };
};
type YandexResponse = { response?: { GeoObjectCollection?: { featureMember?: { GeoObject: YandexObject }[] } } };

const sepFor = (lang: string) => (lang === "fa" ? "، " : ", ");

function fromNominatim(p: NominatimPlace, lang: string): Place {
  const a = p.address ?? {};
  const sep = sepFor(lang);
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

function fromYandex(o: YandexObject, lang: string): Place {
  const parts = o.metaDataProperty?.GeocoderMetaData?.Address?.Components ?? [];
  const of = (kind: string) => parts.find((c) => c.kind === kind)?.name;
  const street = [of("street"), of("house")].filter(Boolean).join(sepFor(lang));
  const [lng, lat] = (o.Point?.pos ?? "0 0").split(" ").map(Number);
  return { street: street || o.name || "", label: o.description ?? "", lat: lat!, lng: lng! };
}
