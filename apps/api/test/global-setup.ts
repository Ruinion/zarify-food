import { execSync } from "node:child_process";

/**
 * Tests run against a separate database (TEST_DATABASE_URL, default zarify_test on localhost),
 * brought up to date here with `migrate deploy` (applies pending migrations, never drops data).
 * Each test file truncates the test database's tables in `setupApp()` before seeding.
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://zarify:zarify@localhost:5432/zarify_test?schema=public";
  if (!/zarify_test|_test\b/.test(url)) throw new Error(`Refusing to run tests against a non-test database: ${url}`);
  process.env.DATABASE_URL = url;
  execSync("pnpm exec prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
