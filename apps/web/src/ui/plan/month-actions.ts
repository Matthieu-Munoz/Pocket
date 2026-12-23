// What a line can do in the month Plan shows, for its menu (plan.md § Line
// editor, patterns § Money moves): _Pas ce mois-ci_, _Prendre sur une autre
// ligne_ and what its sheet offers. Pure, over the month's own input.
import {
  type Cents,
  type HomeMonthKind,
  type Id,
  type IsoDate,
  type Line,
  lineProgress,
  lineProgressView,
  type MonthInput,
  type MonthKey,
  moveSources,
  planFor,
  planOverrideAmount,
} from "@pocket/shared";

export type MonthActions = {
  /** The amount that plans 0 for the line this month; null when it can't be skipped. */
  skip: (line: Line) => Cents | null;
  /** Whether money can go to the line this month. */
  takes: (line: Line) => boolean;
  /** What the line is over by, for the move sheet; 0 when nothing is missing. */
  over: (line: Line) => Cents;
};

const NONE: MonthActions = {
  skip: () => null,
  takes: () => false,
  over: () => 0,
};

export const monthKindOf = (
  month: MonthKey,
  current: MonthKey,
): HomeMonthKind =>
  month === current ? "current" : month > current ? "future" : "pastOpen";

/** `input` is the shown month's; a closed month's amounts don't change. */
export function monthActions(
  input: MonthInput,
  {
    closed,
    current,
    today,
  }: { closed: boolean } & {
    current: MonthKey;
    today: IsoDate;
  },
): MonthActions {
  if (closed) return NONE;
  const { month } = input;
  const planned = new Map(planFor(month, input).map((p) => [p.line.id, p]));
  const progress = new Map(
    lineProgress(input, today).map((p) => [p.lineId, p]),
  );
  /** Paid, received, set aside or spent from already: there is nothing to skip. */
  const started = (line: Line) =>
    line.kind === "spending"
      ? (progress.get(line.id)?.spent ?? 0) !== 0
      : input.transactions.some(
          (t) =>
            t.lineId === line.id &&
            t.deletedAt === null &&
            (t.occurrenceMonth ?? t.countsFor) === month,
        );
  return {
    skip: (line) => {
      const row = planned.get(line.id);
      if (
        !row ||
        row.planned <= 0 ||
        line.archivedAt !== null ||
        // Its payments add up to a total: one is changed, not skipped.
        line.instalmentCount !== null ||
        started(line)
      )
        return null;
      return planOverrideAmount(input, { ...line, amount: 0 });
    },
    takes: (line) =>
      line.kind === "spending" &&
      line.archivedAt === null &&
      planned.has(line.id),
    over: (line) => {
      const own = progress.get(line.id);
      if (!own) return 0;
      const kind = monthKindOf(month, current);
      return Math.max(
        0,
        lineProgressView(own, line, { kind, month }).move ?? 0,
      );
    },
  };
}

/** The lines that can give to `line` this month. */
export const sourcesFor = (input: MonthInput, today: IsoDate, line: Id) =>
  moveSources(input, today, { lineId: line, amount: 0 });
