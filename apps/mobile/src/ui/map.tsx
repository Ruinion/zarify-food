import { OSM_TILES } from "@zarify/shared";
import { View, type ViewStyle } from "react-native";
import OsmMap, { type OsmMapProps } from "./osm-map";

export type { MapMarker, MapPoint } from "./osm-map";

const TILE_URL = process.env.EXPO_PUBLIC_TILE_URL || OSM_TILES.url;

/** A map box of a fixed height; see OsmMap. */
export function Map({ height = 240, style, ...props }: Omit<OsmMapProps, "tileUrl" | "attribution" | "dom"> & { height?: number; style?: ViewStyle }) {
  return (
    <View style={[{ height, overflow: "hidden" }, style]}>
      <OsmMap {...props} tileUrl={TILE_URL} attribution={OSM_TILES.attribution} dom={{ style: { flex: 1 }, scrollEnabled: false }} />
    </View>
  );
}
