import type { IconName } from "@zarify/icons";
import { iconElement } from "@zarify/icons/dom";

/** Markers and drawing handles look the same on every engine. Added to the page once. */
const CSS = `
.zf-marker { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; background: #fff; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,.3); color: #0D3F66; line-height: 0; cursor: default; }
.zf-marker.faded { opacity: .45; }
.zf-marker.ring-good { box-shadow: 0 0 0 3px #16a34a, 0 2px 6px rgba(0,0,0,.3); }
.zf-marker.ring-warn { box-shadow: 0 0 0 3px #d97706, 0 2px 6px rgba(0,0,0,.3); }
.zf-marker.ring-bad { box-shadow: 0 0 0 3px #dc2626, 0 2px 6px rgba(0,0,0,.3); }
.zf-vertex { width: 14px; height: 14px; box-sizing: border-box; background: #fff; border: 3px solid #d97706; border-radius: 50%; cursor: move; }
.zf-yandex-marker { transform: translate(-50%, -50%); }
.zf-yandex-tip { position: absolute; z-index: 1000; pointer-events: none; transform: translate(12px, -50%); padding: 3px 8px; border-radius: 4px; background: #fff; color: #1f2937; font: 12px/1.4 system-ui, sans-serif; white-space: nowrap; box-shadow: 0 1px 4px rgba(0,0,0,.3); }
.zf-yandex-tip[hidden] { display: none; }
`;

export function injectStyle() {
  if (typeof document === "undefined" || document.getElementById("zf-map-style")) return;
  const s = document.createElement("style");
  s.id = "zf-map-style";
  s.textContent = CSS;
  document.head.appendChild(s);
}

export function markerElement(m: { icon: IconName; label?: string; faded?: boolean; ring?: string }): HTMLElement {
  const el = document.createElement("div");
  el.className = `zf-marker${m.faded ? " faded" : ""}${m.ring ? ` ring-${m.ring}` : ""}`;
  el.appendChild(iconElement(m.icon, { size: 18 }));
  if (m.label) el.title = m.label;
  return el;
}
