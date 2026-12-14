import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_TARIFF } from "@zarify/shared";
import { DEMO } from "../prisma/seed";
import { login, setupApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaClient;
let fake: Server;
const calls: URL[] = [];
let down = false;

beforeAll(async () => {
  // A stand-in for Nominatim.
  fake = createServer((req, res) => {
    const url = new URL(req.url!, "http://x");
    calls.push(url);
    if (down) return void res.writeHead(502).end();
    res.setHeader("Content-Type", "application/json");
    if (url.pathname.startsWith("/yandex/v1")) {
      if (url.searchParams.get("apikey") !== "geo-key") return void res.writeHead(403).end();
      const member = (name: string, pos: string, parts: [string, string][]) => ({
        GeoObject: { name, description: "Ташкент, Узбекистан", Point: { pos }, metaDataProperty: { GeocoderMetaData: { Address: { Components: parts.map(([kind, n]) => ({ kind, name: n })) } } } },
      });
      const hit = member("улица Амира Темура, 1", "69.2797 41.3111", [["country", "Узбекистан"], ["locality", "Ташкент"], ["street", "улица Амира Темура"], ["house", "1"]]);
      return void res.end(JSON.stringify({ response: { GeoObjectCollection: { featureMember: [hit] } } }));
    }
    if (url.pathname === "/reverse") {
      if (Number(url.searchParams.get("lat")) > 80) return void res.end(JSON.stringify({ error: "Unable to geocode" }));
      return void res.end(JSON.stringify({ lat: url.searchParams.get("lat"), lon: url.searchParams.get("lon"), display_name: "5, улица Пушкина, Самарканд", address: { road: "улица Пушкина", house_number: "5", suburb: "Центр", city: "Самарканд" } }));
    }
    res.end(JSON.stringify([{ lat: "39.65", lon: "66.96", name: "Регистан", address: { pedestrian: "Регистан", city: "Самарканд" } }]));
  });
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.GEOCODER_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  process.env.GEOCODER_MIN_GAP_MS = "0";
  process.env.YANDEX_GEOCODER_URL = `${process.env.GEOCODER_URL}/yandex/v1`;
  process.env.YANDEX_GEOCODER_KEY = "geo-key";
  process.env.YANDEX_MAPS_JS_KEY = "js-key";
  ({ app, prisma } = await setupApp());
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fake?.close();
  for (const k of ["GEOCODER_URL", "YANDEX_GEOCODER_URL", "YANDEX_GEOCODER_KEY", "YANDEX_MAPS_JS_KEY"]) delete process.env[k];
});

describe("geo", () => {
  it("draws and looks up each city with its own map provider", async () => {
    const server = app.getHttpServer();
    const admin = await login(app, DEMO.admin);
    expect((await admin.get("/v1/admin/map-providers").expect(200)).body).toEqual([
      { id: "osm", maps: true, lookup: true },
      { id: "yandex", maps: true, lookup: true },
    ]);
    await admin
      .post("/v1/admin/cities", { id: "tashkent", name: { ru: "Ташкент" }, currency: "UZS", timezone: "Asia/Tashkent", phoneCode: "+998", lat: 41.31, lng: 69.28, tariff: DEFAULT_TARIFF, mapProvider: "yandex" })
      .expect(201);
    await admin.post("/v1/admin/cities", { id: "bad", name: { ru: "X" }, currency: "UZS", timezone: "Asia/Tashkent", phoneCode: "+998", lat: 1, lng: 1, tariff: DEFAULT_TARIFF, mapProvider: "google" }).expect(400);

    const cities = (await request(server).get("/v1/cities").expect(200)).body as { id: string; mapProvider: string; map: { provider: string; yandex?: { apiKey: string }; tiles: { url: string } } }[];
    const tash = cities.find((c) => c.id === "tashkent")!;
    expect(tash.map).toMatchObject({ provider: "yandex", yandex: { apiKey: "js-key" } });
    // Raster tiles are always there: the app falls back to them if Yandex won't load.
    expect(tash.map.tiles.url).toContain("{z}");
    const sam = cities.find((c) => c.id === "samarkand")!;
    expect(sam).toMatchObject({ mapProvider: "osm", map: { provider: "osm" } });
    expect(sam.map.yandex).toBeUndefined();

    // Tashkent's addresses come from Yandex, by name or by the nearest city.
    calls.length = 0;
    const found = (await request(server).get(`/v1/geo/search?q=${encodeURIComponent("Амира Темура")}&city=tashkent&lang=ru`).expect(200)).body;
    expect(found).toEqual([{ street: "улица Амира Темура, 1", label: "Ташкент, Узбекистан", lat: 41.3111, lng: 69.2797 }]);
    expect(calls[0]!.pathname).toBe("/yandex/v1/");
    expect(calls[0]!.searchParams.get("ll")).toBe("69.28,41.31");
    expect(calls[0]!.searchParams.get("lang")).toBe("ru_RU");
    const near = (await request(server).get("/v1/geo/reverse?lat=41.3&lng=69.27&lang=fa").expect(200)).body;
    expect(near.street).toBe("улица Амира Темура، 1");
    // Yandex has no Persian; coordinates go longitude first.
    expect(calls[1]!.searchParams.get("lang")).toBe("en_US");
    expect(calls[1]!.searchParams.get("geocode")).toBe("69.27,41.3");
    // Yandex has no Tajik either: Tajik readers get Russian. Turkish is its own.
    await request(server).get("/v1/geo/reverse?lat=41.3&lng=69.27&lang=tg").expect(200);
    expect(calls[2]!.searchParams.get("lang")).toBe("ru_RU");
    await request(server).get("/v1/geo/reverse?lat=41.3&lng=69.27&lang=tr").expect(200);
    expect(calls[3]!.searchParams.get("lang")).toBe("tr_TR");
    // Back to OpenStreetMap: Nominatim again.
    await admin.patch("/v1/admin/cities/tashkent", { mapProvider: "osm" }).expect(200);
    await request(server).get("/v1/geo/reverse?lat=41.29&lng=69.27&city=tashkent").expect(200);
    expect(calls[4]!.pathname).toBe("/reverse");
    await admin.patch("/v1/admin/cities/tashkent", { active: false }).expect(200);
  });

  it("looks up addresses through the geocoder, caches them and reports when it is down", async () => {
    const server = app.getHttpServer();
    calls.length = 0;
    const r = (await request(server).get("/v1/geo/reverse?lat=39.6522&lng=66.9605&lang=ru").expect(200)).body;
    expect(r).toEqual({ street: "улица Пушкина, 5", label: "Центр, Самарканд", lat: 39.6522, lng: 66.9605 });
    expect(calls[0]!.searchParams.get("format")).toBe("jsonv2");
    // The same point (to about a metre) is answered from the cache.
    await request(server).get("/v1/geo/reverse?lat=39.652201&lng=66.9605&lang=ru").expect(200);
    expect(calls).toHaveLength(1);
    // Nothing there: an empty street.
    expect((await request(server).get("/v1/geo/reverse?lat=85&lng=0").expect(200)).body.street).toBe("");
    await request(server).get("/v1/geo/reverse?lat=100&lng=0").expect(400);

    const found = (await request(server).get(`/v1/geo/search?q=${encodeURIComponent("Регистан")}&city=samarkand&lang=en`).expect(200)).body;
    expect(found).toEqual([{ street: "Регистан", label: "Самарканд", lat: 39.65, lng: 66.96 }]);
    const s = calls.at(-1)!;
    expect(s.searchParams.get("bounded")).toBe("1");
    expect(s.searchParams.get("viewbox")).toBeTruthy();
    await request(server).get("/v1/geo/search?q=ab").expect(400);

    down = true;
    expect((await request(server).get("/v1/geo/reverse?lat=39.7&lng=66.9").expect(503)).body.code).toBe("geocoder_unavailable");
  });
});
