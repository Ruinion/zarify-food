import { Controller, Get, Query } from "@nestjs/common";
import { Auth } from "../auth/auth.guard";
import type { MapProvider } from "@prisma/client";
import { LOCALES } from "@zarify/shared";
import { z } from "zod";
import { distanceKm } from "../common/geo";
import { parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { GeocoderService } from "./geocoder.service";
import { profileFor, RouterService } from "./router.service";

/** "lat,lng" */
const point = z
  .string()
  .regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/, "point_invalid")
  .transform((s) => {
    const [lat, lng] = s.split(",").map(Number) as [number, number];
    return { lat, lng };
  })
  .refine((p) => Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180, "point_invalid");

const lang = z.enum(LOCALES).default("ru");

/** Address lookup for the map pickers, by the city's map provider. Open to everyone: customers pick an address before signing in. */
@Controller("geo")
export class GeoController {
  constructor(
    private readonly geo: GeocoderService,
    private readonly prisma: PrismaService,
    private readonly router: RouterService,
  ) {}

  /**
   * The road from `from` to `to` for the way `vehicle` travels (couriers' maps: their way to the venue or to
   * the customer). `road: false` when the router is off or not answering: the app draws a straight line.
   */
  @Get("route")
  @Auth()
  async route(@Query() q: unknown) {
    const p = parse(z.object({ from: point, to: point, vehicle: z.enum(["foot", "bike", "scooter", "car"]).optional() }), q);
    const r = await this.router.route([p.from, p.to], profileFor(p.vehicle));
    if (r) return { road: true, ...r };
    return { road: false, points: [[p.from.lat, p.from.lng], [p.to.lat, p.to.lng]], distanceKm: Math.round(distanceKm(p.from, p.to) * 100) / 100, minutes: null };
  }

  /** The address at a point: `{street, label, lat, lng}` (street empty when nothing is there). */
  @Get("reverse")
  async reverse(@Query() q: unknown) {
    const p = parse(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), city: z.string().max(40).optional(), lang }), q);
    const city = await this.city(p.city, p);
    const r = await this.geo.reverse(city?.mapProvider ?? "osm", p.lat, p.lng, p.lang);
    return r ?? { street: "", label: "", lat: p.lat, lng: p.lng };
  }

  /** Addresses matching a text, near the city's centre when `city` is given. */
  @Get("search")
  async search(@Query() q: unknown) {
    const p = parse(z.object({ q: z.string().trim().min(3).max(120), city: z.string().max(40).optional(), lang }), q);
    const city = p.city ? await this.city(p.city) : null;
    return this.geo.search(city?.mapProvider ?? "osm", p.q, p.lang, city ?? undefined);
  }

  /** The named city, else (with a point) the nearest active one. */
  private async city(id: string | undefined, at?: { lat: number; lng: number }): Promise<{ lat: number; lng: number; mapProvider: MapProvider } | null> {
    const select = { lat: true, lng: true, mapProvider: true } as const;
    if (id) return this.prisma.city.findUnique({ where: { id }, select });
    if (!at) return null;
    const all = await this.prisma.city.findMany({ where: { active: true }, select });
    return all.sort((a, b) => distanceKm(at, a) - distanceKm(at, b))[0] ?? null;
  }
}
