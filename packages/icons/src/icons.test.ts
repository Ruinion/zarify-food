import { describe, expect, it } from "vitest";
import { FLIP_IN_RTL, GLYPHS, ICON_NAMES, iconParts, iconSvg } from "./index";

const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;

describe("icons", () => {
  it("has a regular and a fill drawing of every icon, all plain path data", () => {
    expect(ICON_NAMES.length).toBeGreaterThan(50);
    for (const name of ICON_NAMES) {
      const g = GLYPHS[name];
      expect(g.r.length, name).toBeGreaterThan(0);
      expect(g.f.length, name).toBeGreaterThan(0);
      for (const w of ["regular", "fill", "duotone"] as const) {
        for (const p of iconParts(name, w)) expect(p.d, `${name} ${w}`).toMatch(PATH);
      }
    }
  });

  it("draws duotone as a faint fill under the outline, and falls back to regular", () => {
    const duo = iconParts("moped", "duotone");
    expect(duo[0]).toMatchObject({ fill: true, opacity: 0.2 });
    expect(duo.slice(1).every((p) => p.opacity === undefined)).toBe(true);
    expect(iconParts("phone", "duotone")).toEqual(iconParts("phone", "regular"));
  });

  it("draws our own dishes with Phosphor's stroke", () => {
    expect(iconParts("skewer").some((p) => p.stroke && !p.fill)).toBe(true);
    expect(iconParts("somsa", "fill")[0]).toMatchObject({ fill: true, stroke: true });
  });

  it("writes standalone SVG markup and escapes the colour", () => {
    const svg = iconSvg("map-pin", { size: 30, color: '"><script>', weight: "fill" });
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 256 256" width="30" height="30"/);
    expect(svg).not.toContain("<script>");
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("mirrors only icons that exist", () => {
    for (const n of FLIP_IN_RTL) expect(ICON_NAMES).toContain(n);
  });
});
