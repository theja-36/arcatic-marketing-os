import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const config: NextConfig = {
  transpilePackages: ["@arcatic/ui", "@arcatic/core"],
  poweredByHeader: false,
  // the UI checks build into their own folder, so the normal build is left alone (scripts/ui)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // NEXT_PUBLIC_* are known at build time, which is when Next records these headers
  headers: async () => [{ source: "/:path*", headers: securityHeaders(process.env) }],
  webpack: (cfg) => {
    // workspace packages use NodeNext-style "./x.js" specifiers that point at .ts sources
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"], ".mjs": [".mts", ".mjs"] };
    return cfg;
  },
};
export default config;
