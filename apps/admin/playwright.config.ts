import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.pw.ts",
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://localhost:3561" },
  webServer: {
    command: "pnpm exec next start --hostname 127.0.0.1 --port 3561",
    url: "http://127.0.0.1:3561",
    timeout: 60000,
  },
});
