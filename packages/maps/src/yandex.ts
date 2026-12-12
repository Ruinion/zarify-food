import type { MapClientConfig } from "@zarify/shared";
import { fitView } from "./fit";
import { injectStyle, markerElement } from "./style";
import { round6, samePoint, type EngineOptions, type MapEngine, type MapLayers, type Pt } from "./types";

/* Yandex Maps JS API v3 (https://yandex.com/maps-api/docs/js-api/). Its coordinates are [lng, lat]. */
type LngLat = [number, number];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ymaps3 = any;
declare global {
  interface Window {
    ymaps3?: Ymaps3;
  }
}

const LANGS: Record<string, string> = { ru: "ru_RU", en: "en_US", uz: "uz_UZ" };
let loading: Promise<Ymaps3> | null = null;

/** Load the API script once per page. Rejects after `timeoutMs` (bad key, blocked network). */
export function loadYmaps3(apiKey: string, locale: string, timeoutMs = 8000): Promise<Ymaps3> {
  if (window.ymaps3) return window.ymaps3.ready.then(() => window.ymaps3);
  loading ??= new Promise<Ymaps3>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://api-maps.yandex.ru/v3/?apikey=${encodeURIComponent(apiKey)}&lang=${LANGS[locale] ?? "en_US"}`;
    s.async = true;
    const timer = setTimeout(() => reject(new Error("ymaps3_timeout")), timeoutMs);
    s.onload = () => {
      if (!window.ymaps3) return reject(new Error("ymaps3_missing"));
      window.ymaps3.ready.then(() => {
        clearTimeout(timer);
        resolve(window.ymaps3);
      }, reject);
    };
    s.onerror = () => reject(new Error("ymaps3_load_failed"));
    document.head.appendChild(s);
  }).catch((e) => {
    loading = null; // let a later map try again
    throw e;
  });
  return loading;
}

const ll = (p: Pt): LngLat => [p.lng, p.lat];

