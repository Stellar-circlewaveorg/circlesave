import path from "node:path";
import type { NextConfig } from "next";

const root = path.join(import.meta.dirname, "..", "..");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The app imports deployments/testnet.json from the repository root.
  turbopack: { root },
  outputFileTracingRoot: root,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
