// What a line can do from its menu on Plan, on both apps: in the month shown
// (_Pas ce mois-ci_, _Prendre sur une autre ligne_ and what its sheet
// offers), and _Monter_ / _Descendre_ among the lines drawn beside it
// (plan.md § Line editor, patterns § Money moves). Pure, over the month's own
// input; the screens send the writes.
import { isUndated, type Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { lineProgress, moveSources } from "../engine/month";
import { planFor, planOverrideAmount } from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import { type HomeMonthKind, lineProgressView } from "../ui/home";
import { postponeTo } from "../ui/undated";

export type MonthActions = {
  /** The amount that plans 0 for the line this month; null when it can't be skipped. */
  skip: (line: Line) => Cents | null;
  /** The month _Déplacer_ takes a purchase with no date to; null when it can't. */
  postpone: (line: Line) => MonthKey | null;
  /** Whether money can go to the line this month. */
  takes: (line: Line) => boolean;
  /** What the line is over by, for the move sheet; 0 when nothing is missing. */
  over: (line: Line) => Cents;
};

const NONE: MonthActions = {
  skip: () => null,
  postpone: () => null,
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
  }: {
    closed: boolean;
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
    isUndated(line)
      ? progress.get(line.id)?.done === true
      : line.kind === "spending"
        ? (progress.get(line.id)?.spent ?? 0) !== 0
        : input.transactions.some(
            (t) =>
              t.lineId === line.id &&
              t.deletedAt === null &&
              (t.occurrenceMonth ?? t.countsFor) === month,
          );
  return {
    postpone: (line) =>
      (planned.get(line.id)?.planned ?? 0) > 0 && !started(line)
        ? postponeTo(line, month, input)
        : null,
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

// ---- _Monter_ / _Descendre_: among the lines drawn beside it, its group's of
// one kind in the month shown. A line the month doesn't show keeps its place,
// so one press is always one step on the screen. ----

/** The line drawn `by` places away, or null at the edge (or not drawn). */
export function lineNeighbour(
  drawn: readonly Line[],
  line: Pick<Line, "id">,
  by: -1 | 1,
): Line | null {
  const i = drawn.findIndex((l) => l.id === line.id);
  return i < 0 ? null : (drawn[i + by] ?? null);
}

/**
 * The sortOrder writes that move `line` past its drawn neighbour: the two
 * swap theirs. Two on one sortOrder can't: then the group's lines (`lines`,
 * the hidden ones too) are numbered again in their new order.
 */
export function lineMovePatches(
  lines: readonly Line[],
  drawn: readonly Line[],
  line: Line,
  by: -1 | 1,
): { id: Id; sortOrder: number }[] {
  const other = lineNeighbour(drawn, line, by);
  if (!other) return [];
  if (other.sortOrder !== line.sortOrder) {
    return [
      { id: line.id, sortOrder: other.sortOrder },
      { id: other.id, sortOrder: line.sortOrder },
    ];
  }
  const order = lines
    .filter((l) => l.groupId === line.groupId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const i = order.findIndex((l) => l.id === line.id);
  const j = order.findIndex((l) => l.id === other.id);
  order[i] = other;
  order[j] = line;
  return order.flatMap((l, index) =>
    l.sortOrder === index ? [] : [{ id: l.id, sortOrder: index }],
  );
}
