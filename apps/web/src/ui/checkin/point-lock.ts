// Point de la semaine as locked (D14; docs/design/prototypes/cloture-point,
// README › Point de la semaine; weekly-check-in.md § As locked): what the
// page draws from `pointBundle`. Pure. The words are POINT_COPY's.
import {
  CLOTURE_COPY,
  capitalize,
  checkInDoneText,
  countedMonthOf,
  type DateRange,
  dayOrdinal,
  formatMoney,
  type GroupColor,
  type Id,
  type IsoDate,
  isoWeekday,
  isUndated,
  lineIcon,
  monthName,
  POINT_COPY,
  type PointBundle,
  type PointChip,
  parseIsoDate,
  spokenMoney,
  type Transaction,
  UNDATED_COPY,
  weekDayName,
  weekLineMonth,
} from "@pocket/shared";
import { lineActivityHref } from "@/ui/activity/links";
import { operationHref } from "@/ui/home/home-view";
import type { BarLook } from "@/ui/objects/spending-bar";
import type { CheckInData } from "./checkin-view";

type Data = Extract<CheckInData, { kind: "review" }>;
type Point = NonNullable<PointBundle>;
const P = POINT_COPY;

const dayOf = (date: IsoDate) => parseIsoDate(date)[2];
const dayName = (date: IsoDate) => weekDayName(isoWeekday(date));

// ---- the header ----

/** _Point de la semaine_ over _Du 7 au 13 décembre_; done, _Fait dimanche à 19:05_. */
export function pointHeader(
  week: DateRange,
  doneAt: string | null,
): { title: string; sub: string } {
  const done = checkInDoneText(doneAt);
  if (done) return { title: P.title, sub: done };
  const [, startMonth] = parseIsoDate(week.start);
  const [, endMonth] = parseIsoDate(week.end);
  return {
    title: P.title,
    // A week across two months (not drawn by the lock) names both.
    sub:
      startMonth === endMonth
        ? P.period(
            dayOf(week.start),
            dayOf(week.end),
            monthName(endMonth, "long"),
          )
        : CLOTURE_COPY.period(
            dayOf(week.start),
            monthName(startMonth, "long"),
            dayOf(week.end),
            monthName(endMonth, "long"),
          ),
  };
}

// ---- the slips ----

/** The slip's id: a purchase's transaction, or the balance's account. */
export const slipId = (slip: Point["slips"][number]) =>
  slip.kind === "purchase" ? slip.transaction.id : `balance:${slip.accountId}`;

/** What is left, the front one first: the purchases, then _Compte courant_. */
export function pointSlips(
  point: Point,
  answered: ReadonlySet<string>,
): { id: string; name: string }[] {
  return point.slips
    .filter((slip) => !answered.has(slipId(slip)))
    .map((slip) => ({
      id: slipId(slip),
      name: slip.kind === "purchase" ? nameOf(slip.transaction) : P.balanceSlip,
    }));
}

const nameOf = (tx: Transaction) =>
  tx.name?.trim() || tx.description?.trim() || CLOTURE_COPY.split.unplanned;

/** A purchase's slip: _Pharmacie_, _7,40 €_, _Mercredi 9, pas dans ton plan_ (_, en espèces_). */
export function purchaseView(
  tx: Transaction,
  data: Pick<Data, "accounts">,
): { title: string; amount: string; sub: string } {
  const account = data.accounts.find((a) => a.id === tx.accountId);
  return {
    title: nameOf(tx),
    amount: formatMoney(tx.amount),
    sub: P.purchaseSub(
      capitalize(dayName(tx.date)),
      dayOf(tx.date),
      account?.kind === "cash" ? `en ${account.name.toLowerCase()}` : null,
    ),
  };
}

export type ChipView = {
  lineId: Id;
  name: string;
  icon: string;
  color: GroupColor;
  /** _reste 78,20 €_, _dépassé_. */
  left: string;
  spoken: string;
};

