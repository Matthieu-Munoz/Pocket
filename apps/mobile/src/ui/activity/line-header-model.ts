// The header of Activity filtered by one line (activity.md § Filtered by a
// line): a weekly line's week, and whether _Prendre sur une autre ligne_
// applies (the line is over). Figures from the engine's `lineProgress` on
// the phone's month input, words from `@pocket/shared`. Pure.
import {
  budgetMonthOf,
  type CalendarContext,
  type Cents,
  formatMoney,
  type Id,
  type IsoDate,
  type Line,
  lineMonthOf,
  lineProgress,
  lineProgressView,
  type MonthInput,
  type MonthKey,
} from "@pocket/shared";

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
    move: over > 0 ? over : null,
    over: sentence?.tone === "over" ? sentence.text : null,
  };
}
