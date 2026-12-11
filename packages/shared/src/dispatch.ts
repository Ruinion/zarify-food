/**
 * Which free courier gets an order first. Each candidate's score is in kilometres: the distance to the venue,
 * plus a penalty when the courier is outside the venue's and the address's delivery zones, plus (or minus)
 * a little per star of their customer rating against the usual one. Lowest score first.
 */
export const DISPATCH_WEIGHTS = {
  /** A courier outside the order's zones counts as this much farther away. */
  zonePenaltyKm: 2,
  /** Each star above or below the usual rating counts as this much nearer or farther. */
  kmPerStar: 1,
  /** A courier with few ratings is taken as close to the usual rating: as if they had this many more of it. */
  priorRating: 4.5,
  priorCount: 5,
} as const;

export interface DispatchCandidate {
  /** Kilometres to the venue; null when the courier's position is unknown or stale. */
  km: number | null;
  /** Whether the courier is inside the venue's or the address's zone; null when the city has no zones to compare. */
  inZone: boolean | null;
  /** Average customer rating of the courier (1–5) and how many ratings it is from. */
  rating: number;
  ratingCount: number;
  /** The courier already let this order pass once. */
  tried: boolean;
}

/** The rating dispatch goes by: the average, pulled towards the usual rating while there are few. */
export function smoothedRating(rating: number, count: number, w = DISPATCH_WEIGHTS): number {
  if (count <= 0) return w.priorRating;
  return (rating * count + w.priorRating * w.priorCount) / (count + w.priorCount);
}

/** The candidate's score in kilometres (Infinity without a known position). */
export function dispatchScore(c: DispatchCandidate, w = DISPATCH_WEIGHTS): number {
  if (c.km == null) return Number.POSITIVE_INFINITY;
  return c.km + (c.inZone === false ? w.zonePenaltyKm : 0) - (smoothedRating(c.rating, c.ratingCount, w) - w.priorRating) * w.kmPerStar;
}

/**
 * The order to offer to: couriers who haven't let this order pass come first; then the lowest score;
 * couriers with no known position come last, the better rated first.
 */
export function rankCouriers<T extends DispatchCandidate>(list: readonly T[], w = DISPATCH_WEIGHTS): T[] {
  return list
    .map((c) => ({ c, score: dispatchScore(c, w), stars: smoothedRating(c.rating, c.ratingCount, w) }))
    .sort((a, b) => Number(a.c.tried) - Number(b.c.tried) || a.score - b.score || b.stars - a.stars)
    .map((x) => x.c);
}
