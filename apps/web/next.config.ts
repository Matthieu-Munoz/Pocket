import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // scripts/e2e.ts runs a second `next dev` beside the first: one per folder.
  ...(process.env.E2E_DIST_DIR ? { distDir: process.env.E2E_DIST_DIR } : {}),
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
