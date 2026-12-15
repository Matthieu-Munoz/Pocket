// The reminders' scheduler (Phase 6 plan, Task N1; patterns.md §
// Notifications). Pure: the reminders, what the phone knows now and the
// notifications already scheduled in, the ones to cancel and to schedule out.
// device.ts runs it after each sync, each save, each settings change and
// each return to the foreground.
//
// - Every notification is a one-off at an instant computed from Paris wall
//   time (the owner's 20:30 is Paris's, whatever the phone's zone), never a
//   repeating trigger in the phone's own zone. The next REMINDER_HORIZON_DAYS
//   evenings are scheduled, so the habit keeps its nudge on days the app
//   isn't opened; each run extends the horizon.
// - _Rappel du soir_ skips today once something is logged today.
// - The weekly text is frozen at scheduling (local notifications keep their
//   content), so only the next one is scheduled, with the text now; it is
//   replaced whenever its text changes.
// - _Clôture du mois_ fires at 09:00 the day after the month's last, the
//   budget's or an active account's own (`monthOverAfter`), if
//   the month before isn't closed (a reopened one counts as open), and goes
//   once it is.
// - Nothing before setup is finished or before the permission is granted.
// - Identifiers name the day or month, so the same inputs give no change.
import {
  type Account,
  addDays,
  addMonths,
  budgetMonthOf,
  closeReminder,
  dailyReminder,
  type IsoDate,
  isoWeekday,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  monthOverAfter,
  type NotificationText,
  POCKET_TIME_ZONE,
  parseIsoDate,
  type Reminders,
} from "@pocket/shared";
import { deviceToday } from "@/data/today";

/**
 * How many evenings ahead _Rappel du soir_ is scheduled (today included):
 * two months, so the nudge outlasts a long stretch without opening the app,
 * and the whole plan (these, one weekly, at most two closes) stays far under
 * Android's 500 alarms per app.
 */
export const REMINDER_HORIZON_DAYS = 60;

/** The close reminder's time, Paris (patterns.md § What's sent). */
export const CLOSE_TIME = "09:00";

/** The two Android channels (patterns.md § Channels). */
export type ChannelId = "reminders" | "close";

/** Where a tap goes (patterns.md § Tapping a notification). */
export const REMINDER_LINKS = {
  daily: "pocket://ajouter",
  weekly: "pocket://point",
  close: "pocket://cloture",
} as const;

export type PlannedNotification = {
  /** `daily:2026-12-13`, `weekly:2026-12-20`, `close:2026-12`. */
  id: string;
  /** Epoch milliseconds. */
  at: number;
  channel: ChannelId;
  title: string;
  body: string;
  url: string;
};

export type NotificationPermission = "granted" | "denied" | "undetermined";

export type SchedulerState = {
  permission: NotificationPermission;
  /** Setup finished (`settings.setupDoneAt`). */
  setupDone: boolean;
  /** Something was logged today, on this phone or synced (`loggedToday`). */
  loggedToday: boolean;
  rules: readonly MonthStartRule[];
  /** An account's own month may end after the budget's (`monthOverAfter`). */
  accounts: Account[];
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[];
  /**
   * The weekly notification's text for the week holding `day`
   * (`weeklyReminder` of the phone's review, no figures); null when there
   * is nothing to say it with.
   */
  weekly: (day: IsoDate) => NotificationText | null;
  /** What the phone has scheduled now (ours only). */
  scheduled: readonly PlannedNotification[];
};

export type SchedulePlan = {
  /** Identifiers to cancel first. */
  cancel: string[];
  schedule: PlannedNotification[];
};

// ---- Paris wall time ----

const PARIS_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: POCKET_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Paris's offset from UTC at `instant`, in ms. */
function parisOffset(instant: number): number {
  const parts = PARIS_PARTS.formatToParts(new Date(instant));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/** The instant (epoch ms) of `time` (_20:30_) on `date`, Paris wall time. */
export function parisInstant(date: IsoDate, time: string): number {
  const [y, m, d] = parseIsoDate(date);
  const [h = 0, min = 0] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, min);
  const guess = wall - parisOffset(wall);
  // Near a change the offset at the guess is the one that applies.
  return wall - parisOffset(guess);
}

