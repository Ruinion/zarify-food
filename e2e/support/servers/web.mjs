// The web admin and venue panel for the e2e suite: a production build pointed at the suite's API.
import { execSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "../../../apps/web");
const dist = ".next-e2e";
const env = { ...process.env, NEXT_PUBLIC_API_URL: `http://localhost:${process.env.E2E_API_PORT}/v1`, NEXT_DIST_DIR: dist, NEXT_TELEMETRY_DISABLED: "1" };
// E2E_REUSE_BUILD=1 skips the build when one exists (faster reruns while the web app is unchanged).
if (!(process.env.E2E_REUSE_BUILD && existsSync(join(web, dist, "BUILD_ID")))) execSync("pnpm exec next build", { cwd: web, env, stdio: "inherit" });

const child = spawn("pnpm", ["exec", "next", "start", "--port", process.env.E2E_WEB_PORT], { cwd: web, env, stdio: "inherit" });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
child.on("exit", (code) => process.exit(code ?? 0));
