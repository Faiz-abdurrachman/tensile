import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/": ["../subnet/receipts/epoch_*.json", "../engine/snapshots/pools.json"],
    "/api/verify": ["../subnet/receipts/epoch_*.json", "../engine/snapshots/pools.json"],
  },
};

export default nextConfig;
