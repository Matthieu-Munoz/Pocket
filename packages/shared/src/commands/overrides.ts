// A line's month overrides (the service `lines.ts`, putOverride and
// deleteOverride), on the local state: one record per line and month,
// `idFor("lineOverride", [lineId, month])`, so two devices setting the same
// month make one record.
import { VALIDATION_MESSAGES } from "../api/errors";
import type { LineOverride } from "../domain/lines";
import type { Id, MonthKey } from "../domain/primitives";
import { instalmentMonths } from "../engine/schedule";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
import { done, invalid, notFound, rulesOf } from "../views/support";
import type { CommandHandlers, Ok } from "./types";

/** The live override of a line for a month (an imported one may keep its legacy id). */
export function overrideOf(
  state: LocalState,
  lineId: Id,
  month: MonthKey,
): LineOverride | null {
  return (
    state.get("lineOverride", idFor("lineOverride", [lineId, month])) ??
    state
      .all("lineOverride")
      .find((o) => o.lineId === lineId && o.month === month) ??
    null
  );
}

/** The override as written: the stored one changed, or a new record with the natural-key id. */
export function overrideRow(
  state: LocalState,
  change: { lineId: Id; month: MonthKey; amount: number },
  now: string,
): LineOverride {
  const stored = overrideOf(state, change.lineId, change.month);
  const row: LineOverride = stored
    ? { ...stored, amount: change.amount, updatedAt: now }
    : {
        id: idFor("lineOverride", [change.lineId, change.month]),
        ...change,
        createdAt: now,
        updatedAt: now,
      };
  // Remember which payment the editor saw while its calendar is known.
  // A peer may already use another account day. Reconstructing the rank
  // there can overwrite a later edit or revive a skipped payment.
  const line = state.get("line", change.lineId);
  if (
    line?.instalmentOverrideIds &&
    line.instalmentCount &&
    line.frequency === "monthly"
  ) {
    const rules = rulesOf(state);
    if (rules.length) {
      const index = instalmentMonths(line, {
        rules,
        accounts: state.all("account"),
      }).indexOf(change.month);
      if (index >= 0) {
        row.instalmentIndex = index;
        row.instalmentEdited = true;
      }
    }
  }
  return row;
}

export const overrideCommands: CommandHandlers<
  "lineOverride.put" | "lineOverride.delete"
> = {
  /**
   * Sets the line's amount for one budget month; a second put replaces it.
   * On a weekly line the amount is an extra, any sign; on any other line it
   * replaces the planned amount, so it is 0 (skip) or more.
   */
  "lineOverride.put": (
    state,
    { lineId, month, body, expected, restoreSkip },
    ctx,
  ) => {
    const line = state.get("line", lineId);
    if (!line) return notFound();
    if (body.amount < 0 && line.frequency !== "weekly") {
      return invalid(VALIDATION_MESSAGES.negativeOverride);
    }
    const row = overrideRow(
      state,
      { lineId, month, amount: body.amount },
      ctx.now,
    );
    if (restoreSkip) {
      // Only a matching skip can restore its original schedule position.
      // runCommand compares the full displayed row before placement.
      if (expected?.amount !== 0) return invalid();
      if (expected.instalmentIndex !== undefined)
        row.instalmentIndex = expected.instalmentIndex;
    }
    return done([{ kind: "lineOverride", id: row.id, data: row }], row);
  },

  /** 404 for an unknown line; deleting a month with no override is a no-op. */
  "lineOverride.delete": (state, { lineId, month }) => {
    if (!state.get("line", lineId)) return notFound();
    const stored = overrideOf(state, lineId, month);
    return done<Ok>(
      stored ? [{ kind: "lineOverride", id: stored.id, data: null }] : [],
      { ok: true },
    );
  },
};
