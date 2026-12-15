// The closed-month edit log as records (Phase 6's log; plan, Checked at
// kick-off point 1; Task L3). Which rows a write logs is the shared rule's
// (`closedMonthEditsFor`); this file turns its answer into records and reads
// them back.
//
// - Append-only: one record per closed month a write touches, each with a
//   random id (`ctx.newId`), so two edits of one transaction, on one device
//   or two, both stay.
// - A reopen tombstones the month's records (`reopenClosedMonthEditWrites`,
//   for `month.reopen`).
// - The reader lists a month's records only while it has a live close, and
//   leaves out those created before that close: an offline device's record
//   for a month reopened (and maybe closed again) elsewhere meanwhile.
import type { ClosedMonthEdit } from "../domain/habits";
import type { MonthKey } from "../domain/primitives";
import {
  closedMonthEditsFor,
  type LoggedTransaction,
} from "../engine/closed-month-edits";
import { isCounted } from "../engine/first-month";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { closedMonthsOf, ledgerCalendar } from "./late-changes";
import type { CommandContext, RecordWrite } from "./types";

type EditedRow = LoggedTransaction &
  Pick<
    DataOf<"transaction">,
    "createdAt" | "id" | "occurrenceMonth" | "source"
  >;

/**
 * The log's records for one write of a transaction, given its row `before`
 * and `after` (null: none) and the months closed now. Tags on both sides are
 * the same kind (the records' tag ids).
 */
export function closedMonthEditWrites(
  state: LocalState,
  before: EditedRow | null,
  after: EditedRow | null,
  ctx: CommandContext,
): RecordWrite<"closedMonthEdit">[] {
  const calendar = ledgerCalendar(state);
  // A row the first month's opening holds is in no month's figures: there is
  // nothing to log of it.
  const counted = (row: EditedRow | null) =>
    row && isCounted(row, calendar) ? row : null;
  const entries = closedMonthEditsFor(
    counted(before),
    counted(after),
    closedMonthsOf(state),
    calendar,
  );
  return entries.map((e) => {
    const id = ctx.newId();
    return {
      kind: "closedMonthEdit",
      id,
      data: {
        id,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        month: e.month,
        transactionId: e.transactionId,
        kind: e.kind,
      },
    };
  });
}

/**
 * The log of `months`, oldest first (`createdAt`, then id): only months with
 * a live close, and only what was written since that close.
 */
export function closedMonthEditsOf(
  state: LocalState,
  months: readonly MonthKey[],
): ClosedMonthEdit[] {
  const since = new Map<MonthKey, string>();
  for (const close of state.all("monthClose")) {
    if (close.reopenedAt === null && months.includes(close.month)) {
      since.set(close.month, close.closedAt);
    }
  }
  return state
    .all("closedMonthEdit")
    .filter((e) => {
      const closedAt = since.get(e.month);
      return closedAt !== undefined && e.createdAt >= closedAt;
    })
    .sort((a, b) =>
      a.createdAt < b.createdAt
        ? -1
        : a.createdAt > b.createdAt
          ? 1
          : a.id < b.id
            ? -1
            : a.id > b.id
              ? 1
              : 0,
    );
}

/** A reopen of `month`: its log's records tombstoned (the next close starts a new log). */
export function reopenClosedMonthEditWrites(
  state: LocalState,
  month: MonthKey,
): RecordWrite<"closedMonthEdit">[] {
  return state
    .all("closedMonthEdit")
    .filter((e) => e.month === month)
    .map((e) => ({ kind: "closedMonthEdit", id: e.id, data: null }));
}
