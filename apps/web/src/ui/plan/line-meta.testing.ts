// What a Plan row shows and says, from @pocket/shared's one implementation
// (lineMeta, spokenLineLabel, metaParts), and how the web draws the meta: the
// mode's icon right after the mode words, what follows joined to it with no
// space before its comma (S11), the flags at the end (Line row § Variants,
// Plan). A one-line group's row names its line first (P4); a yearly line not
// due this month says when it falls (S3). Pure: no React.
import {
  FIRST_MONTH_COPY,
  type LineMeta,
  type LineMetaIcon,
  type LineRowOptions,
  lineMeta,
  type MonthKey,
  metaParts,
  type PlanLineText,
  type ScheduleContext,
  spokenLineLabel,
} from "@pocket/shared";
import type { PlanRow } from "./plan-view";

export type MetaPiece =
  /** `joined`: drawn right after the icon before it, no gap (_⚡, jusqu’à…_). */
  | { kind: "text"; text: string; joined?: boolean }
  | { kind: "icon"; icon: LineMetaIcon };

/**
 * The shared row text: PlanRow's amount includes the carry, PlanLineText's
 * `planned` doesn't; a line not due this month speaks its due month's amount,
 * one the first month's opening holds what it would have planned.
 */
export function planLineText(row: PlanRow, month: MonthKey): PlanLineText {
  if (row.notDue) {
    return {
      line: row.line,
      month,
      planned: row.notDue.amount,
      override: null,
      carried: 0,
      archived: row.archived,
    };
  }
  if (typeof row.ignored === "number") {
    return {
      line: row.line,
      month,
      planned: row.ignored,
      override: null,
      carried: 0,
      archived: row.archived,
    };
  }
  return {
    line: row.line,
    month,
    planned: row.amount - row.carried,
    override: row.override,
    carried: row.carried,
    archived: row.archived,
  };
}

/**
 * The row's meta and its one spoken sentence. `groupName`: the row stands
 * for its one-line group (P4).
 */
export function rowText(
  row: PlanRow,
  ctx: ScheduleContext,
  opts: { groupName?: string } = {},
): { meta: LineMeta; label: string } {
  const text = planLineText(row, ctx.month);
  const options: LineRowOptions = {
    ...(opts.groupName !== undefined ? { groupName: opts.groupName } : {}),
    ...(row.notDue ? { notDue: { dueMonth: row.notDue.dueMonth } } : {}),
    ignored: typeof row.ignored === "number",
  };
  const label = spokenLineLabel(text, ctx, options);
  return {
    meta: lineMeta(text, ctx, options),
    // _Loyer, 780 euros prévus, le 5, avant Pocket._
    label:
      typeof row.ignored !== "number"
        ? label
        : `${label.replace(/\.$/, "")}, ${FIRST_MONTH_COPY.ignored}.`,
  };
}

/**
 * The meta as text and icons in reading order, with `drop` schedule segments
 * dropped to fit (`metaParts`): the mode icon follows the mode words while
 * they show, and stays after the text once they drop; flags come last.
 */
export function metaPieces(meta: LineMeta, drop: number): MetaPiece[] {
  const parts = metaParts(meta, drop);
  const pieces: MetaPiece[] = [{ kind: "text", text: parts.lead }];
  if (parts.modeIcon) {
    pieces.push({ kind: "icon", icon: parts.modeIcon });
    if (parts.rest)
      pieces.push({ kind: "text", text: parts.rest, joined: true });
  }
  for (const icon of parts.icons) pieces.push({ kind: "icon", icon });
  return pieces;
}
