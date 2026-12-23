// The export from the local state (the service `export.ts`'s `readExport`,
// row for row and in its order): Phase 6's builders (`exportJsonText`,
// `exportZip`, `csvFiles`) take it as they are. Soft-deleted operations and
// pending transfers are in it with their deletion date; deleted plan rows
// (tombstones) aren't, as the database deleted them. Pure.
//
// Late changes go out as the legacy server stored them (the rollback, design
// §11.5: `legacy:import` loads this file into tables that hold no close's
// `lateChangesIn`): one `lateChange` row per closed month and month it was
// carried into, every one the engine reads (`frozenLateChanges`, the
// derived ones into the first open month), the stored legacy rows left out
// (the derived ones replace them, with their ids). A legacy close's baseline
// stays out of its `lateChangesIn` (`withoutBaseline`): the import rebuilds it.
import { type ExportJson, exportJsonSchema } from "../api/export";
import type { CarriedEntry } from "../domain/months";
import type { LocalState } from "../local/types";
import { storedCarries, storedTransactionsOf } from "../views/rows";
import { inListOrder, rulesOf, settingsOrDefault } from "../views/support";
import {
  frozenLateChanges,
  lateChangeCarries,
  ledgerFirstOpenMonth,
  storedPendingTransfers,
  withoutBaseline,
} from "./late-changes";

const byKeys =
  <T>(...keys: ((row: T) => string)[]) =>
  (a: T, b: T): number => {
    for (const key of keys) {
      const x = key(a);
      const y = key(b);
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  };

/**
 * Everything the local state holds, as `exportJsonSchema`. `exportedAt`
 * is the caller's clock (a command reads none); it defaults to the
 * settings' last change, so the same state always exports the same JSON.
 */
export function exportDataFrom(
  state: LocalState,
  opts: { exportedAt?: string } = {},
): ExportJson {
  const settings = settingsOrDefault(state);
  return exportJsonSchema.parse({
    version: 1,
    exportedAt: opts.exportedAt ?? settings.updatedAt,
    settings,
    // What the opening paid is worked out from the rows again.
    rules: rulesOf(state).map(({ paid: _derived, ...rule }) => rule),
    accounts: inListOrder(state.all("account")),
    pots: inListOrder(state.all("pot")),
    groups: inListOrder(state.all("group")),
    lines: inListOrder(state.all("line")).map((line) => {
      // The plain export has no tombstones. A deliberate removal must
      // never look like an interrupted push after importing this file.
      const { instalmentOverrideIds, ...rest } = line;
      if (!instalmentOverrideIds) return line;
      const live = instalmentOverrideIds.filter(
        (id) => !state.record("lineOverride", id)?.deletedAt,
      );
      return live.length ? { ...rest, instalmentOverrideIds: live } : rest;
    }),
    overrides: [...state.all("lineOverride")].sort(
      byKeys(
        (o) => o.lineId,
        (o) => o.month,
      ),
    ),
    // Oldest first, soft-deleted ones included, tags by name.
    transactions: [...storedTransactionsOf(state)].reverse(),
    tags: [...state.all("tag")].sort(
      byKeys(
        (t) => t.name.toLowerCase(),
        (t) => t.name,
      ),
    ),
    pendingTransfers: storedPendingTransfers(state),
    carried: carriesOf(state).sort(
      byKeys(
        (c) => c.intoMonth,
        (c) => c.createdAt,
        (c) => c.id,
      ),
    ),
    // A legacy baseline left out: the import rebuilds it.
    closes: state
      .all("monthClose")
      .map(withoutBaseline)
      .sort(byKeys((c) => c.month)),
    checkIns: [...state.all("checkIn")].sort(byKeys((c) => c.week)),
    unplannedKept: [...state.all("unplannedKept")].sort(
      byKeys((k) => k.transactionId),
    ),
    closedMonthEdits: [...state.all("closedMonthEdit")].sort(
      byKeys(
        (e) => e.month,
        (e) => e.createdAt,
        (e) => e.id,
      ),
    ),
  });
}

/**
 * The stored rollovers and leftovers, and every late change as a legacy
 * `lateChange` row: frozen into the closes that took them in, and the derived
 * ones into the first open month (not yet taken in by a later close).
 */
function carriesOf(state: LocalState): CarriedEntry[] {
  const first = ledgerFirstOpenMonth(state);
  return [
    ...storedCarries(state).filter((c) => c.reason !== "lateChange"),
    ...frozenLateChanges(state),
    ...(first ? lateChangeCarries(state, first) : []),
  ].map((carry) =>
    // Mirror carried_entries ON DELETE SET NULL in the portable file.
    // Absence alone is inconclusive in an unsent-only export. A line
    // tombstone is retained even after its data is permanently erased.
    carry.lineId !== null && state.record("line", carry.lineId)?.deletedAt
      ? { ...carry, lineId: null }
      : carry,
  );
}
