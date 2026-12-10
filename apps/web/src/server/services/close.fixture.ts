// Test helper for the close service's tests (Phase 5, lane api-close). The
// example world keeps its closed months only as stored snapshots; this adds
// novembre's rows (the engine's test kit, month-close.md § The example) so the
// server can recompute novembre, as closed or as on 5 December before its
// close. Not a test file itself.
import { type Db, schema, sql } from "@pocket/db";
import {
  closePreview,
  closeSnapshot,
  type IsoDate,
  type MonthKey,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
// The engine's test kit isn't exported from @pocket/shared; its novembre rows
// are the ones the engine's close tests pin, so they are read from it.
import { novembreTransactions } from "../../../../../packages/shared/src/engine/close.testkit";
import { insertBaselineWorld } from "./baseline.fixture";
import { loadMonthInput } from "./months";

const { carriedEntries, monthCloses, pendingTransfers, transactions } = schema;
const X = exampleIds;

export const NOV = "2026-11" as MonthKey;
export const OCT = "2026-10" as MonthKey;
export const DEC = "2026-12" as MonthKey;
export const today = "2026-12-10" as IsoDate;

/**
 * The example world with novembre's rows.
 * - `closed`: novembre closed as in the fixture (Électricité validated at
 *   71,20 €, the 12 € added after the close and its −12 € carry).
 * - `beforeClose`: the world as on 5 December, novembre never closed:
 *   Électricité still to validate, no 12 €, no leftover transfer, no carry.
 */
export async function insertWorldWithNovembre(
  db: Db,
  state: "closed" | "beforeClose",
): Promise<void> {
  await insertBaselineWorld(db);
  const closed = state === "closed";
  if (!closed) {
    await db
      .delete(pendingTransfers)
      .where(sql`${pendingTransfers.id} = ${X.pendingTransfers.resteNovembre}`);
    await db
      .delete(transactions)
      .where(
        sql`${transactions.id} in (${X.transactions.horsPlanApresCloture}, ${X.transactions.virementResteNovembre})`,
      );
    await db
      .delete(carriedEntries)
      .where(sql`${carriedEntries.fromMonth} = ${NOV}`);
    await db.delete(monthCloses).where(sql`${monthCloses.month} = ${NOV}`);
  }
  await db
    .insert(transactions)
    .values(
      novembreTransactions({ electricite: closed }).map(
        ({ tags: _tags, ...t }) => t,
      ),
    );
}

/**
 * Stores `month`'s close snapshot as recomputed from the database, so a
 * closed month the fixture keeps without rows (octobre) starts with no late
 * change.
 */
export async function alignSnapshot(db: Db, month: MonthKey): Promise<void> {
  const snapshot = closeSnapshot(
    closePreview(await loadMonthInput(db, month, today), []),
  );
  await db
    .update(monthCloses)
    .set({ snapshot })
    .where(sql`${monthCloses.month} = ${month}`);
}
