import type { IconName } from "@zarify/icons";
import type { MapProviderId } from "@zarify/shared";

export type Pt = { lat: number; lng: number };

export interface MapMarker extends Pt {
  id: string;
  icon: IconName;
  /** Shown on hover; always text, never HTML (names and streets are typed by users). */
  label?: string;
  faded?: boolean;
  ring?: "good" | "warn" | "bad";
  z?: number;
  onClick?: () => void;
}
export interface MapLine {
  id: string;
  points: Pt[];
  color?: string;
  /** A route along the roads: drawn solid. Otherwise the line is a dashed straight line ("as the crow flies"). */
  road?: boolean;
}
export interface MapPolygon {
  id: string;
  points: Pt[];
  color?: string;
  label?: string;
  muted?: boolean;
}
export interface MapLayers {
  markers?: MapMarker[];
  lines?: MapLine[];
  polygons?: MapPolygon[];
}

/** One map, whatever draws it. Coordinates are always {lat, lng}. */
export interface MapEngine {
  readonly provider: MapProviderId;
  setView(center: Pt, zoom?: number): void;
  /** Show all these points, at most at `maxZoom`. */
  fit(points: Pt[], maxZoom?: number): void;
  getZoom(): number;
  setLayers(layers: MapLayers): void;
  /**
   * Polygon drawing: click the map to add a corner, drag a corner to move it, click a corner to remove it.
   * `null` stops drawing.
   */
  setEdit(points: Pt[] | null, onChange?: (points: Pt[]) => void): void;
  /** Called when the map stops moving, with its centre. */
  onMoveEnd(cb: (center: Pt) => void): void;
  /** Called with the point clicked on the map itself (not on a marker), unless a polygon is being drawn. */
  onClick(cb: ((at: Pt) => void) | null): void;
  /** Call after the container changes size. */
  resize(): void;
  /** Zoom buttons' tooltips, when the UI language changes. */
  setLabels(labels: ZoomLabels): void;
  destroy(): void;
}

export type ZoomLabels = { zoomIn: string; zoomOut: string };

export interface EngineOptions {
  center: Pt;
  zoom: number;
  /** Zoom buttons' corner. */
  zoomControl?: "bottomright" | "topleft";
  /** Zoom buttons' tooltips in the UI language (Leaflet's own are English). */
  labels?: ZoomLabels;
}

export const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
export const samePoint = (a: Pt, b: Pt) => Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;
