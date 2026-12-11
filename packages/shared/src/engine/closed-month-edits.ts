// The closed-month edit log's rule (Phase 6 plan, Decisions: the closed-month
// edit log; local-first point 2): which rows one write of a transaction logs.
// Pure, so the web's services and, later, a local-first client compute the
// same rows; the caller loads the row before and after the write and the
// months closed now, and stores what this answers.
import type { ClosedMonthEditKind } from "../domain/habits";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { budgetMonthOf, type MonthStartRule } from "./calendar";

/**
 * A transaction as stored, before or after a write. `tags` may be names or
 * ids (compared as a set), as long as both sides use the same.
 */
export type LoggedTransaction = {
  readonly id: Id;
  readonly date: IsoDate;
  readonly countsFor: MonthKey | null;
  readonly deletedAt: string | null;
  readonly tags?: readonly string[];
  readonly [field: string]: unknown;
};

/** One row of the log, before its id and timestamps. */
export type ClosedMonthEditEntry = {
  month: MonthKey;
  transactionId: Id;
  kind: ClosedMonthEditKind;
};

/**
 * Bookkeeping a write may change without editing the operation: the op id,
 * the timestamps, and `countsFor` (a null one stored resolved: the counted
 * month is compared instead).
 */
const NOT_AN_EDIT = new Set([
  "id",
  "clientOpId",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "countsFor",
  "tags",
]);

/** The budget month a row counts for. */
function monthOf(row: LoggedTransaction, rules: MonthStartRule[]): MonthKey {
  return row.countsFor ?? budgetMonthOf(row.date, rules);
}

function sameTags(a: readonly string[] = [], b: readonly string[] = []) {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((t) => set.has(t));
}

/** Whether anything the person sees changed between two live rows. */
function contentChanged(
  before: LoggedTransaction,
  after: LoggedTransaction,
): boolean {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (NOT_AN_EDIT.has(key)) continue;
    if (!Object.is(before[key], after[key])) return true;
  }
  return !sameTags(before.tags, after.tags);
}

/**
 * The rows one write of a transaction logs, given the row `before` and
 * `after` it (null: it didn't exist, or was purged) and the months closed
 * now. One row per closed month the write touches, nothing for an open one:
 *
 * - created (none before, live after): `added` where it counts;
 * - deleted (live before, deleted or purged after): `deleted` where it
 *   counted;
 * - brought back (deleted before, live after, by a restore or an upsert):
 *   `restored` where it counts now;
 * - edited (live both sides): moved to another month (re-dated or
 *   re-counted), `movedOut` of the month it counted for and `edited` in the
 *   new one; else `edited` if anything but bookkeeping changed (`clientOpId`,
 *   timestamps, a `countsFor` resolved to the same month);
 * - anything else (no change, deleted twice, a deleted row purged): nothing.
 */
export function closedMonthEditsFor(
  before: LoggedTransaction | null,
  after: LoggedTransaction | null,
  closedMonths: Iterable<MonthKey>,
  rules: MonthStartRule[],
): ClosedMonthEditEntry[] {
  const closed = new Set(closedMonths);
  const live = (row: LoggedTransaction | null): row is LoggedTransaction =>
    row !== null && row.deletedAt === null;
  const edits: { month: MonthKey; kind: ClosedMonthEditKind }[] = [];

  if (live(after)) {
    const into = monthOf(after, rules);
    if (before === null) edits.push({ month: into, kind: "added" });
    else if (!live(before)) edits.push({ month: into, kind: "restored" });
    else {
      const from = monthOf(before, rules);
      if (from !== into) {
        edits.push({ month: from, kind: "movedOut" });
        edits.push({ month: into, kind: "edited" });
      } else if (contentChanged(before, after)) {
        edits.push({ month: into, kind: "edited" });
      }
    }
  } else if (live(before)) {
    edits.push({ month: monthOf(before, rules), kind: "deleted" });
  }

  const transactionId = (after ?? before)?.id;
  if (transactionId === undefined) return [];
  return edits
    .filter((e) => closed.has(e.month))
    .map((e) => ({ ...e, transactionId }));
}
