import { type Db, sql } from "@pocket/db";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * A transaction never holds its connection for long: a lock it can't have in
 * 3 s, or a statement over 15 s, ends it with a 429 the client retries
 * (`withViewer`).
 */
export async function setDeadlines(tx: Tx): Promise<void> {
  await tx.execute(
    sql`select set_config('lock_timeout', '3s', true), set_config('statement_timeout', '15s', true)`,
  );
}
