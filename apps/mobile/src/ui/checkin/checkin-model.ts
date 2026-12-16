// _Le point de la semaine_ on the phone (weekly-check-in.md; Phase 6 plan,
// lane mobile-checkin). Pure: no clock, no React. The figures are the
// engine's `weekReview` on the cache (`localWeekReview`, mobile-habits-data),
// which week and Home's banner the shared `checkInWeek` and `checkInBanner`,
// the words `@pocket/shared`'s ui/checkin.ts. What this module adds is the
// phone's side: a pinned day (the emulator), the page's rows built from the
// cache (the weekly lines as Line rows, the hors plan rows with their chips,
// next week as Upcoming rows) and the balance step's account, which is the
// bootstrap's default account and its balance (as `GET check-in` answers),
// the engine's own pick only when there is none.
import {
  budgetMonthOf,
  type Cents,
  CHECKIN_COPY,
  type CheckInBanner,
  checkInBalanceTitle,
  checkInBanner,
  checkInDoneText,
  checkInFirstWeekText,
  checkInLateChangeText,
  checkInMonthEnded,
  checkInMonthTitle,
  checkInPerDayText,
  checkInRangeText,
  checkInShortText,
  checkInStraddleText,
  checkInTotalSpoken,
  checkInUnplannedMeta,
  checkInUnplannedSpoken,
  checkInWeek,
  checkInWeekTitle,
  formatMoney,
  type Id,
  type IsoDate,
  isoDateSchema,
  type Line,
  type LineProgress,
  likelyLines,
  lineProgressView,
  type MonthKey,
  monthOverAfter,
  POCKET_TIME_ZONE,
  sinceMonth,
  spokenMoney,
  type Transaction,
  type WeekReview,
} from "@pocket/shared";
import { localWeekReview } from "@/data/checkin";
import { monthToCloseFor } from "@/data/close";
import { dayOf, deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { type RowText, rowContext, rowText } from "../activity/days";
import { type PickerSection, pickerSections } from "../add/lines";
import {
  type HomeLineRow,
  type HomeUpcomingRow,
  homeContext,
  upcomingRowFor,
} from "../home/home-model";

// ---- the clock ----

/** `at`'s wall clock in Paris, as `Date.UTC` reads it (whole seconds). */
function parisWallMs(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
}

/**
 * The clock the banner reads: `now`, or, when `today` is pinned
 * (`EXPO_PUBLIC_POCKET_TODAY`, the emulator) to another day than `now`'s in
 * Paris, `today` at `now`'s Paris time of day. As the server's `clockOn`:
 * the shared `checkInBanner` reads its day from the clock.
 */
export function clockOn(today: IsoDate, now: Date): Date {
  if (dayOf(now.toISOString()) === today) return now;
  const ms = now.getTime() % 1000;
  const time = (parisWallMs(now) % 86_400_000) + ms;
  const wall = Date.parse(`${today}T00:00:00.000Z`) + time;
  // The instant whose Paris wall clock is `wall`: guess with now's offset,
  // then correct with the offset at the guess (a DST change between them).
  const offsetAt = (at: number) =>
    parisWallMs(new Date(at)) - (at - (((at % 1000) + 1000) % 1000));
  let instant = wall - offsetAt(now.getTime());
  instant = wall - offsetAt(instant);
  return new Date(instant);
}

// ---- which week ----

/**
 * The day whose week the page reviews: `?week=` (any day of it), else the
 * week `checkInWeek` picks (Monday still reviews last week if it isn't done).
 */
export function reviewDay(
  param: string | undefined,
  data: Pick<LocalData, "checkIns" | "settings">,
  today: IsoDate,
  now: Date = new Date(),
): IsoDate {
  const asked = isoDateSchema.safeParse(param);
  if (asked.success) return asked.data;
  return checkInWeek(
    today,
    clockOn(today, now),
    data.checkIns,
    setupDayOf(data),
  ).start;
}

/**
 * The day setup was done (Paris), or null before: a week that ended before
 * it has nothing to review, so setup's own Monday opens on the week it
 * starts (the shared `checkInWeek`'s `setupDay`, as the web's checkin-view).
 */
export function setupDayOf(data: Pick<LocalData, "settings">): IsoDate | null {
  const at = data.settings.setupDoneAt;
  return at === null ? null : dayOf(at);
}

/**
 * Home's _Le point de la semaine_ banner from the cache (home.md § Banners,
 * priority 3), as the server's `checkInBannerOf`: null before setup is done,
 * outside the reminder's day and time to the end of Monday, or once the
 * week is done (a queued _Terminer_ included).
 */
export function homeCheckIn(
  data: LocalData,
  today: IsoDate,
  now: Date,
): CheckInBanner | null {
  const { settings } = data;
  if (settings.setupDoneAt === null || data.rules.length === 0) return null;
  const setupDay = dayOf(settings.setupDoneAt);
  const clock = clockOn(today, now);
  const week = checkInWeek(today, clock, data.checkIns, setupDay);
  // Due at this hour at all? Asked with a placeholder before the engine runs.
  const due = checkInBanner(
    settings.reminders,
    data.checkIns,
    clock,
    { week, spent: 0 },
    setupDay,
  );
  if (due === null) return null;
  const review = localWeekReview(data, today, week.start);
  if (!review) return null;
  return checkInBanner(
    settings.reminders,
    data.checkIns,
    clock,
    { week, spent: review.spent },
    setupDay,
  );
}

/**
 * The banner at `now` on its own day: `deviceToday(now)` (the pinned day in a
 * development build), so Home left open across midnight follows the clock
 * (Monday 00:01 keeps last week's banner, Tuesday 00:01 takes it away)
 * instead of a `today` read when Home last rendered.
 */
export function homeCheckInAt(
  data: LocalData,
  now: Date,
): CheckInBanner | null {
  return homeCheckIn(data, deviceToday(now), now);
}

// ---- the page ----

export type CheckInView = {
  title: string;
  /** _Semaine du 7 déc._ */
  subtitle: string;
  /** _Fait dimanche à 19:05_ under the title, once done. */
  doneText: string | null;
  /** _Terminer_, or _Fermer_ once done. */
  button: string;
  done: boolean;
  /** _Décembre est terminé._ with _Clôturer décembre_, when a month ended in the week. */
  monthEnded: { month: MonthKey; text: string; action: string } | null;
  /** The week's total (null when nothing was spent). */
  total: { spent: Cents; range: string; spoken: string } | null;
  /** _Rien dépensé cette semaine._ in place of the total. */
  nothingSpent: string | null;
  /** The weekly lines as Line rows (week figures only). */
  lines: HomeLineRow[];
  /** The month in one line. */
  month: {
    title: string;
    /** Null in a short month: _Il manque 52,15 € en décembre_, alone. */
    leftToSpend: Cents | null;
    /** Null when there is no pace, as on Home. */
    perDay: string | null;
    /** The whole, its figures in words for TalkBack (10-accessibility § Money). */
    spoken: string;
  };
  /** Straddle, first week and late-change notes, in that order. */
  notes: string[];
  /** Next week's dated lines as Upcoming rows. */
  nextWeek: HomeUpcomingRow[];
};

/**
 * The month in one line: Home's figure and its pace. Below zero, _Il manque_
 * alone; with nothing left or on the month's last day, no pace (there it is
 * the whole figure). `since`: _depuis le 15 décembre_, the first month.
 */
export function monthLine(
  { month, forecast, perDay, monthEnd }: WeekReview["monthReminder"],
  since: string | null,
): CheckInView["month"] {
  const inWords = (text: string, cents: Cents) =>
    text.replace(formatMoney(cents), spokenMoney(cents));
  if (forecast < 0) {
    const short = checkInShortText(forecast, month);
    return {
      title: short,
      leftToSpend: null,
      perDay: null,
      spoken: `${inWords(short, -forecast)}.`,
    };
  }
  const title = since
    ? `${checkInMonthTitle(month)}, ${since}`
    : checkInMonthTitle(month);
  const pace =
    forecast > 0 && perDay < forecast
      ? checkInPerDayText(perDay, monthEnd)
      : null;
  return {
    title,
    leftToSpend: forecast,
    perDay: pace,
    spoken:
      `${title}, ${spokenMoney(forecast)}.` +
      (pace ? ` ${inWords(pace, perDay)}.` : ""),
  };
}

/** A weekly line's week as Home's Line row, without the month's line or the move. */
function weeklyLineRow(
  w: WeekReview["weeklyLines"][number],
  week: WeekReview["week"],
  month: MonthKey,
  data: Pick<LocalData, "lines" | "groups">,
): HomeLineRow | null {
  const line = data.lines.find((l) => l.id === w.lineId);
  if (!line) return null;
  const over = Math.max(0, w.spent - w.planned);
  const progress: LineProgress = {
    lineId: w.lineId,
    month,
    planned: w.planned,
    carried: 0,
    spent: w.spent,
    over,
    week: { ...week, planned: w.planned, spent: w.spent, over },
  };
  const view = lineProgressView(progress, line, { kind: "current", month });
  // _Courses, cette semaine 34 euros 50 dépensés sur 35 prévus, reste 50
  // centimes._: the month's part says nothing here.
  const [weekPart = view.spoken] = view.spoken.split(" Ce mois-ci");
  return {
    line,
    group: data.groups.find((g) => g.id === line.groupId) ?? null,
    month,
    view: {
      ...view,
      weekLabel: null,
      monthLine: null,
      move: null,
      spoken: weekPart,
    },
  };
}

/** A month to close whose last day falls in the week. */
function monthEndedIn(
  week: WeekReview["week"],
  data: Pick<LocalData, "closes" | "rules" | "accounts">,
  today: IsoDate,
): CheckInView["monthEnded"] {
  const month = monthToCloseFor(data, today);
  if (month === null) return null;
  const end = monthOverAfter(month, data);
  if (end < week.start || end > week.end) return null;
  return { month, ...checkInMonthEnded(month) };
}

export function checkInView(
  review: WeekReview,
  data: LocalData,
  today: IsoDate,
): CheckInView {
  const { week } = review;
  const ctx = homeContext(data, today);
  const done = review.doneAt !== null;
  // The first month is partial: _…, depuis le 15 décembre_.
  const since = sinceMonth(review.monthReminder.month, data.rules);
  const lines = review.weeklyLines
    .map((w) => weeklyLineRow(w, week, review.monthReminder.month, data))
    .filter((r): r is HomeLineRow => r !== null);
  const nextWeek = review.dueNextWeek
    .map((item) => upcomingRowFor(item, ctx))
    .filter((r): r is HomeUpcomingRow => r !== null);
  const notes = [
    checkInStraddleText(review.straddle),
    checkInFirstWeekText(review.firstWeek),
    ...review.lateChanges.map(checkInLateChangeText),
  ].filter((n): n is string => n !== null);
  return {
    title: CHECKIN_COPY.title,
    subtitle: checkInWeekTitle(week),
    doneText: checkInDoneText(review.doneAt),
    button: done ? CHECKIN_COPY.close : CHECKIN_COPY.finish,
    done,
    monthEnded: monthEndedIn(week, data, today),
    total:
      review.spent === 0
        ? null
        : {
            spent: review.spent,
            range: checkInRangeText(week),
            spoken: checkInTotalSpoken(review.spent, week),
          },
    nothingSpent: review.spent === 0 ? CHECKIN_COPY.nothingSpent : null,
    lines,
    month: monthLine(review.monthReminder, since),
    notes,
    nextWeek,
  };
}

// ---- Hors plan à ranger ----

/** Two chips, then _Autre…_ (weekly-check-in.md § Data: never guessed from the description). */
export const CHIP_COUNT = 2;

/**
 * The two most used spending lines, by the line picker's ranking
 * (`likelyLines`: use over the last 30 days, ties in plan order), among the
 * lines of the expense's budget month.
 */
export function chipLines(
  tx: Pick<Transaction, "date">,
  data: LocalData,
  today: IsoDate,
): Line[] {
  if (data.rules.length === 0) return [];
  return likelyLines({
    mode: "expense",
    month: budgetMonthOf(tx.date, data.rules),
    today,
    ctx: data,
  })
    .filter((c) => c.line.kind === "spending")
    .slice(0, CHIP_COUNT)
    .map((c) => c.line);
}

/**
 * _Autre…_'s line picker for a hors plan expense: the lines of the
 * expense's own budget month, as its chips (a week across a month's start
 * holds expenses of both), in plan order, searched.
 */
export function otherLineSections(
  tx: Pick<Transaction, "date">,
  data: LocalData,
  today: IsoDate,
  query: string,
): PickerSection[] {
  if (data.rules.length === 0) return [];
  return pickerSections({
    type: "expense",
    refund: false,
    month: budgetMonthOf(tx.date, data.rules),
    today,
    ctx: data,
    query,
  });
}

export type UnplannedRowView = {
  tx: Transaction;
  /** The Transaction row's text: the day (and the account when not the default one) as its meta. */
  text: RowText;
  chips: Line[];
  spoken: string;
};

/** A hors plan expense of the week, as its row reads (_Mercredi 9 décembre_; _Samedi 12 décembre, Espèces_). */
export function unplannedRow(
  tx: Transaction,
  data: LocalData,
  today: IsoDate,
  chips: Line[] = chipLines(tx, data, today),
): UnplannedRowView {
  const base = rowText(tx, rowContext(data, today));
  const other =
    tx.accountId !== data.settings.defaultAccountId
      ? (data.accounts.find((a) => a.id === tx.accountId)?.name ?? null)
      : null;
  const meta = checkInUnplannedMeta(tx.date, other);
  // The day takes the meta line, so the words lead: the name (`rowName`),
  // else the description (_Pharmacie_), else _Hors plan_.
  const primary = tx.name?.trim() || tx.description?.trim() || base.primary;
  return {
    tx,
    text: {
      ...base,
      primary,
      lines: [[{ text: meta, icon: null, iconFirst: false, tone: "default" }]],
    },
    chips,
    spoken: checkInUnplannedSpoken({
      name: primary,
      amount: tx.amount,
      date: tx.date,
      chips: chips.map((l) => l.name),
    }),
  };
}

// ---- the balance step ----

export type BalanceStep = {
  accountId: Id;
  /** _Solde du compte courant_. */
  title: string;
  /** _Solde dans Pocket_: the cache's balance (the queue applied). */
  balance: Cents;
};

/**
 * The default account (`settings.defaultAccountId`) and its balance, as the
 * server's `GET check-in` answers; the engine's pick only without one.
 */
export function balanceStep(
  review: Pick<WeekReview, "balanceCheck">,
  data: Pick<LocalData, "settings" | "accounts">,
): BalanceStep | null {
  const id =
    data.settings.defaultAccountId ?? review.balanceCheck?.accountId ?? null;
  if (id === null) return null;
  const account = data.accounts.find((a) => a.id === id);
  if (!account) return null;
  return {
    accountId: account.id,
    title: checkInBalanceTitle(account.name),
    balance: account.balance,
  };
}

/**
 * The hors plan rows shown: the engine's, plus the ones assigned from here
 * while their inline _Annuler_ lasts (the cache already gives them a line),
 * each once, by date then creation, as the engine orders them.
 */
export function withHeld(
  unplanned: readonly Transaction[],
  held: readonly Transaction[],
): Transaction[] {
  const listed = new Set(unplanned.map((t) => t.id));
  return [...unplanned, ...held.filter((t) => !listed.has(t.id))].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}
