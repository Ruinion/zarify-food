// The phone app for the e2e suite: its web export, pointed at the suite's API, served as a single-page app.
// Also stands in for the map tile server and the address lookup (Nominatim), so no test reaches the internet.
import { execSync } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mobile = join(here, "../../../apps/mobile");
const out = join(here, "../../.cache/phone-web");
const { E2E_API_PORT, E2E_PHONE_PORT } = process.env;

if (!(process.env.E2E_REUSE_BUILD && existsSync(join(out, "index.html"))))
  execSync(`pnpm exec expo export --platform web --output-dir "${out}"`, {
    cwd: mobile,
    stdio: "inherit",
    env: { ...process.env, EXPO_PUBLIC_API_URL: `http://localhost:${E2E_API_PORT}/v1`, EXPO_NO_TELEMETRY: "1", CI: "1" },
  });

const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]);
  if (path.startsWith("/tiles/")) return void res.writeHead(200, { "Content-Type": "image/png" }).end(TILE);
  if (path.startsWith("/nominatim/")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    return void res.end(path.startsWith("/nominatim/reverse") ? JSON.stringify({ error: "Unable to geocode" }) : "[]");
  }
  let file = normalize(join(out, path));
  if (!file.startsWith(out) || !existsSync(file) || statSync(file).isDirectory()) file = join(out, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(Number(E2E_PHONE_PORT));
