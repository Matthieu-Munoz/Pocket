// Point de la semaine as locked (D14; cloture-point lock › Point de la
// semaine; weekly-check-in.md § As locked), pure: the header, the slips'
// names, a purchase's slip and its chips, the pocket's day columns and what
// a day reads, and the week's budget bars. Over `pointBundle` (shared);
// amounts in cents; the words are `POINT_COPY`'s; TalkBack reads every amount
// from its cents.
import {
  type BarView,
  type Cents,
  capitalize,
  checkInDoneText,
  type DateRange,
  type DueItem,
  formatMoney,
  type GroupColor,
  type Id,
  isoWeekday,
  lineIcon,
  monthName,
  OPERATIONS,
  POINT_COPY as P,
  type PointChip,
  type PointSlip,
  parseIsoDate,
  spokenMoney,
  type Transaction,
  UNDATED_COPY,
  type WeekDay,
  weekDayName,
} from "@pocket/shared";

const dayOf = (date: string) => parseIsoDate(date as never)[2];
const dayName = (date: string) => weekDayName(isoWeekday(date as never));

/** _Point de la semaine_ over _Du 7 au 13 décembre_, or _Fait dimanche à 19:05_. */
export function pointHeader(
  week: DateRange,
  doneAt: string | null,
): { title: string; subtitle: string } {
  const done = checkInDoneText(doneAt);
  return {
    title: P.title,
    subtitle:
      done ??
      P.period(
        dayOf(week.start),
        dayOf(week.end),
        monthName(parseIsoDate(week.end)[1], "long"),
      ),
  };
}

/** A purchase's name: its own, its description, else _Hors plan_. */
export function purchaseName(
  tx: Pick<Transaction, "name" | "description">,
): string {
  return tx.name ?? tx.description ?? P.unplannedTag;
}

/** A slip's name behind the front one. */
export function pointSlipName(slip: PointSlip): string {
  return slip.kind === "balance"
    ? P.balanceSlip
    : purchaseName(slip.transaction);
}

/** A purchase's question: _Pharmacie_, _7,40 €_, _Mercredi 9, pas dans ton plan_. */
export function purchaseView(
  tx: Transaction,
  cash: boolean,
): { title: string; amount: string; spoken: string; sub: string } {
  const title = purchaseName(tx);
  return {
    title,
    amount: formatMoney(tx.amount),
    spoken: spokenMoney(tx.amount),
    sub: P.purchaseSub(
      capitalize(dayName(tx.date)),
      dayOf(tx.date),
      cash ? "en espèces" : null,
    ),
  };
}

type LineRef = {
  id: Id;
  name: string;
  groupId: Id;
  icon?: string | null;
  undated?: boolean;
};
type GroupRef = { id: Id; icon: string; color: GroupColor };

const lookOf = (
  lineId: Id,
  lines: readonly LineRef[],
  groups: readonly GroupRef[],
) => {
  const line = lines.find((l) => l.id === lineId);
  const group = groups.find((g) => g.id === line?.groupId);
  return {
    name: line?.name ?? "",
    icon: group ? lineIcon(line, group) : (line?.icon ?? "more_horiz"),
    color: group?.color ?? ("ardoise" as GroupColor),
  };
};

export type PointChipView = {
  lineId: Id;
  name: string;
  icon: string;
  color: GroupColor;
  /** _reste 78,20 €_, _dépassé_; _fait_ for a purchase with no date, made. */
  text: string;
  spoken: string;
};

/** _Ranger dans_: every everyday line, with what it has left this month. */
export function pointChipViews(
  chips: readonly PointChip[],
  lines: readonly LineRef[],
  groups: readonly GroupRef[],
): PointChipView[] {
  return chips.map((c) => {
    const look = lookOf(c.lineId, lines, groups);
    const over = c.left <= 0;
    const made =
      c.left === 0 && lines.find((l) => l.id === c.lineId)?.undated === true;
    const end = made ? UNDATED_COPY.made : P.lineOver;
    return {
      lineId: c.lineId,
      ...look,
      text: over ? end : P.lineLeft(formatMoney(c.left)),
      spoken: `${look.name}, ${over ? end : P.lineLeft(spokenMoney(c.left))}`,
    };
  });
}

export type DayColumn = {
  date: string;
  /** _lun._ */
  label: string;
  /** Of the highest day, 0..1: what has a line, and the yellow on top. */
  filed: number;
  unfiled: number;
  on: boolean;
};

export type DayColumnsView = {
  columns: DayColumn[];
  /** _Dépensé cette semaine_, _Dépensé mardi 8_. */
  label: string;
  amount: Cents;
  /** _11,60 € à ranger_; null with nothing to sort. */
  key: string | null;
  /** The reader's value: _mardi, 64 euros_. */
  value: string;
};

/** The pocket's columns, one a day; `read`: the day read, or null for the week. */
export function dayColumns(
  days: readonly WeekDay[],
  read: number | null,
): DayColumnsView {
  const high = Math.max(1, ...days.map((d) => d.spent));
  const day = read === null ? null : days[read];
  const amount = day ? day.spent : days.reduce((s, d) => s + d.spent, 0);
  const unfiled = day ? day.unfiled : days.reduce((s, d) => s + d.unfiled, 0);
  return {
    columns: days.map((d, i) => ({
      date: d.date,
      label: `${dayName(d.date).slice(0, 3)}.`,
      filed: Math.max(0, d.spent - d.unfiled) / high,
      unfiled: d.unfiled / high,
      on: i === read,
    })),
    label: day ? P.spentOn(dayName(day.date), dayOf(day.date)) : P.spentWeek,
    amount,
    key: unfiled > 0 ? P.toSort(formatMoney(unfiled)) : null,
    value: P.readerValue(day ? dayName(day.date) : null, spokenMoney(amount)),
  };
}

/** _Budget de la semaine_: one of Home's bars per weekly line. */
export function weekBudgetBars(
  weekly: readonly { lineId: Id; planned: Cents; spent: Cents }[],
  lines: readonly LineRef[],
  groups: readonly GroupRef[],
): BarView[] {
  return weekly.map((w) => {
    const look = lookOf(w.lineId, lines, groups);
    const left = w.planned - w.spent;
    const over = left < 0;
    const end = over ? P.overBy(formatMoney(-left)) : P.left(formatMoney(left));
    const of = P.ofBudget(formatMoney(w.spent), formatMoney(w.planned));
    return {
      id: w.lineId,
      ...look,
      level: over || w.planned <= 0 ? 0 : left / w.planned,
      over,
      outline: over,
      planned: false,
      end,
      spoken: `${look.name}, ${P.ofBudget(spokenMoney(w.spent), spokenMoney(w.planned))}, ${
        over ? P.overBy(spokenMoney(-left)) : P.left(spokenMoney(left))
      }`,
      panel: {
        sentence: [{ text: of, look: "amount" }],
        second: null,
        history: null,
        actions: [OPERATIONS],
      },
    };
  });
}

/** _Il restera 1 286,67 € sur ton compte courant._: the balance after next week's bills and income still to come. */
export function willRemain(
  balance: Cents,
  due: readonly Pick<DueItem, "kind" | "planned" | "status">[],
): { text: string; spoken: string } {
  const after = due
    .filter((d) => d.status === "due" || d.status === "upcoming")
    .reduce(
      (s, d) => s + (d.kind === "income" ? d.planned : -d.planned),
      balance,
    );
  return {
    text: P.willRemain(formatMoney(after)),
    spoken: P.willRemain(spokenMoney(after)),
  };
}
