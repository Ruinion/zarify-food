import { describe, expect, it } from "vitest";
import { dispatchScore, estimateMinutes, rankCouriers, smoothedRating, smoothedSkipRate, vehicleSuits } from "./dispatch";

type C = Parameters<typeof dispatchScore>[0] & { id: string };
const c = (id: string, minutes: number | null, more: Partial<C> = {}): C => ({
  id, minutes, inZone: null, homeZone: null, rating: 0, ratingCount: 0, offers: 0, skipped: 0, outOfRange: false, tried: false, ...more,
});
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe("courier dispatch", () => {
  it("goes by time to the venue when nothing else differs", () => {
    expect(ids(rankCouriers([c("far", 9), c("near", 3), c("unknown", null)]))).toEqual(["near", "far", "unknown"]);
  });

  it("estimates the time by vehicle without a router", () => {
    expect(estimateMinutes(1, "foot")).toBeCloseTo(15.6, 5);
    expect(estimateMinutes(1, "car")).toBeCloseTo(3.12, 5);
    expect(estimateMinutes(1, "camel")).toBe(estimateMinutes(1, "car"));
    expect(vehicleSuits("foot", 3)).toBe(true);
    expect(vehicleSuits("foot", 3.1)).toBe(false);
    expect(vehicleSuits("bike", 8)).toBe(true);
    expect(vehicleSuits("car", 40)).toBe(true);
  });

  it("prefers couriers inside the order's zones, and those assigned to them", () => {
    expect(ids(rankCouriers([c("near-outside", 2, { inZone: false }), c("inside", 6, { inZone: true })]))).toEqual(["inside", "near-outside"]);
    // Much nearer still wins.
    expect(ids(rankCouriers([c("next-door", 0.5, { inZone: false }), c("inside", 9, { inZone: true })]))).toEqual(["next-door", "inside"]);
    // A courier of another zone gets the order only when nobody of its zone is anywhere near.
    expect(ids(rankCouriers([c("other-zone", 2, { homeZone: false }), c("this-zone", 12, { homeZone: true })]))).toEqual(["this-zone", "other-zone"]);
    expect(ids(rankCouriers([c("other-zone", 2, { homeZone: false }), c("this-zone", 25, { homeZone: true })]))).toEqual(["other-zone", "this-zone"]);
  });

  it("weighs the rating, smoothed while there are few", () => {
    expect(smoothedRating(0, 0)).toBe(4.5);
    expect(smoothedRating(5, 1)).toBeCloseTo(4.583, 3);
    expect(ids(rankCouriers([c("poor", 3, { rating: 3, ratingCount: 40 }), c("good", 5, { rating: 4.9, ratingCount: 60 })]))).toEqual(["good", "poor"]);
    // One bad rating barely moves a new courier.
    expect(dispatchScore(c("new", 3, { rating: 1, ratingCount: 1 }))).toBeCloseTo(3 + (4.5 - (1 + 22.5) / 6) * 2, 6);
    // Without a position, the better rated first.
    expect(ids(rankCouriers([c("a", null, { rating: 4, ratingCount: 50 }), c("b", null, { rating: 5, ratingCount: 50 })]))).toEqual(["b", "a"]);
  });

  it("weighs how often a courier lets offers pass", () => {
    expect(smoothedSkipRate(0, 0)).toBeCloseTo(0.2, 6);
    expect(smoothedSkipRate(90, 81)).toBeCloseTo(0.83, 6);
    // Nine skips in ten: a few minutes farther.
    expect(ids(rankCouriers([c("skipper", 3, { offers: 40, skipped: 36 }), c("steady", 6, { offers: 40, skipped: 2 })]))).toEqual(["steady", "skipper"]);
    expect(ids(rankCouriers([c("skipper", 3, { offers: 40, skipped: 36 }), c("steady", 15, { offers: 40, skipped: 2 })]))).toEqual(["skipper", "steady"]);
  });

  it("puts couriers whose vehicle doesn't suit the delivery after the others, and those who let it pass last", () => {
    expect(ids(rankCouriers([c("walker", 1, { outOfRange: true }), c("driver", 10)]))).toEqual(["driver", "walker"]);
    expect(ids(rankCouriers([c("skipped", 0.1, { tried: true, rating: 5, ratingCount: 99 }), c("walker", 9, { outOfRange: true })]))).toEqual(["walker", "skipped"]);
  });
});
