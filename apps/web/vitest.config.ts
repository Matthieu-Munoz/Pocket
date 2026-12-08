import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src/", import.meta.url));

export default defineConfig({
  plugins: [
    {
      // `server-only` throws outside a React Server bundle; tests run server code directly.
      name: "server-only-stub",
      enforce: "pre",
      resolveId: (id) => (id === "server-only" ? "\0server-only" : null),
      load: (id) => (id === "\0server-only" ? "export {};" : null),
    },
  ],
  resolve: {
    alias: [{ find: /^@\//, replacement: src }],
  },
  test: {
    // e2e/ holds the Playwright suite (pnpm e2e), not Vitest tests.
    exclude: ["**/node_modules/**", "e2e/**"],
    setupFiles: ["./vitest.setup.ts"],
    // Database tests create and drop their own database; allow slow first migrations.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
