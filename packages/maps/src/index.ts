import type { MapClientConfig } from "@zarify/shared";
import { createLeafletEngine } from "./leaflet";
import type { EngineOptions, MapEngine } from "./types";
import { createYandexEngine, loadYmaps3 } from "./yandex";

export * from "./types";
export { fitView } from "./fit";

/**
 * A map in `el`, drawn by the city's provider. If that provider can't load (no key, blocked network),
 * the map falls back to the config's raster tiles, so it never stays blank.
 */
export async function createMap(el: HTMLElement, cfg: MapClientConfig, opts: EngineOptions & { locale?: string }): Promise<MapEngine> {
  if (cfg.provider === "yandex" && cfg.yandex?.apiKey) {
    try {
      const ym = await loadYmaps3(cfg.yandex.apiKey, opts.locale ?? "ru");
      return createYandexEngine(el, ym, opts, cfg);
    } catch (e) {
      console.warn("Yandex Maps unavailable, using OpenStreetMap tiles:", (e as Error).message);
    }
  }
  return createLeafletEngine(el, cfg, opts);
}
