import { defineConfig } from "vitest/config";

// Some checks read every source file of the apps: give them time when the whole monorepo is tested at once.
export default defineConfig({ test: { testTimeout: 30_000 } });
