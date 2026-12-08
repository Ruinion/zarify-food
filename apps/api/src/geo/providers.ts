import { Injectable } from "@nestjs/common";
import type { MapProvider } from "@prisma/client";
import { OSM_TILES, type MapClientConfig } from "@zarify/shared";

/**
 * Where each map provider lives, from the environment:
 * - osm: OSM_TILE_URL (raster tiles, default the public tile.openstreetmap.org) and NOMINATIM_URL
 *   (default the public nominatim.openstreetmap.org); point both at your own servers in production.
 * - yandex: YANDEX_MAPS_JS_KEY (browser key for the JS API v3, restricted by HTTP referrer) and
 *   YANDEX_GEOCODER_KEY (server key for the Geocoder HTTP API).
 * A city whose provider has no keys is served by osm, so maps and lookups keep working.
 */
@Injectable()
export class MapProviders {
  readonly osm = {
    tileUrl: process.env.OSM_TILE_URL || OSM_TILES.url,
    attribution: process.env.OSM_TILE_ATTRIBUTION || OSM_TILES.attribution,
    nominatimUrl: (process.env.NOMINATIM_URL || process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org").replace(/\/$/, ""),
  };
  readonly yandex = {
    jsKey: process.env.YANDEX_MAPS_JS_KEY || "",
    geocoderKey: process.env.YANDEX_GEOCODER_KEY || "",
    geocoderUrl: (process.env.YANDEX_GEOCODER_URL || "https://geocode-maps.yandex.ru/v1").replace(/\/$/, ""),
  };

  /** Whether the provider has what it needs for maps and for address lookup. */
  status(p: MapProvider) {
    return p === "yandex" ? { maps: !!this.yandex.jsKey, lookup: !!this.yandex.geocoderKey } : { maps: true, lookup: true };
  }

  /** What the apps need to draw a city's maps. */
  client(p: MapProvider): MapClientConfig {
    const tiles = { url: this.osm.tileUrl, attribution: this.osm.attribution, maxZoom: OSM_TILES.maxZoom };
    if (p === "yandex" && this.yandex.jsKey) return { provider: "yandex", tiles, yandex: { apiKey: this.yandex.jsKey } };
    return { provider: "osm", tiles };
  }

  /** Which service looks up addresses for a city of this provider. */
  geocoder(p: MapProvider): MapProvider {
    return p === "yandex" && this.yandex.geocoderKey ? "yandex" : "osm";
  }
}
