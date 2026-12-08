import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Each file creates and drops its own database; allow slow first migrations.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
