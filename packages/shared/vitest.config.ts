import { defineConfig } from "vitest/config";

// As the web, the phone and the db: a first import of the whole package or an
// exhaustive test takes seconds while other checks share the machine.
export default defineConfig({
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
});
