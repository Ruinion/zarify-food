import { useQuery } from "@tanstack/react-query";
import { DEFAULT_MAP_CONFIG, OSM_TILES, type MapClientConfig } from "@zarify/shared";
import { useMemo } from "react";
import { View, type ViewStyle } from "react-native";
import { api, type City } from "../lib/api";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/state";
import MapDom, { type MapDomProps } from "./map-dom";

export type { MapMarker, MapPoint } from "./map-dom";

/** Used until the city's config arrives, or when the API sends none (older servers). */
const FALLBACK: MapClientConfig = { ...DEFAULT_MAP_CONFIG, tiles: { ...OSM_TILES, url: process.env.EXPO_PUBLIC_TILE_URL || OSM_TILES.url } };

/** A map box of a fixed height, drawn by the city's map provider (the chosen city unless `city` is given). */
export function Map({ height = 240, style, city, ...props }: Omit<MapDomProps, "config" | "locale" | "labels" | "dom"> & { height?: number; style?: ViewStyle; city?: string }) {
  const chosen = useSettings((s) => s.city);
  const { locale, t } = useT();
  const labels = useMemo(() => ({ zoomIn: t("common.zoomIn"), zoomOut: t("common.zoomOut") }), [t, locale]);
  const cities = useQuery({ queryKey: ["cities"], queryFn: () => api<City[]>("/cities") });
  const id = city ?? chosen;
  const config = cities.data?.find((c) => c.id === id)?.map ?? FALLBACK;
  return (
    <View style={[{ height, overflow: "hidden" }, style]}>
      {/* Wait for the city's config rather than draw a map that is replaced a moment later. */}
      {cities.isPending ? null : (
        // A new provider means a new map: key by it so the web view starts afresh.
        <MapDom key={config.provider} {...props} config={config} locale={locale} labels={labels} dom={{ style: { flex: 1 }, scrollEnabled: false }} />
      )}
    </View>
  );
}
