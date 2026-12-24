import "server-only";
import { createDb, type Db } from "@pocket/db";
import { env } from "./env";

// Reuse one pool across hot reloads in dev.
const globalForDb = globalThis as unknown as { db?: Db };

export function getDb(): Db {
  if (!globalForDb.db) {
    globalForDb.db = createDb(env.DATABASE_URL);
  }
  return globalForDb.db;
}
