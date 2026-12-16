// The check-in page's pure parts (weekly-check-in.md; Phase 6, Task WC1),
// and its data from the browser's store (local-first plan, Task WM1).
// Every word comes from @pocket/shared (ui/checkin.ts, ui/home.ts); this
// module only picks and shapes.
import {
  type Account,
  type AddBundle,
  addBundle,
  addMonths,
  budgetMonthOf,
  type CalendarContext,
  checkInMonthTitle,
  checkInReviewOf,
  checkInUnplannedMeta,
  checkInUnplannedSpoken,
  checkInWeek,
  clockOn,
  type DateRange,
  firstMonthOf,
  type Group,
  type Id,
  type IsoDate,
  isoDateSchema,
  type Line,
  type LineProgressView,
  type LocalState,
  ledgerCalendar,
  likelyLines,
  lineProgressView,
  listMonthsOf,
  type MonthInfo,
  type MonthKey,
  type MonthStartRule,
  monthOverAfter,
  type PlanContext,
  POCKET_TIME_ZONE,
  type Pot,
  progressToday,
  recentCheckIns,
  settingsResponseOf,
  sinceMonth,
  type Transaction,
  type TransactionUpsert,
  todayIn,
  type WeekReview,
} from "@pocket/shared";
import {
  type ActivityWorld,
  type RowAvatar,
  rowAvatar,
  rowNameOf,
} from "@/ui/activity/rows";
import { type AddData, planContextOf, plannedByLine } from "@/ui/add/add-view";

/** What the check-in page reads (`checkInDataOf`). */
export type CheckInData =
  | { kind: "setup" }
  | {
      kind: "review";
      today: IsoDate;
      review: WeekReview;
      /** Today's budget month (the line editor's link). */
      current: MonthKey;
      rules: MonthStartRule[];
      groups: Group[];
      /** Active and archived. */
      lines: Line[];
      accounts: Account[];
      pots: Pick<Pot, "id" | "name" | "accountId">[];
      defaultAccountId: Id | null;
      /** The two suggested lines on every hors plan row. */
      chips: { id: Id; name: string }[];
      /** The picker's plan for this month, by line. */
      planned: [Id, number][];
      /** _Décembre est terminé._: a month that ended in the week, not closed. */
      monthEnded: MonthKey | null;
    };

/** Add's data as the line picker and the chips read it (`load-add.ts`'s shape). */
function addDataOf(add: AddBundle): AddData {
  const seen = new Set<string>();
  return {
    today: add.today,
    rules: add.rules,
    groups: add.groups,
    lines: add.lines,
    overrides: add.overrides,
    accounts: add.accounts,
    pots: add.pots,
    pendingTransfers: add.pendingTransfers,
    defaultAccountId: add.defaultAccountId,
    tags: add.tags,
    // Each row once, in the order first seen.
    transactions: [...add.recent, ...add.months].filter((tx) => {
      if (seen.has(tx.id)) return false;
      seen.add(tx.id);
      return true;
    }),
    progress: progressToday(add.monthInput, add.today),
  };
}

/**
 * The check-in page from the local state: the week `?week=` names (any of
 * its days), else the shared `checkInWeek` at `now`'s Paris time of day on
 * the (pinnable) today; its review, the chips' two lines, the picker's plan,
 * the names rows need, and the month that ended in the week if it isn't
 * closed. Before setup: `setup` (Home).
 */
