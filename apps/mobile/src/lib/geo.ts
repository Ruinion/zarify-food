/** Straight-line km; the server computes the authoritative distance and fee at checkout. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The place closest to a point; undefined when there are none. */
export function nearest<P extends { lat: number; lng: number }>(places: P[], at: { lat: number; lng: number }): P | undefined {
  return [...places].sort((a, b) => distanceKm(at, a) - distanceKm(at, b))[0];
}

/** Prototype ETA rule: 15 min + 6 min per km, as a 10-minute window. */
export function etaWindow(km: number): [number, number] {
  const a = Math.round(15 + km * 6);
  return [a, a + 10];
}
