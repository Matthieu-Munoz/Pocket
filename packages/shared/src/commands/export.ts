// The export from the local state (the service `export.ts`'s `readExport`,
// row for row and in its order): Phase 6's builders (`exportJsonText`,
// `exportZip`, `csvFiles`) take it as they are. Soft-deleted operations and
// pending transfers are in it with their deletion date; deleted plan rows
// (tombstones) aren't, as the database deleted them. Pure.
import { type ExportJson, exportJsonSchema } from "../api/export";
import type { LocalState } from "../local/types";
import {
  pendingTransfersOf,
  storedCarries,
  transactionsOf,
} from "../views/rows";
import { inListOrder, rulesOf, settingsOrDefault } from "../views/support";
import { withoutBaseline } from "./late-changes";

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
    rules: rulesOf(state),
    accounts: inListOrder(state.all("account")),
    pots: inListOrder(state.all("pot")),
    groups: inListOrder(state.all("group")),
    lines: inListOrder(state.all("line")),
    overrides: [...state.all("lineOverride")].sort(
      byKeys(
        (o) => o.lineId,
        (o) => o.month,
      ),
    ),
    // Oldest first, soft-deleted ones included, tags by name.
    transactions: [...transactionsOf(state)].reverse(),
    tags: [...state.all("tag")].sort(
      byKeys(
        (t) => t.name.toLowerCase(),
        (t) => t.name,
      ),
    ),
    pendingTransfers: pendingTransfersOf(state),
    carried: storedCarries(state).sort(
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
    closedMonthEdits: [...state.all("closedMonthEdit")].sort(
      byKeys(
        (e) => e.month,
        (e) => e.createdAt,
        (e) => e.id,
      ),
    ),
  });
}