/** The everyday lines a purchase can go in, each with what it has left this month. */
export function chipViews(
  chips: readonly PointChip[],
  data: Pick<Data, "lines" | "groups">,
): ChipView[] {
  return chips.flatMap((chip) => {
    const line = data.lines.find((l) => l.id === chip.lineId);
    if (!line) return [];
    const group = data.groups.find((g) => g.id === line.groupId);
    // One purchase with no date, made: nothing is left of it.
    const end =
      isUndated(line) && chip.left === 0 ? UNDATED_COPY.made : P.lineOver;
    const left = chip.left > 0 ? P.lineLeft(formatMoney(chip.left)) : end;
    return [
      {
        lineId: chip.lineId,
        name: line.name,
        // The line's own icon, else its group's (D14.6).
        icon: group ? lineIcon(line, group) : (line.icon ?? "category"),
        color: group?.color ?? "lilas",
        left,
        spoken: `${line.name}, ${chip.left > 0 ? P.lineLeft(spokenMoney(chip.left)) : end}`,
      },
    ];
  });
}

// ---- the pocket ----

export type DayColumn = {
  /** _mar._ */
  label: string;
  spent: number;
  /** Still to file (yellow). */
  toSort: number;
  /** 0 to 1 of the highest day. */
  height: number;
  sortHeight: number;
};

/** What is still to file, by day: the purchase slips not answered here. */
function toSortOf(point: Point, answered: ReadonlySet<string>) {
  const by = new Map<string, number>();
  for (const slip of point.slips) {
    if (slip.kind !== "purchase" || answered.has(slip.transaction.id)) continue;
    const { date, amount } = slip.transaction;
    by.set(date, (by.get(date) ?? 0) + amount);
  }
  return by;
}

/**
 * _Dépensé cette semaine_ (a day read: _Dépensé mardi 8_) and its figure,
 * one column per day with its yellow part still to file, _11,60 € à
 * ranger_, and what the reader says.
 */
export function pointPocketView(
  point: Point,
  answered: ReadonlySet<string>,
  read: number | null,
): {
  label: string;
  amount: number;
  key: string | null;
  columns: DayColumn[];
  valueText: string;
} {
  const sort = toSortOf(point, answered);
  const max = Math.max(1, ...point.days.map((d) => d.spent));
  const columns = point.days.map((d) => {
    const toSort = Math.min(Math.max(0, d.spent), sort.get(d.date) ?? 0);
    return {
      label: `${dayName(d.date).slice(0, 3)}.`,
      spent: d.spent,
      toSort,
      height: Math.max(0, d.spent - toSort) / max,
      sortHeight: toSort / max,
    };
  });
  const day = read === null ? null : point.days[read];
  const amount = day ? day.spent : point.days.reduce((a, d) => a + d.spent, 0);
  const yellow = [...sort.values()].reduce((a, x) => a + x, 0);
  return {
    label: day ? P.spentOn(dayName(day.date), dayOf(day.date)) : P.spentWeek,
    amount,
    key: yellow > 0 ? P.toSort(formatMoney(yellow)) : null,
    columns,
    valueText: P.readerValue(
      day ? dayName(day.date) : null,
      formatMoney(amount),
    ),
  };
}

// ---- under the pocket ----

export type PurchaseRow = {
  id: Id;
  name: string;
  /** The line's name, _à ranger_ or _hors plan_; null when it is the name. */
  tag: string | null;
  /** _mardi_ when the whole week is listed. */
  day: string | null;
  amount: string;
  /** The operation's page. */
  href: string;
};

