import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // Shared map engines ship as TypeScript source.
  transpilePackages: ["@zarify/maps"],
};

export default config;
