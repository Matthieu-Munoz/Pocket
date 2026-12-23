// Add's data from the browser's store (local-first plan, Task WT1): the
// shared `addBundle` in the shape `AddScreen` reads (what load-add.ts built
// from the services). Pure.
import {
  type AddBundle,
  progressToday,
  refundStart,
  type Transaction,
} from "@pocket/shared";
import type { AddData } from "./add-view";

export function addDataFrom(bundle: AddBundle): AddData {
  const edit = bundle.edit;
  return {
    today: bundle.today,
    closes: bundle.monthInput.closes.map(({ month, reopenedAt }) => ({
      month,
      reopenedAt,
    })),
    rules: bundle.rules,
    groups: bundle.groups,
    lines: bundle.lines,
    overrides: bundle.overrides,
    accounts: bundle.accounts,
    pots: bundle.pots,
    pendingTransfers: bundle.pendingTransfers,
    defaultAccountId: bundle.defaultAccountId,
    tags: bundle.tags,
    transactions: unique([...bundle.recent, ...bundle.months]),
    progress: progressToday(bundle.monthInput, bundle.today),
    ...(edit !== undefined
      ? { edit: edit && edit.deletedAt === null ? edit : null }
      : {}),
    refund: refundStart(bundle.refundOf, bundle),
  };
}

/** Each row once, in the order first seen. */
function unique(rows: Transaction[]): Transaction[] {
  const seen = new Set<string>();
  return rows.filter((tx) => {
    if (seen.has(tx.id)) return false;
    seen.add(tx.id);
    return true;
  });
}
