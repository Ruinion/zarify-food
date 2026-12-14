import type { Vehicle } from "./courier.js";

/**
 * Which free courier gets an order first. Each candidate's score is in minutes: the time to reach the venue
 * (by road for their vehicle where the router answers, else estimated from the straight line), plus
 * penalties for a courier outside the order's delivery zones, one an admin assigned to another zone, or one who
 * often lets offers pass, and plus or minus a little per star of their customer rating against the usual one.
 * Lowest score first.
 */
export const DISPATCH_WEIGHTS = {
  /** Standing outside the venue's and the address's zones counts as this many minutes farther. */
  zonePenaltyMin: 5,
  /** Assigned by admins to a zone that is not the order's: this many minutes (orders of their zone come first). */
  homeZonePenaltyMin: 15,
  /** Each star above or below the usual rating counts as this many minutes nearer or farther. */
  minPerStar: 2,
  /** A courier with few ratings is taken as close to the usual rating: as if they had this many more of it. */
  priorRating: 4.5,
  priorCount: 5,
  /** Each tenth of offers let pass above the usual share counts as this many minutes / 10. */
  skipPenaltyMin: 10,
  /** The usual share of offers let pass, and how many offers of it a courier is taken to have already. */
  priorSkipRate: 0.2,
  priorOffers: 10,
} as const;

/** Average speeds in town, km/h, for estimates without a router (anything else an admin typed counts as a car). */
export const VEHICLE_SPEED_KMH: Record<Vehicle, number> = { foot: 5, bike: 14, scooter: 22, car: 25 };
/** Roads are about this much longer than the straight line. */
export const ROAD_DETOUR = 1.3;
/** Longest delivery (venue to address, km) a courier on foot or by bike is offered while others are free. */
export const VEHICLE_MAX_DELIVERY_KM: Partial<Record<Vehicle, number>> = { foot: 3, bike: 8 };

const vehicleOf = (v: string | null | undefined): Vehicle => (v === "foot" || v === "bike" || v === "scooter" ? v : "car");

/** Minutes to cover a straight-line distance by road on this vehicle. */
export function estimateMinutes(straightKm: number, vehicle: string | null | undefined): number {
  return (straightKm * ROAD_DETOUR * 60) / VEHICLE_SPEED_KMH[vehicleOf(vehicle)];
}

/** Whether a delivery this long suits the vehicle. */
export function vehicleSuits(vehicle: string | null | undefined, deliveryKm: number): boolean {
  const max = VEHICLE_MAX_DELIVERY_KM[vehicleOf(vehicle)];
  return max == null || deliveryKm <= max;
}

export interface DispatchCandidate {
  /** Minutes to reach the venue; null when the courier's position is unknown or stale. */
  minutes: number | null;
  /** Whether the courier is inside the venue's or the address's zone; null when the city has no zones to compare. */
  inZone: boolean | null;
  /** Whether the zone admins assigned the courier to is one of the order's; null when they have none. */
  homeZone: boolean | null;
  /** Average customer rating of the courier (1–5) and how many ratings it is from. */
  rating: number;
  ratingCount: number;
  /** Offers made to the courier lately, and how many of them they let pass (skipped or let run out). */
  offers: number;
  skipped: number;
  /** The delivery is longer than their vehicle suits. */
  outOfRange: boolean;
  /** The courier already let this order pass once. */
  tried: boolean;
}

/** The rating dispatch goes by: the average, pulled towards the usual rating while there are few. */
export function smoothedRating(rating: number, count: number, w = DISPATCH_WEIGHTS): number {
  if (count <= 0) return w.priorRating;
  return (rating * count + w.priorRating * w.priorCount) / (count + w.priorCount);
}

/** The share of offers the courier lets pass, pulled towards the usual share while there are few. */
export function smoothedSkipRate(offers: number, skipped: number, w = DISPATCH_WEIGHTS): number {
  return (Math.max(0, skipped) + w.priorSkipRate * w.priorOffers) / (Math.max(0, offers) + w.priorOffers);
}

/** The candidate's score in minutes (Infinity without a known position). */
export function dispatchScore(c: DispatchCandidate, w = DISPATCH_WEIGHTS): number {
  if (c.minutes == null) return Number.POSITIVE_INFINITY;
  return (
    c.minutes +
    (c.inZone === false ? w.zonePenaltyMin : 0) +
    (c.homeZone === false ? w.homeZonePenaltyMin : 0) -
    (smoothedRating(c.rating, c.ratingCount, w) - w.priorRating) * w.minPerStar +
    (smoothedSkipRate(c.offers, c.skipped, w) - w.priorSkipRate) * w.skipPenaltyMin
  );
}

/**
 * The order to offer to: couriers who haven't let this order pass come first, then those whose vehicle suits
 * the delivery; then the lowest score; couriers with no known position come last, the better rated first.
 */
export function rankCouriers<T extends DispatchCandidate>(list: readonly T[], w = DISPATCH_WEIGHTS): T[] {
  return list
    .map((c) => ({ c, score: dispatchScore(c, w), stars: smoothedRating(c.rating, c.ratingCount, w) }))
    .sort((a, b) => Number(a.c.tried) - Number(b.c.tried) || Number(a.c.outOfRange) - Number(b.c.outOfRange) || a.score - b.score || b.stars - a.stars)
    .map((x) => x.c);
}
