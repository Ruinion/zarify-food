import { GLYPHS, type IconName } from "./glyphs";

export { GLYPHS, ICON_NAMES, type Glyph, type IconName } from "./glyphs";

/** regular: outline; fill: solid (active tab, rating star); duotone: outline over a 20% fill (empty screens, food categories). */
export type IconWeight = "regular" | "fill" | "duotone";

/** One path of an icon on the 256×256 grid. Draw `fill` parts filled, `stroke` parts with a 16-unit round stroke. */
export type IconPart = { d: string; fill: boolean; stroke: boolean; opacity?: number };

export const VIEWBOX = "0 0 256 256";
export const STROKE_WIDTH = 16;

/** Icons that point along the reading direction: drawn mirrored in Farsi. */
export const FLIP_IN_RTL: ReadonlySet<IconName> = new Set<IconName>([
  "arrow-left", "arrow-right", "caret-left", "caret-right", "paper-plane-right", "sign-in", "sign-out",
]);

/** The icon's paths in a weight; an icon without a duotone drawing falls back to regular. */
export function iconParts(name: IconName, weight: IconWeight = "regular"): IconPart[] {
  const g = GLYPHS[name];
  const raw = weight === "fill" ? g.f : weight === "duotone" ? (g.d ?? g.r) : g.r;
  return raw.map((p) => {
    switch (p[0]) {
      case "~": return { d: p.slice(1), fill: true, stroke: false, opacity: 0.2 };
      case "|": return { d: p.slice(1), fill: false, stroke: true };
      case "#": return { d: p.slice(1), fill: true, stroke: true };
      default: return { d: p, fill: true, stroke: false };
    }
  });
}

export type IconSvgOptions = { size?: number; color?: string; weight?: IconWeight; flip?: boolean };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The icon as SVG markup, for places that take an HTML string. */
export function iconSvg(name: IconName, { size = 24, color = "currentColor", weight = "regular", flip }: IconSvgOptions = {}): string {
  const c = esc(color);
  const paths = iconParts(name, weight).map((p) =>
    `<path d="${p.d}" fill="${p.fill ? c : "none"}"${p.opacity ? ` fill-opacity="${p.opacity}"` : ""}${p.stroke ? ` stroke="${c}" stroke-width="${STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"` : ""}/>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}" width="${size}" height="${size}" aria-hidden="true" focusable="false"${flip ? ` style="transform:scaleX(-1)"` : ""}>${paths}</svg>`;
}
