// Everything the check-in page reads, through the services (the only
// database code): which week (`?week=` or the shared `checkInWeek` at
// Paris's time of day on the pinnable today), its review (`getCheckIn`:
// the engine's figures, the default account's balance, `doneAt`), the
// chips' two lines, the picker's plan, the names rows need, and the month
// that ended in the week if it isn't closed. Server only.
import "server-only";
import {
  budgetMonthRange,
  checkInWeek,
  type DateRange,
  type Group,
  type Id,
  type IsoDate,
  isoDateSchema,
  type Line,
  type MonthKey,
  type MonthStartRule,
  type Pot,
  type WeekReview,
} from "@pocket/shared";
import { io } from "next/cache";
import { readAddData } from "@/app/(app)/add/load-add";
import { getDb } from "@/server/db";
import { clockOn, getCheckIn, recentCheckIns } from "@/server/services/checkin";
import { listMonths } from "@/server/services/months";
import { getSettingsResponse } from "@/server/services/settings";
import { serverToday } from "@/server/today";
import { planContextOf, plannedByLine } from "@/ui/add/add-view";
import { homeMonthToClose } from "@/ui/close/close-view";
import { chipLines, monthEndedInWeek } from "./checkin-view";

export type CheckInData =
  | { kind: "setup" }
  | {
      kind: "review";
      today: IsoDate;
      review: WeekReview;
      /** The reminder's budget month and its dates (a weekly line's Activity link). */
      monthRange: DateRange;
      /** Today's budget month (the line editor's link). */
      current: MonthKey;
      rules: MonthStartRule[];
      groups: Group[];
      /** Active and archived. */
      lines: Line[];
      accounts: { id: Id; name: string }[];
      pots: Pick<Pot, "id" | "name" | "accountId">[];
      defaultAccountId: Id | null;
      /** The two suggested lines on every hors plan row. */
      chips: { id: Id; name: string }[];
      /** The picker's plan for this month, by line. */
      planned: [Id, number][];
      /** _Décembre est terminé._: a month that ended in the week, not closed. */
      monthEnded: MonthKey | null;
    };

/** The week the page reviews: `?week=` (any of its days), else the shared rule. */
function weekParam(param: string | string[] | undefined): IsoDate | null {
  const value = Array.isArray(param) ? param[0] : param;
  const parsed = isoDateSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function loadCheckIn(
  param: string | string[] | undefined,
): Promise<CheckInData> {
  // Request-time only: today and the stored world, never the build's.
  await io();
  const db = getDb();
  const today = serverToday();
  const { settings, rules } = await getSettingsResponse(db);
  if (settings.setupDoneAt === null || rules.length === 0) {
    return { kind: "setup" };
  }
  const week =
    weekParam(param) ??
    checkInWeek(
      today,
      clockOn(today, new Date()),
      await recentCheckIns(db, today),
    ).start;
  const review = await getCheckIn(db, { week }, { today });
  const [add, { months }] = await Promise.all([
    readAddData(db, today),
    listMonths(db, today),
  ]);
  const current = months.find((m) => m.current)?.month;
  const month = review.monthReminder.month;
  return {
    kind: "review",
    today,
    review,
    monthRange: budgetMonthRange(month, rules),
    current: (current ?? month) as MonthKey,
    rules,
    groups: add.groups,
    lines: add.lines,
    accounts: add.accounts.map((a) => ({ id: a.id as Id, name: a.name })),
    pots: add.pots.map((p) => ({
      id: p.id,
      name: p.name,
      accountId: p.accountId,
    })),
    defaultAccountId: (review.balanceCheck?.accountId ??
      settings.defaultAccountId ??
      null) as Id | null,
    chips: chipLines(planContextOf(add), today),
    planned: [...plannedByLine(add)].map(([id, cents]) => [id, cents]),
    monthEnded: monthEndedInWeek(
      homeMonthToClose(months, rules, today),
      rules,
      review.week,
      today,
    ),
  };
}
