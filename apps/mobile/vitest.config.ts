import { defineConfig } from "vitest/config";

// Unit tests for the app's pure modules (theme map, fonts, the data store and
// queue) and the local config plugins. Node environment: no renderer, no native modules; tests mock the
// Expo modules they touch.
const src = decodeURIComponent(new URL("./src/", import.meta.url).pathname);

export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: src }],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "plugins/**/*.test.ts"],
  },
});
