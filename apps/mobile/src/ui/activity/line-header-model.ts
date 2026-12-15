// The header of Activity filtered by one line (activity.md § Filtered by a
// line): the line's progress (a weekly line: this week, then the month),
// its schedule summary in pencil, and whether _Prendre sur une autre ligne_
// applies (the line is over). Figures from the engine's `lineProgress` on
// the phone's month input, words from `@pocket/shared`. Pure.
import {
  budgetMonthOf,
  type CalendarContext,
  type Cents,
  countedRows,
  formatMoney,
  type Id,
  type IsoDate,
  type Line,
  lineMeta,
  lineMonthOf,
  lineProgress,
  lineProgressView,
  type MonthInput,
  type MonthKey,
  planFor,
  type RowContext,
  type Transaction,
} from "@pocket/shared";
import { monthTransactions } from "./days";

export type HeaderProgress = {
  /** _Cette semaine_, _Ce mois-ci_. */
  label: string;
  /** _22,00 € sur 35 €_ (real ink, planned pencil). */
  text: string;
  spent: string;
  planned: string;
  bar: { spent: Cents; planned: Cents; carried: Cents };
};

export type LineHeaderModel = {
  name: string;
  line: Line;
  week: HeaderProgress | null;
  month: HeaderProgress;
  /** The schedule summary: _35 € par semaine_. */
  schedule: string;
  /** The overspend to prefill _Prendre sur une autre ligne_; null when not over. */
  move: Cents | null;
  /**
   * Home's overspend sentence, repeated under the summary with its hatch
   * swatch (round 2, item 7): _20 € de plus que prévu_, _8 € de plus cette
   * semaine_; null when not over.
   */
  over: string | null;
};

const ALWAYS = { centsMode: "always" } as const;

function progressOf(
  label: string,
  spent: Cents,
  planned: Cents,
  carried: Cents,
): HeaderProgress {
  const s = formatMoney(spent, ALWAYS);
  const p = formatMoney(planned);
  return {
    label,
    text: `${s} sur ${p}`,
    spent: s,
    planned: p,
    bar: { spent, planned, carried: Math.max(0, carried) },
  };
}

/** The month a line's page opens on with none asked for: the one the line is in (its account's own), else the budget's (_Hors plan_). */
export function lineHeaderMonth(
  line: Pick<Line, "defaultAccountId"> | null,
  today: IsoDate,
  ctx: CalendarContext,
): MonthKey {
  return line ? lineMonthOf(line, today, ctx) : budgetMonthOf(today, ctx.rules);
}

/** The header for a spending line in `input`'s month; null for any other line. */
export function lineHeaderModel(
  input: MonthInput,
  lineId: Id,
  today: IsoDate,
): LineHeaderModel | null {
  const progress = lineProgress(input, today).find((p) => p.lineId === lineId);
  const line = input.lines.find((l) => l.id === lineId);
  if (!progress || !line) return null;
  // The month the line is in: on 3 January, janvier for an account on the 2nd.
  const current = lineMonthOf(line, today, input);
  const week =
    progress.week && input.month === current
      ? progressOf(
          "Cette semaine",
          progress.week.spent,
          progress.week.planned,
          0,
        )
      : null;
  const planned = planFor(input.month, input).find((p) => p.line.id === lineId);
  const schedule = planned
    ? lineMeta(planned, { month: input.month, current }).text
    : "";
  const over =
    week && week.bar.spent > week.bar.planned
      ? week.bar.spent - week.bar.planned
      : progress.over;
  // The row's words, as Home says them (a closed month words it the same).
  const kind =
    input.month === current
      ? "current"
      : input.month > current
        ? "future"
        : "pastOpen";
  const sentence = lineProgressView(progress, line, {
    kind,
    month: input.month,
  }).sentence;
  return {
    name: line.name,
    line,
    week,
    month: progressOf(
      "Ce mois-ci",
      progress.spent,
      progress.planned,
      progress.carried,
    ),
    schedule,
    move: over > 0 ? over : null,
    over: sentence?.tone === "over" ? sentence.text : null,
  };
}

/**
 * The rows `/line/[id]` lists for a month: those that count for it
 * (`countedMonthOf`), whatever their dates, and none from before the first
 * month's start (`countedRows`), so they add up to the figure
 * that opened the page (a line's on Home, in the check-in or the close).
 */
export function lineTransactions(
  data: { transactions: Transaction[]; lines: Pick<Line, "id">[] },
  lineId: Id | "unplanned",
  month: MonthKey,
  ctx: RowContext,
): Transaction[] {
  const rows = monthTransactions(
    countedRows(data.transactions, ctx),
    month,
    ctx,
  );
  return lineId === "unplanned"
    ? unplannedTransactions(rows, data.lines)
    : rows.filter((t) => t.lineId === lineId);
}

/** _Hors plan_: the live expenses and refunds on no line (or a line not in the plan). */
export function unplannedTransactions(
  txs: Transaction[],
  lines: Pick<Line, "id">[],
): Transaction[] {
  const ids = new Set(lines.map((l) => l.id));
  return txs.filter(
    (t) =>
      t.deletedAt === null &&
      (t.type === "expense" || t.type === "refund") &&
      (t.lineId === null || !ids.has(t.lineId)),
  );
}
