import { defineConfig, devices } from "@playwright/test";
import { API, API_PORT, DATABASE_URL, PHONE, PHONE_PORT, WEB, WEB_PORT } from "./support/env";

const env = { DATABASE_URL, E2E_API_PORT: String(API_PORT), E2E_WEB_PORT: String(WEB_PORT), E2E_PHONE_PORT: String(PHONE_PORT) };
// Builds take minutes; a server already listening is reused unless CI is set.
const reuse = !process.env.CI;

export default defineConfig({
  testDir: "tests",
  outputDir: ".cache/test-results",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["./support/reporter.ts"], ["html", { open: "never", outputFolder: ".cache/report" }]],
  use: { trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "setup", testMatch: /fixtures\.setup\.ts/ },
    { name: "phone", testMatch: /phone\.spec\.ts/, dependencies: ["setup"], use: { ...devices["Pixel 7"], baseURL: PHONE } },
    { name: "web", testMatch: /web\.spec\.ts/, dependencies: ["setup"], use: { viewport: { width: 1400, height: 900 }, baseURL: WEB } },
    // After the translation checks, so that the people and venues these tests make are not on the checked screens.
    { name: "journeys", testMatch: /journeys\/.*\.spec\.ts/, dependencies: ["phone", "web"] },
  ],
  webServer: [
    { command: "node support/servers/phone.mjs", url: `${PHONE}/index.html`, env, reuseExistingServer: reuse, timeout: 600_000 },
    { command: "node support/servers/api.mjs", url: `${API}/cities`, env, reuseExistingServer: reuse, timeout: 180_000 },
    { command: "node support/servers/web.mjs", url: `${WEB}/login`, env, reuseExistingServer: reuse, timeout: 600_000 },
  ],
});
