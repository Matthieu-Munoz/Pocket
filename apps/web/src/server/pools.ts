// The connections kept aside for what every request needs first: finding its
// session, and the health check. They have their own small pool, so work
// that fills the main one never delays them.
import type { Db } from "@pocket/db";

const reserved = new WeakMap<Db, Db>();

/** Gives `db` its own pool for session lookups and health. */
export function reservePool(db: Db, sessions: Db): void {
  reserved.set(db, sessions);
}

/** `db`'s reserved pool, or `db` itself when it has none (tests, scripts). */
export const sessionPool = (db: Db): Db => reserved.get(db) ?? db;
