import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MapClientConfig } from "@zarify/shared";
import { createMap } from "./index";
import { samePoint, type MapEngine, type MapLine, type MapMarker, type MapPolygon, type Pt } from "./types";

export type MapViewProps = {
  /** The city's map config (from the API); its provider draws the map. */
  config: MapClientConfig;
  center: Pt;
  zoom?: number;
  /** UI language, for provider labels (Yandex). */
  locale?: string;
  markers?: MapMarker[];
  lines?: MapLine[];
  polygons?: MapPolygon[];
  /** A polygon being drawn or edited. */
  edit?: { points: Pt[]; onChange: (points: Pt[]) => void };
  /** Pan here (a new object each time). */
  focus?: Pt | null;
  /** Fit the view to the markers whenever their set of ids changes. */
  fit?: boolean;
  /** Called when the map stops moving, with its centre (map pickers). */
  onCenter?: (c: Pt) => void;
  /** A point picker: a click on the map moves it there, so the pin drawn over the centre lands on the clicked spot. */
  picker?: boolean;
  zoomControl?: "bottomright" | "topleft";
  /** Zoom buttons' tooltips in the UI language. */
  labels?: { zoomIn: string; zoomOut: string };
  className?: string;
  style?: CSSProperties;
};

/** A map drawn by the city's provider, with the same props whichever it is. */
export function MapView({ config, center, zoom = 13, locale, markers = [], lines = [], polygons = [], edit, focus, fit, onCenter, picker, zoomControl, labels, className, style }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const reported = useRef<Pt>(center);
  const onCenterRef = useRef(onCenter);
  onCenterRef.current = onCenter;
  const editRef = useRef(edit);
  editRef.current = edit;
  const configKey = `${config.provider}|${config.tiles.url}|${config.yandex?.apiKey ?? ""}`;

  useEffect(() => {
    let alive = true;
    let made: MapEngine | null = null;
    void createMap(box.current!, config, { center: reported.current, zoom, zoomControl, locale, labels }).then((e) => {
      if (!alive) return e.destroy();
      made = e;
      e.onMoveEnd((c) => {
        if (samePoint(c, reported.current)) return;
        reported.current = c;
        onCenterRef.current?.(c);
      });
      setEngine(e);
    });
    // The box may get its size after mounting (web views, sheets).
    const ro = new ResizeObserver(() => made?.resize());
    ro.observe(box.current!);
    return () => {
      alive = false;
      ro.disconnect();
      made?.destroy();
      setEngine(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configKey]);

  useEffect(() => {
    if (engine && labels) engine.setLabels(labels);
  }, [engine, labels?.zoomIn, labels?.zoomOut]); // eslint-disable-line react-hooks/exhaustive-deps

  // Move when the centre changes from outside (search, "my location", another city), not when it echoes a drag.
  useEffect(() => {
    if (!engine || samePoint(center, reported.current)) return;
    reported.current = center;
    engine.setView(center, Math.max(engine.getZoom(), zoom));
  }, [engine, center.lat, center.lng, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (focus && engine) engine.setView(focus, Math.max(engine.getZoom(), 15));
  }, [engine, focus]);

  useEffect(() => {
    if (!engine) return;
    engine.onClick(picker ? (at) => engine.setView(at) : null);
  }, [engine, picker]);

  useEffect(() => {
    engine?.setLayers({ markers, lines, polygons });
  }, [engine, markers, lines, polygons]);

  const fitKey = fit ? markers.map((m) => m.id).join("|") : "";
  useEffect(() => {
    if (engine && fit && markers.length > 1) engine.fit(markers);
  }, [engine, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const editKey = edit ? edit.points.map((p) => `${p.lat},${p.lng}`).join(";") : null;
  useEffect(() => {
    if (!engine) return;
    const ed = editRef.current;
    engine.setEdit(ed ? ed.points : null, ed ? (p) => editRef.current?.onChange(p) : undefined);
  }, [engine, editKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} dir="ltr" className={className} style={style} />;
}