// ---- what should be scheduled ----

function dailies(
  reminders: Reminders,
  state: SchedulerState,
  today: IsoDate,
  now: number,
): PlannedNotification[] {
  if (!reminders.dailyEnabled) return [];
  const text = dailyReminder();
  const out: PlannedNotification[] = [];
  for (let i = 0; i < REMINDER_HORIZON_DAYS; i++) {
    const day = addDays(today, i);
    if (i === 0 && state.loggedToday) continue;
    const at = parisInstant(day, reminders.dailyTime);
    if (at <= now) continue;
    out.push({
      id: `daily:${day}`,
      at,
      channel: "reminders",
      ...text,
      url: REMINDER_LINKS.daily,
    });
  }
  return out;
}

function weekly(
  reminders: Reminders,
  state: SchedulerState,
  today: IsoDate,
  now: number,
): PlannedNotification[] {
  if (!reminders.weeklyEnabled) return [];
  let day = addDays(today, (reminders.weeklyDay - isoWeekday(today) + 7) % 7);
  let at = parisInstant(day, reminders.weeklyTime);
  if (at <= now) {
    day = addDays(day, 7);
    at = parisInstant(day, reminders.weeklyTime);
  }
  // A Monday reminder reviews the week before (checkInWeek).
  const reviewed = isoWeekday(day) === 1 ? addDays(day, -1) : day;
  const text = state.weekly(reviewed);
  if (!text) return [];
  return [
    {
      id: `weekly:${day}`,
      at,
      channel: "reminders",
      ...text,
      url: REMINDER_LINKS.weekly,
    },
  ];
}

function closings(
  reminders: Reminders,
  state: SchedulerState,
  today: IsoDate,
  now: number,
): PlannedNotification[] {
  if (!reminders.closeEnabled) return [];
  const rules = [...state.rules];
  const first = rules.map((r) => r.fromMonth).sort()[0];
  if (first === undefined) return [];
  const closed = new Set(
    state.closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
  const current = budgetMonthOf(today, rules);
  const out: PlannedNotification[] = [];
  for (const month of [addMonths(current, -1), current] as MonthKey[]) {
    if (month < first || closed.has(month)) continue;
    const firstDay = addDays(
      monthOverAfter(month, { rules, accounts: state.accounts }),
      1,
    );
    const at = parisInstant(firstDay, CLOSE_TIME);
    if (at <= now) continue;
    out.push({
      id: `close:${month}`,
      at,
      channel: "close",
      ...closeReminder(month),
      url: REMINDER_LINKS.close,
    });
  }
  return out;
}

/** Every notification that should be scheduled now. */
export function wanted(
  reminders: Reminders,
  state: SchedulerState,
  now: Date,
): PlannedNotification[] {
  if (state.permission !== "granted" || !state.setupDone) return [];
  if (state.rules.length === 0) return [];
  const today = deviceToday(now);
  const t = now.getTime();
  return [
    ...dailies(reminders, state, today, t),
    ...weekly(reminders, state, today, t),
    ...closings(reminders, state, today, t),
  ];
}

function same(a: PlannedNotification, b: PlannedNotification): boolean {
  return (
    a.at === b.at &&
    a.channel === b.channel &&
    a.title === b.title &&
    a.body === b.body &&
    a.url === b.url
  );
}

/**
 * What to cancel and what to schedule so that exactly the wanted
 * notifications are scheduled: a changed one is cancelled and scheduled
 * again; an unchanged one is left alone.
 */
export function plan(
  reminders: Reminders,
  state: SchedulerState,
  now: Date,
): SchedulePlan {
  const want = wanted(reminders, state, now);
  const byId = new Map(want.map((n) => [n.id, n]));
  const have = new Map(state.scheduled.map((n) => [n.id, n]));
  const cancel = state.scheduled
    .filter((n) => {
      const w = byId.get(n.id);
      return !w || !same(w, n);
    })
    .map((n) => n.id);
  const schedule = want.filter((n) => {
    const h = have.get(n.id);
    return !h || !same(h, n);
  });
  return { cancel, schedule };
}
