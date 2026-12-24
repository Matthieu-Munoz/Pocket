import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export { sql } from "drizzle-orm";
export { schema };

/** A pool of at most `max` connections. */
export function createDb(url: string, { max = 10 }: { max?: number } = {}) {
  const client = postgres(url, { max });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof createDb>;