export function checkInDataOf(
  state: LocalState,
  {
    today,
    now,
    week: param,
  }: { today: IsoDate; now: Date; week?: string | string[] },
): CheckInData {
  const { settings, rules } = settingsResponseOf(state);
  if (settings.setupDoneAt === null || rules.length === 0) {
    return { kind: "setup" };
  }
  const asked = isoDateSchema.safeParse(
    Array.isArray(param) ? param[0] : param,
  );
  // Setup's own Monday reviews the week it starts (Phase 7, F1-2); a restart
  // is a setup of its own: the day the balances were given.
  const setupDay =
    firstMonthOf(rules)?.start.day ??
    todayIn(POCKET_TIME_ZONE, new Date(settings.setupDoneAt));
  const week = asked.success
    ? asked.data
    : checkInWeek(
        today,
        clockOn(today, now),
        recentCheckIns(state, today),
        setupDay,
      ).start;
  const review = checkInReviewOf(state, { today, week });
  if (!review) return { kind: "setup" };
  const add = addDataOf(addBundle(state, { today }));
  const months = listMonthsOf(state, today)?.months ?? [];
  const month = review.monthReminder.month;
  return {
    kind: "review",
    today,
    review,
    current: months.find((m) => m.current)?.month ?? month,
    rules,
    groups: add.groups,
    lines: add.lines,
    accounts: add.accounts,
    pots: add.pots.map((p) => ({
      id: p.id,
      name: p.name,
      accountId: p.accountId,
    })),
    defaultAccountId:
      review.balanceCheck?.accountId ?? settings.defaultAccountId ?? null,
    chips: chipLines(planContextOf(add), today),
    planned: [...plannedByLine(add)],
    monthEnded: monthEndedInWeek(
      months,
      ledgerCalendar(state, rules),
      review.week,
      today,
    ),
  };
}

/** _Reste à dépenser en décembre_, the first month _depuis le 15 décembre_. */
export function checkInFigureTitle(
  month: MonthKey,
  rules: MonthStartRule[],
): string {
  const since = sinceMonth(month, rules);
  return since
    ? `${checkInMonthTitle(month)}, ${since}`
    : checkInMonthTitle(month);
}

/**
 * Whether the month's pace shows, as on Home: not when nothing is left, nor on
 * the month's last day (there the pace is the whole figure).
 */
export const hasPace = ({
  forecast,
  perDay,
}: WeekReview["monthReminder"]): boolean => forecast > 0 && perDay < forecast;

/** How many suggested lines a hors plan row offers before _Autre…_. */
const CHIP_LINES = 2;

/**
 * The chips' lines (weekly-check-in.md § Data, _Chip suggestions_): the two
 * most used spending lines by the line picker's ranking (likely lines over
 * the last 30 days, then plan order), never guessed from the description.
 */
export function chipLines(
  ctx: PlanContext,
  today: IsoDate,
): { id: Id; name: string }[] {
  const month = budgetMonthOf(today, ctx.rules);
  return likelyLines({ mode: "expense", month, today, ctx })
    .filter((l) => l.line.kind === "spending")
    .slice(0, CHIP_LINES)
    .map((l) => ({ id: l.line.id as Id, name: l.line.name }));
}

export type UnplannedRowView = {
  id: Id;
  /** The expense's name, else its description, else _Hors plan_. */
  title: string;
  /** _Mercredi 9 décembre_, _Samedi 12 décembre, Espèces_. */
  meta: string;
  amount: Transaction["amount"];
  avatar: RowAvatar;
  /** _Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Animaux, Autre._ */
  spoken: string;
};

/**
 * A _Hors plan à ranger_ row. Titled by `rowName` when the expense has a
 * name; an unnamed one (the seed's _Pharmacie_ is a description) by its
 * description, since every row here is hors plan already. The account shows
 * only when it isn't the default one.
 */
export function unplannedRowView(
  tx: Transaction,
  world: ActivityWorld,
  chips: string[],
): UnplannedRowView {
  const named = rowNameOf(tx, world);
  const title =
    tx.name?.trim() || tx.description?.trim() || named?.primary || "";
  const other =
    tx.accountId === world.defaultAccountId
      ? null
      : (world.accounts.find((a) => a.id === tx.accountId)?.name ?? null);
  return {
    id: tx.id as Id,
    title,
    meta: checkInUnplannedMeta(tx.date, other),
    amount: tx.amount,
    avatar: rowAvatar(tx, world),
    spoken: checkInUnplannedSpoken({
      name: title,
      amount: tx.amount,
      date: tx.date,
      chips,
    }),
  };
}

