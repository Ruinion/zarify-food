/**
 * Fetches real restaurants, cafes, fast-food places and grocery shops in our cities from OpenStreetMap (Overpass API) and writes
 * real-venues.json next to this file. Run by .github/workflows/real-venues.yml (Overpass is not reachable from
 * every network); `node apps/api/prisma/real-venues/fetch.mjs` works anywhere with internet.
 *
 * Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright): the app must credit OSM.
 * Only facts are kept (name, address, pin, cuisine, hours, phone, website), plus a Wikimedia Commons photo where the
 * map links one; menus are not in OSM.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Centre and search radius (m), matching deploy/server/cities.sql. */
const CITIES = {
  tashkent: { lat: 41.2995, lng: 69.2401, radius: 12000 },
  samarkand: { lat: 39.6542, lng: 66.9597, radius: 7000 },
  bukhara: { lat: 39.7681, lng: 64.4556, radius: 6000 },
  kabul: { lat: 34.5553, lng: 69.2075, radius: 10000 },
  herat: { lat: 34.3529, lng: 62.204, radius: 7000 },
  "mazar-i-sharif": { lat: 36.709, lng: 67.1109, radius: 6000 },
};
/** Most places to eat and shops kept per city, and most branches of one brand. */
const PER_CITY = Number(process.env.PER_CITY ?? 40);
const PER_CITY_SHOPS = Number(process.env.PER_CITY_SHOPS ?? 25);
const PER_BRAND = 2;
/** Not places to order from: wedding halls, canteens, billiard clubs, malls, beer and hardware shops, and names that are only a category. Keep in step with real-venues.ts. */
const SKIP = /عروسی|تالار|cafet[e]?ri|university|snooker|billiard|plaza|پلازا|canteen|столовая|beer|пиво|пивн|алкогол|alcohol|строител|хозяйствен|^(restaurants?|cafe|кафе|رستورانت|رستوران)$/i;
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

async function overpass(query) {
  let last;
  // Public servers are often at capacity: go round all of them, waiting longer each round.
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, { method: "POST", body: new URLSearchParams({ data: query }), headers: { "User-Agent": "shaeen-adolt-venue-import/1.0" } });
        // A busy server can answer 200 with an XML error page, or JSON with a runtime-error remark: retry those too.
        const body = await res.text();
        const json = res.ok && body.startsWith("{") ? JSON.parse(body) : undefined;
        if (json && !/error/i.test(json.remark ?? "")) return json.elements;
        last = new Error(`${url}: HTTP ${res.status}: ${(json?.remark ?? body).slice(0, 200)}`);
        console.log(last.message);
      } catch (e) {
        last = e;
      }
      await new Promise((r) => setTimeout(r, 5_000 * (attempt + 1)));
    }
  }
  throw last;
}

/** How useful a place's data is: places with hours, cuisine, address and phone come first. */
function score(t) {
  return (
    (t.opening_hours ? 3 : 0) + (t.cuisine ? 3 : 0) + (t["addr:street"] ? 2 : 0) + (t["addr:housenumber"] ? 1 : 0) +
    (t.phone || t["contact:phone"] ? 2 : 0) + (t.website || t["contact:website"] || t["contact:instagram"] ? 1 : 0) +
    (t["name:ru"] || t["name:en"] || t["name:uz"] ? 1 : 0) + (t.brand ? 1 : 0) + (photo(t) ? 3 : 0) + (t.amenity === "restaurant" || t.shop === "supermarket" ? 1 : 0)
  );
}

/** A free photo linked on the map: a Wikimedia Commons file (CC licences), never other sites' pictures. */
function photo(t) {
  const file = t.wikimedia_commons?.startsWith("File:") ? t.wikimedia_commons.slice(5) : /commons\.wikimedia\.org\/wiki\/File:(.+)$/.exec(t.image ?? "")?.[1];
  if (file) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(decodeURIComponent(file).replace(/ /g, "_"))}?width=800`;
  if (/^https:\/\/upload\.wikimedia\.org\//.test(t.image ?? "")) return t.image;
  return undefined;
}

const names = (t) => Object.fromEntries(["ru", "uz", "en", "fa", "ps", "tg", "tr"].filter((l) => t[`name:${l}`]).map((l) => [l, t[`name:${l}`]]));

const out = {
  source: "© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright",
  fetchedAt: new Date().toISOString(),
  cities: {},
};
/** The best-documented places, at most `limit`, and at most PER_BRAND branches of one brand. */
function pick(elements, limit) {
  const places = elements
    .filter((e) => !SKIP.test(e.tags.name.trim()) && !e.tags.disused && !e.tags["disused:amenity"] && !e.tags["disused:shop"] && e.tags.opening_hours !== "closed")
    .map((e) => ({ e, s: score(e.tags) }))
    .sort((a, b) => b.s - a.s || a.e.id - b.e.id);
  const perBrand = new Map();
  const kept = [];
  for (const { e } of places) {
    const t = e.tags;
    const brand = (t.brand || t.name).trim().toLowerCase();
    if ((perBrand.get(brand) ?? 0) >= PER_BRAND) continue;
    perBrand.set(brand, (perBrand.get(brand) ?? 0) + 1);
    kept.push({
      osm: `${e.type}/${e.id}`,
      name: t.name.trim(),
      names: names(t),
      brand: t.brand,
      amenity: t.amenity,
      shop: t.shop,
      cuisine: (t.cuisine ?? "").split(/[;,]/).map((s) => s.trim().toLowerCase()).filter(Boolean),
      street: t["addr:street"],
      housenumber: t["addr:housenumber"],
      lat: e.lat ?? e.center.lat,
      lng: e.lon ?? e.center.lon,
      openingHours: t.opening_hours,
      phone: t.phone || t["contact:phone"],
      website: t.website || t["contact:website"],
      photo: photo(t),
    });
    if (kept.length >= limit) break;
  }
  return kept;
}

for (const [id, c] of Object.entries(CITIES)) {
  const around = `(around:${c.radius},${c.lat},${c.lng})`;
  const food = await overpass(`[out:json][timeout:120];nwr["amenity"~"^(restaurant|cafe|fast_food)$"]["name"]${around};out center tags;`);
  await new Promise((r) => setTimeout(r, 5000));
  const shops = await overpass(`[out:json][timeout:120];nwr["shop"~"^(supermarket|convenience|grocery|greengrocer)$"]["name"]${around};out center tags;`);
  out.cities[id] = [...pick(food, PER_CITY), ...pick(shops, PER_CITY_SHOPS)];
  console.log(`${id}: ${food.length} places to eat, ${shops.length} shops found, ${out.cities[id].length} kept`);
  await new Promise((r) => setTimeout(r, 5000));
}
const file = join(dirname(fileURLToPath(import.meta.url)), "real-venues.json");
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${file}`);
