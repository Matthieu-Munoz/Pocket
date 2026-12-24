import path from "node:path";
import type { NextConfig } from "next";

/**
 * On every answer (Phase 7, S2; local-first design §10). The pages' Content
 * Security Policy carries a per-request nonce, so proxy.ts sets it; the
 * API's runs nothing.
 */
const SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Every request gets the origin, never the address: Google refuses its
  // sign-in button to a page whose origin it can't see.
  { key: "Referrer-Policy", value: "strict-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  // Google's sign-in popup still reaches its opener.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Resolve this at build time so production omits the kit's example ledger,
  // including its server source maps. Only the local E2E build needs it.
  env: { POCKET_KIT: process.env.POCKET_E2E === "1" ? "1" : "0" },
  // Self-contained server bundle for the Docker image.
  output: "standalone",
  // Trace files from the monorepo root so workspace packages are included.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  transpilePackages: ["@pocket/db", "@pocket/shared"],
  // The build checks the app's own code only: tests may import another app
  // (offline-online.test.ts reads apps/mobile), which the Docker image's
  // pruned tree leaves out. `pnpm typecheck` still checks the tests.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  cacheComponents: true,
  // Every picture is served as it is (ui/emoji): the optimizer's route,
  // /_next/image, answers 404.
  images: { unoptimized: true },
  // Subresource Integrity on the scripts Next renders (Phase 7, S2: the
  // spike of 15 December found it works with Turbopack in 16.5).
  experimental: { sri: { algorithm: "sha256" } },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    root: path.join(import.meta.dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
