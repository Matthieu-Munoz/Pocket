import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // As the web and mobile suites: a busy machine is not a failure.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
