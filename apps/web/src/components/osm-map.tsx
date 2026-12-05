"use client";

import dynamic from "next/dynamic";

export type Pt = { lat: number; lng: number };
export type MapMarker = Pt & { id: string; emoji: string; label?: string; faded?: boolean; ring?: "good" | "warn" | "bad"; z?: number; onClick?: () => void };
export type MapProps = {
  center: Pt;
  zoom?: number;
  markers?: MapMarker[];
  lines?: { id: string; points: Pt[]; color?: string }[];
  polygons?: { id: string; points: Pt[]; color?: string; label?: string; muted?: boolean }[];
  /** A polygon being drawn or edited. */
  edit?: { points: Pt[]; onChange: (points: Pt[]) => void };
  /** Fly here (a new object each time). */
  focus?: Pt | null;
  height?: number | string;
};

/** An OpenStreetMap map (Leaflet), loaded in the browser only. */
export const OsmMap = dynamic(() => import("./osm-map-inner"), { ssr: false, loading: () => <div className="osm-map loading" /> });
