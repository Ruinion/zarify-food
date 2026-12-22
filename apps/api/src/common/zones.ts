import type { PrismaClient } from "@prisma/client";
import { cityTariff, inPolygon, type LatLng, type Tariff } from "@zarify/shared";

export interface DeliveryArea {
  tariff: Tariff;
  zoneId: string | null;
  /** null: a zone covers the point, whatever the distance. */
  maxKm: number | null;
}

/**
 * The tariff for a delivery to `point`: its zone's (else the city's), or null when the city has zones and none covers it.
 * Without zones only the distance limits deliveries: `maxKm` from the venue, checked with `reaches`.
 */
export async function deliveryTariffAt(
  prisma: Pick<PrismaClient, "deliveryZone">,
  city: { id: string; tariff: unknown; maxDeliveryKm: number },
  point: LatLng,
): Promise<DeliveryArea | null> {
  const zones = await prisma.deliveryZone.findMany({ where: { cityId: city.id, active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  const base = cityTariff(city.tariff as Partial<Tariff> | null);
  if (!zones.length) return { tariff: base, zoneId: null, maxKm: city.maxDeliveryKm };
  const zone = zones.find((z) => inPolygon(point, z.polygon as LatLng[]));
  if (!zone) return null;
  return { tariff: zone.tariff ? cityTariff(zone.tariff as Partial<Tariff>) : base, zoneId: zone.id, maxKm: null };
}

/** Whether a venue `km` away (straight line) delivers to a point in this area. */
export const reaches = (area: DeliveryArea | null, km: number): area is DeliveryArea => !!area && (area.maxKm == null || km <= area.maxKm);
