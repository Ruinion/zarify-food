import type { PrismaClient } from "@prisma/client";
import { cityTariff, inPolygon, type LatLng, type Tariff } from "@zarify/shared";

/** The tariff for a delivery to `point`: its zone's (else the city's), or null when the city has zones and none covers it. */
export async function deliveryTariffAt(
  prisma: Pick<PrismaClient, "deliveryZone">,
  city: { id: string; tariff: unknown },
  point: LatLng,
): Promise<{ tariff: Tariff; zoneId: string | null } | null> {
  const zones = await prisma.deliveryZone.findMany({ where: { cityId: city.id, active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  const base = cityTariff(city.tariff as Partial<Tariff> | null);
  if (!zones.length) return { tariff: base, zoneId: null };
  const zone = zones.find((z) => inPolygon(point, z.polygon as LatLng[]));
  if (!zone) return null;
  return { tariff: zone.tariff ? cityTariff(zone.tariff as Partial<Tariff>) : base, zoneId: zone.id };
}
