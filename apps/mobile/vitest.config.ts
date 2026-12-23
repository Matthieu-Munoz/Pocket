import { defineConfig } from "vitest/config";

// Unit tests for the app's pure modules (theme map, fonts, the data store and
// queue) and the local config plugins, and component tests (`*.test.tsx`)
// that render with React Native's host components replaced by recorders
// (`src/test/native-host.tsx`). Node environment: no renderer, no native
// modules; tests mock the Expo modules they touch.
const src = decodeURIComponent(new URL("./src/", import.meta.url).pathname);

export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: src }],
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    setupFiles: ["src/test/setup.ts"],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "plugins/**/*.test.ts"],
    // As the web and db: the bench and exhaustive tests take seconds, and
    // more while other lanes' checks share the machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
