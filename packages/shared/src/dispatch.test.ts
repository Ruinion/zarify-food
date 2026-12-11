import { describe, expect, it } from "vitest";
import { dispatchScore, rankCouriers, smoothedRating } from "./dispatch";

const c = (id: string, km: number | null, more: Partial<{ inZone: boolean | null; rating: number; ratingCount: number; tried: boolean }> = {}) => ({
  id, km, inZone: null, rating: 0, ratingCount: 0, tried: false, ...more,
});
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe("courier dispatch", () => {
  it("goes by distance when nothing else differs", () => {
    expect(ids(rankCouriers([c("far", 3), c("near", 1), c("unknown", null)]))).toEqual(["near", "far", "unknown"]);
  });

  it("prefers couriers inside the order's zones", () => {
    expect(ids(rankCouriers([c("near-outside", 1, { inZone: false }), c("inside", 2.5, { inZone: true })]))).toEqual(["inside", "near-outside"]);
    // Much nearer still wins.
    expect(ids(rankCouriers([c("next-door", 0.2, { inZone: false }), c("inside", 4, { inZone: true })]))).toEqual(["next-door", "inside"]);
  });

  it("weighs the rating, smoothed while there are few", () => {
    expect(smoothedRating(0, 0)).toBe(4.5);
    expect(smoothedRating(5, 1)).toBeCloseTo(4.583, 3);
    expect(smoothedRating(3, 95)).toBeCloseTo(3.075, 3);
    // A well-rated courier a little farther away beats a poorly rated one.
    expect(ids(rankCouriers([c("poor", 1, { rating: 3, ratingCount: 40 }), c("good", 1.8, { rating: 4.9, ratingCount: 60 })]))).toEqual(["good", "poor"]);
    // One bad rating barely moves a new courier.
    expect(dispatchScore(c("new", 1, { rating: 1, ratingCount: 1 }))).toBeCloseTo(1 + (4.5 - (1 + 22.5) / 6), 6);
    // Without a position, the better rated first.
    expect(ids(rankCouriers([c("a", null, { rating: 4, ratingCount: 50 }), c("b", null, { rating: 5, ratingCount: 50 })]))).toEqual(["b", "a"]);
  });

  it("puts couriers who let the order pass last", () => {
    expect(ids(rankCouriers([c("skipped", 0.1, { tried: true, inZone: true, rating: 5, ratingCount: 99 }), c("far", 9, { inZone: false })]))).toEqual(["far", "skipped"]);
  });
});
