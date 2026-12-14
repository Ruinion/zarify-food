import { type IconName, type IconWeight, iconParts, STROKE_WIDTH, VIEWBOX } from "./index";

const NS = "http://www.w3.org/2000/svg";

/** The icon as an <svg> element, for code that builds the page by hand (map markers). Coloured by CSS `color`. */
export function iconElement(name: IconName, { size = 18, weight = "regular" }: { size?: number; weight?: IconWeight } = {}): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", VIEWBOX);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const p of iconParts(name, weight)) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", p.d);
    path.setAttribute("fill", p.fill ? "currentColor" : "none");
    if (p.opacity) path.setAttribute("fill-opacity", String(p.opacity));
    if (p.stroke) {
      path.setAttribute("stroke", "currentColor");
      path.setAttribute("stroke-width", String(STROKE_WIDTH));
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
    }
    svg.appendChild(path);
  }
  return svg;
}
