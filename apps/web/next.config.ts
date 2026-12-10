import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // The e2e suite builds into its own folder, with its own API address, next to a development build.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Shared map engines and icons ship as TypeScript source.
  transpilePackages: ["@zarify/maps", "@zarify/icons"],
};

export default config;
