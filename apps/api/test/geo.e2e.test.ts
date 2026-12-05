import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "./helpers";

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
    if (url.pathname === "/reverse") {
      if (Number(url.searchParams.get("lat")) > 80) return void res.end(JSON.stringify({ error: "Unable to geocode" }));
      return void res.end(JSON.stringify({ lat: url.searchParams.get("lat"), lon: url.searchParams.get("lon"), display_name: "5, улица Пушкина, Самарканд", address: { road: "улица Пушкина", house_number: "5", suburb: "Центр", city: "Самарканд" } }));
    }
    res.end(JSON.stringify([{ lat: "39.65", lon: "66.96", name: "Регистан", address: { pedestrian: "Регистан", city: "Самарканд" } }]));
  });
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.GEOCODER_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  process.env.GEOCODER_MIN_GAP_MS = "0";
  ({ app, prisma } = await setupApp());
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fake?.close();
  delete process.env.GEOCODER_URL;
});

describe("geo", () => {
  it("looks up addresses through the geocoder, caches them and reports when it is down", async () => {
    const server = app.getHttpServer();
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
