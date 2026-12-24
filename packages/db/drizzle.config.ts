import { defineConfig } from "drizzle-kit";

// For `drizzle-kit generate`, which reads the schema only. No connection
// here: src/migrate.ts applies migrations, psql or a desktop client reads the
// data (README, Database changes).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
});
