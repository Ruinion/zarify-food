"use client";

import type { MapClientConfig } from "@zarify/shared";
import { CityMap, type Pt } from "./city-map";

const isSet = (p: Pt | null | undefined): p is Pt => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0);

/**
 * A venue's point: a pin stands over the map's centre; dragging the map, or clicking where the entrance is,
 * moves the point. Until one is chosen the map shows `fallback` (the city) and nothing is reported.
 */
export function PointPicker({ config, value, fallback, onChange, height = 300 }: { config: MapClientConfig; value: Pt | null; fallback: Pt; onChange: (p: Pt) => void; height?: number }) {
  const placed = isSet(value);
  return (
    <div className="point-picker">
      <CityMap config={config} center={placed ? value : fallback} zoom={placed ? 17 : 12} picker onCenter={onChange} height={height} />
      {placed && (
        <p className="small muted" dir="ltr">
          {value.lat.toFixed(6)}, {value.lng.toFixed(6)}
        </p>
      )}
    </div>
  );
}