/**
 * The upsert a chip writes: the stored expense with `lineId` (null: back to
 * hors plan, _Annuler_), its name, emoji, account and everything else kept.
 */
export function assignUpsert(
  tx: Transaction,
  lineId: Id | null,
): TransactionUpsert {
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor: tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId,
    description: tx.description,
    name: tx.name,
    emoji: tx.emoji,
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
  };
}

/**
 * A weekly line in _Cette semaine_: Home's line row for its week (the week
 * bar, _34,50 € sur 35 €_, round 2's overspend look and _8 € de plus cette
 * semaine_), without Home's month line, _Cette semaine_ label or _Prendre
 * sur une autre ligne_; spoken for the week only.
 */
export function weeklyLineView(
  row: WeekReview["weeklyLines"][number],
  line: Pick<Line, "name">,
  week: DateRange,
  month: MonthKey,
): LineProgressView {
  const over = Math.max(0, row.spent - row.planned);
  const view = lineProgressView(
    {
      lineId: row.lineId,
      month,
      planned: row.planned,
      carried: 0,
      spent: row.spent,
      over,
      week: { ...week, planned: row.planned, spent: row.spent, over },
    },
    line,
    { kind: "current", month },
  );
  // Home's sentence is _[week]. Ce mois-ci [month]._: the week's alone here.
  const [weekPart] = view.spoken.split(". Ce mois-ci");
  return {
    ...view,
    weekLabel: null,
    monthLine: null,
    move: null,
    spoken: weekPart?.endsWith(".") ? weekPart : `${weekPart}.`,
  };
}

/**
 * _Décembre est terminé._ at the top (weekly-check-in.md § States, _Month to
 * close_): the budget month that ended during the reviewed week, for every
 * active account too (`monthOverAfter`), when it isn't closed. An older month
 * still open doesn't hide it.
 */
export function monthEndedInWeek(
  months: readonly Pick<MonthInfo, "month" | "status">[],
  calendar: CalendarContext,
  week: DateRange,
  today: IsoDate,
): MonthKey | null {
  const month = budgetMonthOf(week.start, calendar.rules);
  // The one before too: an account that starts later can end it this week.
  for (const ended of [addMonths(month, -1), month]) {
    const info = months.find((m) => m.month === ended);
    if (!info || info.status === "closed") continue;
    const end = monthOverAfter(ended, calendar);
    if (end >= week.start && end <= week.end && end < today) return ended;
  }
  return null;
}

/**
 * Home's check-in banner (home.md § Banners, priority 3): _Faire le point_
 * opens the check-in; ✕ hides that week's banner until the next app start
 * (the session).
 */
export function checkInBannerTarget(week: IsoDate): {
  href: string;
  key: string;
  storage: "checkIn";
} {
  return { href: "/check-in", key: `checkIn:${week}`, storage: "checkIn" };
}

/**
 * Where a row assigned here is: in its 2 s window with _Annuler_
 * (`shown`), closing up (`collapsing`, inert), then out of the list (`gone`).
 */
export type AssignedPhase = "shown" | "collapsing" | "gone";

/**
 * The _Hors plan à ranger_ rows: the store's, plus those assigned here
 * until they have collapsed (the store no longer lists them once they have
 * a line), by date. A row leaves only after its collapse, so the list
 * closes up instead of jumping.
 */
export function unplannedRows(
  unplanned: readonly Transaction[],
  assigned: Readonly<Record<string, { phase: AssignedPhase }>>,
  known: ReadonlyMap<string, Transaction>,
): Transaction[] {
  const listed = new Set<string>(unplanned.map((tx) => tx.id));
  return [
    ...unplanned,
    ...Object.entries(assigned)
      .filter(([id, a]) => !listed.has(id) && a.phase !== "gone")
      .flatMap(([id]) => {
        const tx = known.get(id);
        return tx ? [tx] : [];
      }),
  ].sort((a, b) =>
    a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1,
  );
}
