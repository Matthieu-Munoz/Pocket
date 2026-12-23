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
  checkInWeek,
  clockOn,
  type DateRange,
  firstMonthOf,
  type Group,
  type Id,
  type IsoDate,
  isoDateSchema,
  type Line,
  type LocalState,
  ledgerCalendar,
  listMonthsOf,
  type MonthInfo,
  type MonthKey,
  type MonthStartRule,
  monthOverAfter,
  POCKET_TIME_ZONE,
  type PointBundle,
  type Pot,
  pointBundle,
  progressToday,
  recentCheckIns,
  settingsResponseOf,
  sinceMonth,
  type Transaction,
  type TransactionUpsert,
  todayIn,
  transactionsDatedBetweenOf,
  type WeekReview,
} from "@pocket/shared";
import type { AddData } from "@/ui/add/add-view";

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
      pots: Pick<Pot, "id" | "name" | "accountId" | "icon">[];
      defaultAccountId: Id | null;
      /** _Décembre est terminé._: a month that ended in the week, not closed. */
      monthEnded: MonthKey | null;
      /** The locked page's slips, days and figures (`pointBundle`). */
      point: NonNullable<PointBundle>;
      /** The week's operations, for the day read and _Tes achats_. */
      transactions: Transaction[];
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
    closes: add.monthInput.closes.map(({ month, reopenedAt }) => ({
      month,
      reopenedAt,
    })),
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
  const point = pointBundle(state, { today, week });
  if (!review || !point) return { kind: "setup" };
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
      icon: p.icon,
    })),
    defaultAccountId:
      review.balanceCheck?.accountId ?? settings.defaultAccountId ?? null,
    monthEnded: monthEndedInWeek(
      months,
      ledgerCalendar(state, rules),
      review.week,
      today,
    ),
    point,
    transactions: transactionsDatedBetweenOf(
      state,
      review.week.start,
      review.week.end,
    ).filter((t) => t.deletedAt === null),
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
