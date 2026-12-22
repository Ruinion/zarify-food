// The API for the e2e suite: brings its own database up to date (created on the first run), seeds the demo
// catalog, then serves. Nothing is dropped or truncated: the test data accumulates between runs and the
// fixtures cope with it; drop the database yourself for a clean slate.
import { execSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "../../../apps/api");
const { DATABASE_URL, E2E_API_PORT, E2E_PHONE_PORT } = process.env;
if (!/_e2e\b|zarify_e2e/.test(DATABASE_URL ?? "")) throw new Error(`Refusing to seed test data into a database that is not an e2e one: ${DATABASE_URL}`);

const env = { ...process.env, DATABASE_URL };
execSync("pnpm exec prisma migrate deploy", { cwd: api, env, stdio: "inherit" });
execSync("node -r @swc-node/register prisma/seed.ts", { cwd: api, env, stdio: "inherit" });

const fake = `http://localhost:${E2E_PHONE_PORT}`;
const child = spawn(process.execPath, ["-r", "@swc-node/register", "src/main.ts"], {
  cwd: api,
  stdio: "inherit",
  env: {
    ...env,
    PORT: E2E_API_PORT,
    JWT_SECRET: "e2e-secret",
    OTP_DEV_CODE: "1234",
    RATE_LIMITS: "off",
    PUSH: "off",
    UNANSWERED_ORDERS: "off", // the fixtures' new orders stay new, however long the run takes
    // Map tiles and address lookups come from the phone app's test server, never from the internet.
    OSM_TILE_URL: `${fake}/tiles/{z}/{x}/{y}.png`,
    NOMINATIM_URL: `${fake}/nominatim`,
    NOMINATIM_MIN_GAP_MS: "0",
    YANDEX_MAPS_JS_KEY: "",
    YANDEX_GEOCODER_KEY: "",
    UPLOAD_DIR: mkdtempSync(join(tmpdir(), "zarify-e2e-uploads-")),
  },
});
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
child.on("exit", (code) => process.exit(code ?? 0));
