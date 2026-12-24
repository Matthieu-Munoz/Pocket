// The legacy tables: one budget in clear, no user or Pocket on any row. Read
// by the loader (./load.ts) and by the purge, which runs under plain Node: no
// `server-only`, no `@/` path.
import { type Db, schema, sql } from "@pocket/db";

/** In load order (a row's references come before it). */
export const LEGACY_TABLES = [
  ["accounts", schema.accounts],
  ["settings", schema.settings],
  ["month_start_rules", schema.monthStartRules],
  ["pots", schema.pots],
  ["groups", schema.groups],
  ["lines", schema.lines],
  ["line_overrides", schema.lineOverrides],
  ["tags", schema.tags],
  ["transactions", schema.transactions],
  ["transaction_tags", schema.transactionTags],
  ["pending_transfers", schema.pendingTransfers],
  ["carried_entries", schema.carriedEntries],
  ["month_closes", schema.monthCloses],
  ["check_ins", schema.checkIns],
  ["closed_month_edits", schema.closedMonthEdits],
] as const;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Deletes every row of the legacy budget; `sync_ops`, its ledger, is left alone. */
export async function deleteLegacyRows(tx: Tx): Promise<void> {
  for (const [name] of [...LEGACY_TABLES].reverse()) {
    await tx.execute(sql.raw(`delete from ${name}`));
  }
}
