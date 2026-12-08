import { describe, expect, it } from "vitest";
import { fitView } from "./fit";

describe("fitView", () => {
  it("centres between the points and zooms so they fit", () => {
    const v = fitView([{ lat: 39.65, lng: 66.95 }, { lat: 39.66, lng: 66.97 }], 400, 300);
    expect(v.center.lat).toBeCloseTo(39.655);
    expect(v.center.lng).toBeCloseTo(66.96);
    expect(v.zoom).toBe(14);
    // A wider spread: lower zoom; a single spot: the cap.
    expect(fitView([{ lat: 39, lng: 66 }, { lat: 41, lng: 70 }], 400, 300).zoom).toBeLessThan(9);
    expect(fitView([{ lat: 39.65, lng: 66.95 }], 400, 300, 40, 16).zoom).toBe(16);
  });
});