/** A day's purchases (`read`), or the whole week's (_Tes achats_). */
export function dayRows(
  point: Point,
  data: Pick<Data, "transactions" | "lines" | "rules" | "accounts">,
  read: number | null,
  answered: ReadonlySet<string>,
): PurchaseRow[] {
  const days = read === null ? point.days : [point.days[read]];
  const toSort = new Set(
    point.slips.flatMap((s) =>
      s.kind === "purchase" && !answered.has(s.transaction.id)
        ? [s.transaction.id as string]
        : [],
    ),
  );
  return days.flatMap((d) =>
    (d?.transactionIds ?? []).flatMap((id) => {
      const tx = data.transactions.find((t) => t.id === id);
      if (!tx) return [];
      const line = data.lines.find((l) => l.id === tx.lineId)?.name;
      // No name of its own: the line's, never _Hors plan_ over a line (FO-10).
      const name =
        tx.name?.trim() || tx.description?.trim() || line || nameOf(tx);
      const tag = toSort.has(id) ? P.toSortTag : line ? line : P.unplannedTag;
      return [
        {
          id,
          name,
          tag: tag.toLowerCase() === name.toLowerCase() ? null : tag,
          day: read === null ? dayName(tx.date) : null,
          amount: formatMoney(tx.type === "refund" ? -tx.amount : tx.amount),
          href: operationHref(tx.id, countedMonthOf(tx, data)),
        },
      ];
    }),
  );
}

/** _Mardi 8 décembre_: a day read, over its purchases. */
export function dayTitle(point: Point, read: number): string {
  const date = point.days[read]?.date ?? point.review.week.start;
  return P.dayTitle(
    capitalize(dayName(date)),
    dayOf(date),
    monthName(parseIsoDate(date)[1], "long"),
  );
}

/** _Budget de la semaine_: one of Home's bars per weekly line. */
export function weekBars(
  data: Pick<
    Data,
    "review" | "lines" | "groups" | "today" | "rules" | "accounts"
  >,
): (BarLook & {
  id: Id;
  sentence: string;
  /** Where _Opérations_ leads: the line's month. */
  operations: string;
})[] {
  return data.review.weeklyLines.flatMap((row) => {
    const line = data.lines.find((l) => l.id === row.lineId);
    if (!line) return [];
    const group = data.groups.find((g) => g.id === line.groupId);
    const left = row.planned - row.spent;
    const end =
      left < 0 ? P.overBy(formatMoney(-left)) : P.left(formatMoney(left));
    const sentence = P.ofBudget(
      formatMoney(row.spent),
      formatMoney(row.planned),
    );
    return [
      {
        id: row.lineId as Id,
        name: line.name,
        icon: group ? lineIcon(line, group) : (line.icon ?? "category"),
        color: group?.color ?? "lilas",
        level: row.planned > 0 ? Math.max(0, left) / row.planned : 0,
        over: left < 0,
        outline: left < 0,
        planned: false,
        end,
        spoken: `${line.name}, ${sentence}, ${end}`,
        sentence,
        operations: lineActivityHref(
          line.id,
          weekLineMonth(line, data.review.week, data.today, data),
        ),
      },
    ];
  });
}

/** _Il restera 1 286,67 € sur ton compte courant._ after next week's bills. */
export function nextWeekLeft(data: Pick<Data, "review">): string | null {
  const { balanceCheck, dueNextWeek } = data.review;
  if (!balanceCheck || dueNextWeek.length === 0) return null;
  const after = dueNextWeek.reduce(
    (a, d) => a + (d.kind === "income" ? d.planned : -d.planned),
    balanceCheck.balance,
  );
  return P.willRemain(formatMoney(after));
}

/** The day's ordinal for a slip's date: _9_, _1er_. */
export const dateOf = (date: IsoDate) => dayOrdinal(dayOf(date));

/**
 * The week finished, or not (weekly-check-in.md § As locked; D14 XV): the
 * last slip answered here draws the stroke in (`new`), and `useWeekDone`
 * then writes it done. Undone, its slip is back and the week open. Nothing
 * to answer on arrival: the pocket shut as it was, no write.
 */
export function weekFinish(
  slipsLeft: number,
  answeredHere: number,
): false | "new" | "done" {
  if (slipsLeft > 0) return false;
  return answeredHere > 0 ? "new" : "done";
}
