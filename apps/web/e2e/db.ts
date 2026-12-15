// The spec files' own connection to their database (ledger E-1). Under a
// full run's load a new connection to the test Postgres, in its container,
// is now and then never answered (9 of 19 261 measured on 15 December, the
// rest within half a second). A spec that opened one per read, as a poll on
// the relay does several times a second, met it sooner or later and waited
// to its timeout. So a worker keeps one pool for the file's database, and
// hands it out only once it has answered.
import { createDb, type Db, sql } from "@pocket/db";

/** How long a new connection has to answer before another is tried. */
const ANSWER_MS = 3_000;
const TRIES = 5;

/**
 * A pool on `url` whose first connection has answered. Queries one after the
 * other all use that one; several at once open others, not probed.
 */
export async function openDb(url: string): Promise<Db> {
  for (let i = 0; i < TRIES; i++) {
    const db = createDb(url);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const silent = new Promise<false>((resolve) => {
      timer = setTimeout(resolve, ANSWER_MS, false);
    });
    const probe = db.execute(sql`select 1`).then(() => true as const);
    // Lost to the silence, it fails once its pool is ended.
    probe.catch(() => {});
    try {
      if (await Promise.race([probe, silent])) return db;
    } catch (error) {
      await db.$client.end({ timeout: 0 });
      throw error;
    } finally {
      clearTimeout(timer);
    }
    void db.$client.end({ timeout: 0 });
  }
  throw new Error(`e2e: the test Postgres didn't answer ${TRIES} times`);
}

let open: { url: string; db: Promise<Db> } | null = null;

/** The current spec file's database (world.ts sets DATABASE_URL): one pool, kept until `closeFileDb`. */
export function fileDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is unset: ask for `server` first");
  if (open?.url !== url) {
    void closeFileDb();
    open = { url, db: openDb(url) };
  }
  return open.db;
}

/** Ends the file's pool: its database is about to be copied or dropped. */
export async function closeFileDb(): Promise<void> {
  const was = open;
  open = null;
  const db = await was?.db.catch(() => null);
  await db?.$client.end({ timeout: 1 });
}
