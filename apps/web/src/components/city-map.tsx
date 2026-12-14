"use client";

import dynamic from "next/dynamic";
import type { MapClientConfig } from "@zarify/shared";
import type { MapLine, MapMarker, MapPolygon, Pt } from "@zarify/maps";

export type { MapLine, MapMarker, Pt };
export type MapProps = {
  /** The city's map config (`City.map` from the API): which provider draws it. */
  config: MapClientConfig;
  center: Pt;
  zoom?: number;
  markers?: MapMarker[];
  lines?: MapLine[];
  polygons?: MapPolygon[];
  /** A polygon being drawn or edited. */
  edit?: { points: Pt[]; onChange: (points: Pt[]) => void };
  /** Pan here (a new object each time). */
  focus?: Pt | null;
  /** A point picker: a pin stands over the centre, and moving or clicking the map moves the point. */
  picker?: boolean;
  /** Where the map's centre is once it stops moving (the picker's point). */
  onCenter?: (c: Pt) => void;
  height?: number | string;
};

/** A city's map, drawn by its provider (OpenStreetMap tiles or Yandex), loaded in the browser only. */
export const CityMap = dynamic(() => import("./city-map-inner"), { ssr: false, loading: () => <div className="osm-map loading" /> });
