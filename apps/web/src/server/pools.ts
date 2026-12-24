// The connections kept aside for what every request needs first: finding its
// session (the API's and the pages', proxy.ts), and the health check. They
// have their own small pool, so work that fills the main one never delays
// them. No `server-only` here: Proxy can't import it.
import { createDb, type Db } from "@pocket/db";

/** Both pools live on `globalThis`: one each per process, hot reloads included. */
const shared = globalThis as unknown as { db?: Db; sessionDb?: Db };

/** The reserved pool, created by whoever asks first: a page or the API. */
function sessionDb(): Db {
  if (!shared.sessionDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Missing environment variable DATABASE_URL");
    shared.sessionDb = createDb(url, { max: 3 });
  }
  return shared.sessionDb;
}

/** The reserved pool beside the app's own; any other `db` (a test's, a script's) is used as it is. */
export const sessionPool = (db: Db): Db =>
  db === shared.db ? sessionDb() : db;
