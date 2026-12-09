// Home's pure decisions on the web (home.md): which month the page shows,
// where its rows lead, the geometry of a line's bar, what _À venir_ lists
// and what the _Valider_ popover starts with. The words come from the
// home-shared helpers in @pocket/shared (`heroView`, `lineProgressView`,
// `upcomingView`…); nothing here writes copy but _Compte pour_.
import {
  ApiError,
  budgetMonthOf,
  type Cents,
  type DueItem,
  type Id,
  type IsoDate,
  type MonthInfo,
  type MonthKey,
  type MonthStartRule,
  monthKeySchema,
  monthName,
  parseMonthKey,
} from "@pocket/shared";

/** Home's URL for a month: `/` for the current one. */
export function homeHref(month: MonthKey, current: MonthKey): string {
  return month === current ? "/" : `/?month=${month}`;
}

/**
 * The month `?month=` asks for when the switcher offers it (the first budget
 * month to 12 ahead); otherwise the current month. Null when there is none.
 */
export function homeMonth(
  param: string | string[] | undefined,
  months: readonly MonthInfo[],
): MonthInfo | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const parsed = monthKeySchema.safeParse(raw);
  const asked = parsed.success
    ? months.find((m) => m.month === parsed.data)
    : undefined;
  return asked ?? months.find((m) => m.current) ?? null;
}

type Range = { start: IsoDate; end: IsoDate };

/** Activity over the month's dates, keys in Activity's own order. */
function activityOver(month: MonthKey, range: Range, extra: string): string {
  return `/activity?month=${month}&from=${range.start}&to=${range.end}&${extra}`;
}

/** A line row: Activity filtered to the line for the month (with its header). */
export function lineActivityHref(
  lineId: Id,
  month: MonthKey,
  range: Range,
): string {
  return activityOver(month, range, `line=${lineId}`);
}

/** _Hors plan_: Activity filtered to hors plan for the month. */
export function unplannedActivityHref(month: MonthKey, range: Range): string {
  return activityOver(month, range, "unplanned=1");
}

/** An upcoming row, _Modifier la ligne_: the line editor, on the month shown. */
export function planLineHref(
  lineId: Id,
  month: MonthKey,
  current: MonthKey,
): string {
  return month === current
    ? `/plan?line=${lineId}`
    : `/plan?month=${month}&line=${lineId}`;
}

/** Fractions of the track (0 to 1). */
export type BarGeometry = {
  /** The group-accent fill. */
  fill: number;
  /** The plan mark, only when over (null: none). */
  mark: number | null;
  /** Stripes from the mark to the end. */
  over: boolean;
  /** Where the carried amount starts (a positive rollover). */
  rollover: number | null;
};

/**
 * pocket-components § Line progress: under plan the track is the plan; over
 * it, the track is what was spent and the mark sits at the plan; a zero plan
 * with spending is all stripes from the very start.
 */
export function barGeometry({
  spent,
  planned,
  carried,
}: {
  spent: Cents;
  planned: Cents;
  carried: Cents;
}): BarGeometry {
  const plan = Math.max(0, planned);
  const used = Math.max(0, spent);
  if (plan === 0) {
    return used > 0
      ? { fill: 0, mark: 0, over: true, rollover: null }
      : { fill: 0, mark: null, over: false, rollover: null };
  }
  const over = used > plan;
  const track = over ? used : plan;
  const rollover =
    carried > 0 && carried < plan ? (plan - carried) / track : null;
  return {
    fill: over ? plan / track : used / plan,
    mark: over ? plan / track : null,
    over,
    rollover,
  };
}

/** A piece of a sentence: plain words, or the `figure`-th figure given. */
export type FigurePart = { text: string; figure: number | null };

/**
 * A helper's sentence cut around its figures, in order, so each can take
 * its own style (_64,30 € sur 155 € ce mois-ci_: real in ink, plan in
 * pencil). The words stay the helper's. A figure not found: the text whole.
 */
export function splitFigures(
  text: string,
  figures: readonly string[],
): FigurePart[] {
  const parts: FigurePart[] = [];
  let at = 0;
  for (const [i, figure] of figures.entries()) {
    const found = text.indexOf(figure, at);
    if (found < 0) return [{ text, figure: null }];
    if (found > at) parts.push({ text: text.slice(at, found), figure: null });
    parts.push({ text: figure, figure: i });
    at = found + figure.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), figure: null });
  return parts;
}

/** _À venir ce mois-ci_: items still due or upcoming, in the engine's order. */
export function upcomingItems(due: readonly DueItem[]): DueItem[] {
  return due.filter((d) => d.status === "due" || d.status === "upcoming");
}

/**
 * What the _Valider_ popover starts with (patterns § À valider): the planned
 * amount, the due date once it has come (today when validating early: never
 * a future date), the line's account or the default one.
 */
export function validateDefaults(
  item: Pick<DueItem, "planned" | "dueDate">,
  line: { defaultAccountId: Id | null },
  today: IsoDate,
  settings: { defaultAccountId: Id | null },
): { amount: Cents; date: IsoDate; accountId: Id | null } {
  return {
    amount: item.planned,
    date: item.dueDate <= today ? item.dueDate : today,
    accountId: line.defaultAccountId ?? settings.defaultAccountId,
  };
}

/**
 * _Compte pour novembre_ when the date is in another budget month than the
 * item's: a validated item always counts for its own month (plan Decisions).
 */
export function countsForNote(
  date: IsoDate,
  month: MonthKey,
  rules: MonthStartRule[],
): string | null {
  if (budgetMonthOf(date, rules) === month) return null;
  const [, m] = parseMonthKey(month);
  return `Compte pour ${monthName(m, "long")}`;
}

/**
 * Whether a failed write may still have reached the database: no answer
 * (`status` 0, or not an `ApiError` at all) or a server error. A write that
 * isn't idempotent (moving money) must not offer a blind _Réessayer_ then:
 * Home reloads its figures instead. A refusal (4xx) wrote nothing.
 */
export function mayHaveLanded(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.status === 0 || error.status >= 500;
}
