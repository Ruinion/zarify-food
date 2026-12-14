"use dom";

import "leaflet/dist/leaflet.css";
import type { DOMProps } from "expo/dom";
import type { IconName } from "@zarify/icons";
import { Icon } from "@zarify/icons/web";
import { MapView } from "@zarify/maps/react";
import type { MapClientConfig } from "@zarify/shared";
import { useMemo } from "react";

export type MapPoint = { lat: number; lng: number };
export type MapMarker = MapPoint & { id: string; icon: IconName; label?: string };

export type MapDomProps = {
  /** The city's map config: which provider draws it (OpenStreetMap tiles or Yandex). */
  config: MapClientConfig;
  locale?: string;
  /** Zoom buttons' tooltips in the UI language. */
  labels?: { zoomIn: string; zoomOut: string };
  center: MapPoint;
  zoom?: number;
  markers?: MapMarker[];
  /** A straight line through these points (e.g. venue → customer), drawn dashed. */
  line?: MapPoint[];
  /** Routes along the roads, drawn solid (`dim` for a leg still to come). */
  roads?: { id: string; points: MapPoint[]; dim?: boolean }[];
  /** Fit the view to the markers whenever their set changes. */
  fit?: boolean;
  /** A fixed pin in the middle: the user moves the map under it. */
  picker?: boolean;
  /** Where the map's centre is once it stops moving (the picker's pin). */
  onCenter?: (c: MapPoint) => void;
  dom?: DOMProps;
};

/** The map itself. On phones it runs in a web view; on the web, in the page itself. */
export default function MapDom({ config, locale, labels, center, zoom = 16, markers, line, roads, fit, picker, onCenter }: MapDomProps) {
  const lines = useMemo(
    () => [
      ...(line && line.length > 1 ? [{ id: "route", points: line }] : []),
      ...(roads ?? []).filter((r) => r.points.length > 1).map((r) => ({ id: r.id, points: r.points, road: true, color: r.dim ? "#64748B" : undefined })),
    ],
    [line, roads],
  );
  return (
    <div dir="ltr" style={{ position: "relative", width: "100%", height: "100%" }}>
      <style>{CSS}</style>
      <MapView config={config} locale={locale} labels={labels} center={center} zoom={zoom} markers={markers} lines={lines} fit={fit} picker={picker} onCenter={onCenter} style={{ position: "absolute", inset: 0 }} />
      {picker ? (
        <div aria-hidden style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -92%)", lineHeight: 0, color: "#0D3F66", zIndex: 500, pointerEvents: "none", filter: "drop-shadow(0 2px 2px rgba(0,0,0,.35))" }}>
          <Icon name="map-pin" weight="fill" size={44} />
        </div>
      ) : null}
    </div>
  );
}

const CSS = `
html, body, #root { margin: 0; padding: 0; height: 100%; }
.leaflet-container { font-family: system-ui, sans-serif; background: #e8e4dc; }
`;