export function createYandexEngine(el: HTMLElement, ym: Ymaps3, opts: EngineOptions, _cfg: MapClientConfig): MapEngine {
  injectStyle();
  const { YMap, YMapDefaultSchemeLayer, YMapDefaultFeaturesLayer, YMapMarker, YMapFeature, YMapListener, YMapControls, YMapZoomControl } = ym;
  let zoom = opts.zoom;
  const map = new YMap(el, { location: { center: ll(opts.center), zoom } });
  map.addChild(new YMapDefaultSchemeLayer({}));
  map.addChild(new YMapDefaultFeaturesLayer({}));
  // The zoom buttons come from a separate package in some builds; the map works without them.
  if (YMapControls && YMapZoomControl) {
    const controls = new YMapControls({ position: opts.zoomControl === "topleft" ? "top left" : "bottom right" });
    controls.addChild(new YMapZoomControl({}));
    map.addChild(controls);
  }
  let children: unknown[] = [];
  let editChildren: unknown[] = [];
  let edit: { points: Pt[]; onChange?: (p: Pt[]) => void } | null = null;
  let moveCb: ((c: Pt) => void) | null = null;
  let clickCb: ((at: Pt) => void) | null = null;
  // Zone names follow the pointer, like Leaflet's sticky tooltips. Text only: names are typed by admins.
  const labels = new Map<unknown, string>();
  const tip = document.createElement("div");
  tip.className = "zf-yandex-tip";
  tip.hidden = true;
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  el.appendChild(tip);

  map.addChild(
    new YMapListener({
      layer: "any",
      onActionEnd: () => {
        const [lng, lat] = map.center as LngLat;
        zoom = map.zoom;
        moveCb?.({ lat: round6(lat), lng: round6(lng) });
      },
      onActionStart: () => {
        tip.hidden = true;
      },
      onMouseMove: (object: { type?: string; entity?: unknown } | undefined, event: { screenCoordinates?: [number, number] } | undefined) => {
        const label = object?.entity ? labels.get(object.entity) : undefined;
        const at = event?.screenCoordinates;
        if (!label || !at) {
          tip.hidden = true;
          return;
        }
        tip.textContent = label;
        tip.style.left = `${at[0]}px`;
        tip.style.top = `${at[1]}px`;
        tip.hidden = false;
      },
      onClick: (_object: unknown, event: { coordinates: LngLat }) => {
        if (!event?.coordinates) return;
        const [lng, lat] = event.coordinates;
        const at = { lat: round6(lat), lng: round6(lng) };
        if (edit?.onChange) edit.onChange([...edit.points, at]);
        else if (!edit) clickCb?.(at);
      },
    }),
  );

  const swap = (old: unknown[], next: unknown[]) => {
    for (const c of old) map.removeChild(c);
    for (const c of next) map.addChild(c);
    return next;
  };

  const drawEdit = () => {
    const next: unknown[] = [];
    if (edit) {
      const ring = edit.points.map(ll);
      if (ring.length >= 3) next.push(new YMapFeature({ geometry: { type: "Polygon", coordinates: [ring] }, style: { fill: "#D97706", fillOpacity: 0.2, stroke: [{ color: "#D97706", width: 2 }] } }));
      else if (ring.length === 2) next.push(new YMapFeature({ geometry: { type: "LineString", coordinates: ring }, style: { stroke: [{ color: "#D97706", width: 2 }] } }));
      edit.points.forEach((p, i) => {
        const v = document.createElement("div");
        v.className = "zf-vertex zf-yandex-marker";
        next.push(
          new YMapMarker(
            {
              coordinates: ll(p),
              draggable: true,
              onDragEnd: ([lng, lat]: LngLat) => edit?.onChange?.(edit.points.map((x, j) => (j === i ? { lat: round6(lat), lng: round6(lng) } : x))),
              onClick: () => {
                if (edit && edit.points[i] && samePoint(edit.points[i], p)) edit.onChange?.(edit.points.filter((_, j) => j !== i));
              },
            },
            v,
          ),
        );
      });
    }
    editChildren = swap(editChildren, next);
  };

  return {
    provider: "yandex",
    setLabels: () => undefined, // Yandex labels its controls in the language the script was loaded with
    setView: (c, z) => {
      zoom = z ?? zoom;
      map.update({ location: { center: ll(c), zoom, duration: 300 } });
    },
    fit: (points, maxZoom = 17) => {
      if (!points.length) return;
      const v = fitView(points, el.clientWidth || 360, el.clientHeight || 240, 40, maxZoom);
      zoom = v.zoom;
      map.update({ location: { center: ll(v.center), zoom: v.zoom, duration: 300 } });
    },
    getZoom: () => zoom,
    setLayers: ({ markers = [], lines = [], polygons = [] }: MapLayers) => {
      const next: unknown[] = [];
      labels.clear();
      tip.hidden = true;
      for (const p of polygons) {
        if (p.points.length < 3) continue;
        const color = p.color ?? "#0E7490";
        const feature = new YMapFeature({ geometry: { type: "Polygon", coordinates: [p.points.map(ll)] }, style: { fill: color, fillOpacity: p.muted ? 0.05 : 0.15, stroke: [{ color, width: 2, ...(p.muted ? { dash: [4, 6] } : {}) }] } });
        if (p.label) labels.set(feature, p.label);
        next.push(feature);
      }
      for (const l of lines) {
        next.push(new YMapFeature({ geometry: { type: "LineString", coordinates: l.points.map(ll) }, style: { stroke: [{ color: l.color ?? "#0E7490", ...(l.road ? { width: 4, opacity: 0.8 } : { width: 3, opacity: 0.7, dash: [6, 6] }) }] } }));
      }
      for (const m of markers) {
        const node = markerElement(m);
        node.classList.add("zf-yandex-marker");
        next.push(new YMapMarker({ coordinates: ll(m), zIndex: m.z ?? 0, onClick: m.onClick }, node));
      }
      children = swap(children, next);
    },
    setEdit: (points, onChange) => {
      edit = points ? { points, onChange } : null;
      el.style.cursor = points ? "crosshair" : "";
      drawEdit();
    },
    onMoveEnd: (cb) => {
      moveCb = cb;
    },
    onClick: (cb) => {
      clickCb = cb;
    },
    resize: () => undefined, // the API follows its container's size
    destroy: () => {
      tip.remove();
      map.destroy();
    },
  };
}
