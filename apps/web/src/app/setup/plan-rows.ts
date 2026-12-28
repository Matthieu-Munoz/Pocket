// Step 3's lines as flat bars, and its pinned margin (onboarding design
// § Setup): the amounts and the words are Plan's own, for the month.
import {
  type Cents,
  formatMoney,
  type Group,
  type Line,
  lineIcon,
  type MonthKey,
  monthName,
  NBSP,
  type PlanBar,
  type PlanBoard,
  parseMonthKey,
  SETUP_FLOW_COPY,
  spokenMoney,
} from "@pocket/shared";
import type { buildPlanView, PlanRow } from "@/ui/plan/plan-view";

export type SetupLineRow = {
  line: Line;
  group: Group;
  icon: string;
  amount: Cents;
  /** After the amount: _le 5_, or the month it falls in. */
  note: string;
  /** Counted nowhere this month: drawn empty. */
  outline: boolean;
  /** Its bar's length, 0 to 1. */
  level: number;
  spoken: string;
};

/** The shortest bar holds its icon. */
const SHORTEST = 0.12;

/**
 * The month's bar on Plan's board, or, counted nowhere, a yearly line not due
 * with the month it falls in (S3), or one that starts later with its first
 * month: _dès mars_, a one-off _en mars_. One every few months starts in the
 * first month it falls in.
 */
function barOf(
  row: PlanRow,
  bar: PlanBar | undefined,
  month: MonthKey,
): Pick<PlanBar, "amount" | "hint" | "outline" | "spoken"> {
  if (bar) return bar;
  const off = (amount: Cents, hint: string) => ({
    amount,
    hint,
    outline: true,
    spoken: [row.line.name, spokenMoney(amount, { planned: true }), hint]
      .filter(Boolean)
      .join(", "),
  });
  const long = (key: MonthKey) => monthName(parseMonthKey(key)[1], "long");
  if (row.notDue)
    return off(row.notDue.amount, `en ${long(row.notDue.dueMonth)}`);
  const { line } = row;
  const once = line.frequency === "once";
  // A yearly line's anchor is only the month it comes back in.
  const first = line.frequency === "yearly" ? null : line.anchorMonth;
  const start =
    first !== null && first > line.startMonth ? first : line.startMonth;
  return off(
    row.amount,
    start > month ? `${once ? "en" : "dès"} ${long(start)}` : "",
  );
}

/**
 * Every line in the order it was added (ids are made in order), so a new bar
 * comes last and one put back takes its place again; all on one scale.
 */
export function planRows(
  view: ReturnType<typeof buildPlanView>,
  board: PlanBoard,
  month: MonthKey,
): SetupLineRow[] {
  const bars = new Map(
    board.sections.flatMap((s) =>
      s.clusters.flatMap((c) => c.rows.map((b) => [b.line.id, b] as const)),
    ),
  );
  const rows = view.groups
    .flatMap(({ group, rows }) =>
      rows.map((row) => {
        const { amount, hint, outline, spoken } = barOf(
          row,
          bars.get(row.line.id),
          month,
        );
        return {
          line: row.line,
          group,
          icon: lineIcon(row.line, group),
          amount,
          note: hint,
          outline,
          spoken,
        };
      }),
    )
    .sort((a, b) => (a.line.id < b.line.id ? -1 : 1));
  const most = Math.max(1, ...rows.map((r) => (r.outline ? 0 : r.amount)));
  return rows.map((r) => ({
    ...r,
    level: r.outline ? 0 : Math.max(SHORTEST, r.amount / most),
  }));
}

/** The pinned figure: a full month's margin, _X de trop_ below zero, a dash with no line. */
export function marginStrip(
  margin: Cents,
  hasLines: boolean,
): { text: string; spoken: string } {
  const copy = SETUP_FLOW_COPY;
  if (!hasLines) return { text: copy.marginNone, spoken: "" };
  const say = (words: string) => `${copy.margin}${NBSP}: ${words}.`;
  return margin < 0
    ? {
        text: copy.marginOver(formatMoney(-margin)),
        spoken: say(copy.marginOver(spokenMoney(-margin))),
      }
    : {
        text: formatMoney(margin),
        spoken: say(spokenMoney(margin, { planned: true })),
      };
}
