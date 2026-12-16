import { Injectable } from "@nestjs/common";
import type { CourierBonus } from "@prisma/client";
import { bonusActive, courierBonus, localTime } from "@zarify/shared";
import { PrismaService } from "../common/prisma.service";

/** A bonus running now, as couriers see it. */
export interface LiveBonus {
  id: string;
  kind: "peak" | "weather";
  amount: number;
  /** When it stops (null: until an admin switches it off). */
  until: Date | null;
}

/**
 * Peak-hour and bad-weather bonuses for Shaeen Adolt couriers, per city (admin web → Cities → Courier bonuses).
 * The bonus is fixed on an order when a Shaeen Adolt courier takes it, so a courier knows what they get when they
 * accept, and is paid with the delivery.
 */
@Injectable()
export class BonusService {
  constructor(private readonly prisma: PrismaService) {}

  /** Rules that may apply now or later (switched-off and finished weather bonuses left out). */
  private rules(cityId: string, now = new Date()): Promise<CourierBonus[]> {
    return this.prisma.courierBonus.findMany({
      where: { cityId, active: true, OR: [{ kind: "peak" }, { kind: "weather", OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
      orderBy: { createdAt: "asc" },
    });
  }

  /** The bonus per delivery for an order of this city taken at `at`. */
  async bonusFor(cityId: string, at = new Date()): Promise<number> {
    const city = await this.prisma.city.findUnique({ where: { id: cityId }, select: { timezone: true } });
    if (!city) return 0;
    return courierBonus(await this.rules(cityId, at), at, city.timezone);
  }

  /** Bonuses running now in a city, with when each ends. */
  async live(cityId: string | null | undefined, now = new Date()): Promise<LiveBonus[]> {
    if (!cityId) return [];
    const city = await this.prisma.city.findUnique({ where: { id: cityId }, select: { timezone: true } });
    if (!city) return [];
    return (await this.rules(cityId, now))
      .filter((r) => bonusActive(r, now, city.timezone))
      .map((r) => ({ id: r.id, kind: r.kind, amount: r.amount, until: r.kind === "weather" ? r.endsAt : peakEnd(r, now, city.timezone) }));
  }
}

/** When a running peak window ends. */
function peakEnd(r: Pick<CourierBonus, "fromMin" | "toMin">, now: Date, timeZone: string): Date {
  const { time } = localTime(now, timeZone);
  const m = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const left = (r.toMin - m + 1440) % 1440 || 1440;
  const end = new Date(now.getTime() + left * 60_000);
  end.setSeconds(0, 0);
  return end;
}
