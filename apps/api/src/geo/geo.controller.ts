import { Controller, Get, Query } from "@nestjs/common";
import { z } from "zod";
import { parse } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { GeocoderService } from "./geocoder.service";

const lang = z.enum(["ru", "en", "uz", "fa"]).default("ru");

/** Address lookup for the map pickers. Open to everyone: customers pick an address before signing in. */
@Controller("geo")
export class GeoController {
  constructor(
    private readonly geo: GeocoderService,
    private readonly prisma: PrismaService,
  ) {}

  /** The address at a point: `{street, label, lat, lng}` or null. */
  @Get("reverse")
  reverse(@Query() q: unknown) {
    const p = parse(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), lang }), q);
    return this.geo.reverse(p.lat, p.lng, p.lang).then((r) => r ?? { street: "", label: "", lat: p.lat, lng: p.lng });
  }

  /** Addresses matching a text, near the city's centre when `city` is given. */
  @Get("search")
  async search(@Query() q: unknown) {
    const p = parse(z.object({ q: z.string().trim().min(3).max(120), city: z.string().max(40).optional(), lang }), q);
    const city = p.city ? await this.prisma.city.findUnique({ where: { id: p.city }, select: { lat: true, lng: true } }) : null;
    return this.geo.search(p.q, p.lang, city ?? undefined);
  }
}
