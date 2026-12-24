// Point de la semaine as locked (D14; docs/design/prototypes/cloture-point,
// README › Point de la semaine): the model both apps share. Numbers and ids
// only; the words come from the check-in's copy object.
//
// - Slips: one per purchase outside the plan not kept out (_Laisser hors
//   plan_ is remembered, `checkIn.keepUnplanned`), then the bank balance.
//   None once the week is done (no _Terminer_: the last slip, or _Plus
//   tard_ on the balance, writes `checkIn.done`).
// - A purchase's answers: the everyday lines with what each has left this
//   month, and what choosing it does to _Reste à dépenser_ (`delta`, from
//   the engine: the pocket counts up by it).
// - The pocket: _Dépensé cette semaine_, one column per day (yellow: no line
//   yet), _Reste à dépenser_ and the amount per day.
import type { WeekReview } from "../api/checkin";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import {
  type CalendarContext,
  countedMonthOf,
  lineMonthOf,
} from "../engine/account-months";
import { type DateRange, weekOf } from "../engine/calendar";
import { assignDelta, type WeekDay, weekDays } from "../engine/checkin";
import { lineProgress, lineRoom } from "../engine/month";
import type { MonthInput } from "../engine/types";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { checkInInputs, checkInReviewOf } from "./checkin";
import { inReadScope } from "./read-scope";
import { rulesOf } from "./support";

/** An everyday line offered for a purchase. */
export type PointChip = {
  lineId: Id;
  /** `lineRoom` this month; < 0: _dépassé_. */
  left: Cents;
  /** What choosing it adds to _Reste à dépenser_ (≥ 0 in practice). */
  delta: Cents;
};

export type PointSlip =
  | {
      kind: "purchase";
      transaction: Transaction;
      /** The month it counts for: a line made for it starts there. */
      month: MonthKey;
      chips: PointChip[];
    }
  | { kind: "balance"; accountId: Id; balance: Cents };

export type PointBundle = {
  review: WeekReview;
  done: boolean;
  /** In order: the front one first. */
  slips: PointSlip[];
  /** Monday first. */
  days: WeekDay[];
  /** _Reste à dépenser_ and _par jour_ (today's month). */
  forecast: Cents;
  perDay: Cents;
} | null;

/** Point's data for the week holding `week` (default: today's); null before setup's start day. */
export function pointBundle(
  state: LocalState,
  options: { today: IsoDate; week?: IsoDate },
): PointBundle {
  return inReadScope(state, () => pointBundleOnce(state, options));
}

function pointBundleOnce(
  state: LocalState,
  { today, week: day }: { today: IsoDate; week?: IsoDate },
): PointBundle {
  const review = checkInReviewOf(state, { today, week: day });
  if (!review) return null;
  const rules = rulesOf(state);
  const week = weekOf(day ?? today);
  const { input, others } = checkInInputs(state, rules, week, today);
  const done = review.doneAt !== null;
  const months = [input, ...others];
  const slips: PointSlip[] = done
    ? []
    : [
        ...review.unplanned.map((transaction): PointSlip => {
          const counted = monthOf(months, transaction);
          return {
            kind: "purchase",
            transaction,
            month: counted.month,
            chips: pointChips(counted, today, transaction.id),
          };
        }),
        ...(review.balanceCheck
          ? [
              {
                kind: "balance" as const,
                accountId: review.balanceCheck.accountId,
                balance: review.balanceCheck.balance,
              },
            ]
          : []),
      ];
  return {
    review,
    done,
    slips,
    days: weekDays(input, week, ...others),
    forecast: review.monthReminder.forecast,
    perDay: review.monthReminder.perDay,
  };
}

/** The month the purchase counts for, among the week's. */
function monthOf(months: MonthInput[], tx: Transaction): MonthInput {
  const first = months[0] as MonthInput;
  const month = countedMonthOf(tx, first);
  return months.find((m) => m.month === month) ?? first;
}

/** The month's everyday lines, in plan order, each with what it has left and what choosing it does. */
export function pointChips(
  input: MonthInput,
  today: IsoDate,
  transactionId: Id,
): PointChip[] {
  return (
    lineProgress(input, today)
      .filter((p) => {
        const line = input.lines.find((l) => l.id === p.lineId);
        return line && !line.catchesUnplanned && line.archivedAt === null;
      })
      // A purchase with no date, once made, rarely takes a second one: last.
      .sort((a, b) => Number(a.done ?? false) - Number(b.done ?? false))
      .map((p) => ({
        lineId: p.lineId,
        left: lineRoom(p),
        delta: assignDelta(input, today, transactionId, p.lineId),
      }))
  );
}

/** The month _Opérations_ opens on, from a line of _Budget de la semaine_: its own, on the week's last day so far. */
export function weekLineMonth(
  line: Pick<Line, "defaultAccountId">,
  week: DateRange,
  today: IsoDate,
  calendar: CalendarContext,
): MonthKey {
  return lineMonthOf(line, today < week.end ? today : week.end, calendar);
}
