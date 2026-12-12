/** Great-circle distance in km (orders are priced by road where the router answers: RouterService). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 100) / 100;
}

/** Day of week (0 = Sunday) in the given IANA time zone. */
export function weekdayIn(timeZone: string, at = new Date()): number {
  const day = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(at);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(day);
}

/** Delivery ETA window in minutes, as in the prototype: 15 + 6 min/km, 10-minute window. */
export function etaMinutes(km: number): [number, number] {
  const a = Math.round(15 + km * 6);
  return [a, a + 10];
}
