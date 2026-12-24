import "server-only";
import { createDb, type Db } from "@pocket/db";
import { env } from "./env";
import { reservePool } from "./pools";

// Reuse one pool across hot reloads in dev.
const globalForDb = globalThis as unknown as { db?: Db };

export function getDb(): Db {
  if (!globalForDb.db) {
    globalForDb.db = createDb(env.DATABASE_URL);
    reservePool(globalForDb.db, createDb(env.DATABASE_URL, { max: 3 }));
  }
  return globalForDb.db;
}
