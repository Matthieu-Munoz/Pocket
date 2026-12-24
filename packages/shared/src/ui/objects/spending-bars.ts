// The budget's spending lines as bars, where the color left is the money left
// (docs/design/components/pocket-objects.md § Spending bar). The closed bar
// draws a level and may end with a word; the amounts are in its panel and in
// its spoken name.
import type { LineProgress, UnplannedSummary } from "../../api/months";
import type { Group, GroupColor } from "../../domain/groups";
import { isUndated, type Line } from "../../domain/lines";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  parseMonthKey,
} from "../../domain/primitives";
import { type CalendarContext, ownRange } from "../../engine/account-months";
import { type LineMonth, usualSpending } from "../../engine/line-history";
import type { PlanContext } from "../../engine/types";
import { monthName } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import type { HomeMonthKind } from "../home";
import { postponeTo, UNDATED_COPY } from "../undated";
import { agree, count, dayWords, lineLook, monthWord } from "./words";

/** A sentence in parts: `amount` is the big one, `planned` is in pencil. */
export type BarText = { text: string; look: "text" | "amount" | "planned" }[];

export type BarAction =
  /** _Rattraper_: what is missing, taken from another line. */
  | { kind: "cover"; label: string; amount: Cents }
  /** _Déplacer en janvier_, _Pas ce mois-ci_: a purchase with no date, not made. */
  | { kind: "postpone" | "skip"; label: string }
  | { kind: "add" | "operations"; label: string };

export type BarHistory = {
  columns: {
    /** _juil._ */
    label: string;
    /** _75_: to the euro. */
    amount: string;
    /** 0 to 1, of the highest month. */
    level: number;
    current: boolean;
  }[];
  /** _D’habitude 75 € par mois_; null before three complete months. */
  usual: string | null;
  /** The chart is one image: every month, in words. */
  spoken: string;
};

/** What opens under a bar. */
export type BarPanel = {
  sentence: BarText;
  second: BarText | null;
  history: BarHistory | null;
  actions: BarAction[];
};

export type BarView = {
  id: Id;
  name: string;
  icon: string;
  color: GroupColor;
  /** From 0 (the track alone) to 1; null: no level and no track. */
  level: number | null;
  /** Hatched, outlined, no color: a state of its own, not a level. */
  over: boolean;
  /** Outlined: over, or spent with nothing planned. */
  outline: boolean;
  /** A month ahead: half strength, the name in pencil. */
  planned: boolean;
  /** _dépassé_, _dépassé cette semaine_. */
  end: string | null;
  spoken: string;
  panel: BarPanel;
};

/** _Hors plan_, the last bar: no plan, so no level. */
export type UnplannedBarView = {
  visible: boolean;
  name: string;
  /** _3 dépenses_. */
  end: string | null;
  spoken: string;
  sentence: BarText;
  /** Each opens its operation, where it can be given a line. */
  rows: { id: Id; name: string; amount: string }[];
  /** _Opérations_, when the month can still be put right. */
  actions?: BarAction[];
};

export type SpendingBarsInput = {
  /** The month shown. */
  kind: HomeMonthKind;
  /** In plan order, each in its account's own month. */
  progress: readonly LineProgress[];
  /** Each line's kind in that month (`lineKindsOf`); the month shown's when absent. */
  kinds: Readonly<Record<Id, HomeMonthKind>>;
  lines: readonly Line[];
  groups: readonly Group[];
  calendar: CalendarContext;
  /** What says where a purchase with no date can move (`postponeTo`). */
  plan?: PlanContext;
  /** `lineHistory` by line. */
  history: ReadonlyMap<Id, LineMonth[]>;
  unplanned: UnplannedSummary;
  /** What `unplanned` adds up: expenses, refunds below zero. */
  unplannedRows: readonly { id: Id; name: string | null; amount: Cents }[];
};

export function spendingBars(input: SpendingBarsInput): {
  bars: BarView[];
  unplanned: UnplannedBarView;
} {
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  return {
    bars: input.progress.flatMap((p) => {
      const line = lines.get(p.lineId);
      if (!line) return [];
      const kind = input.kinds[p.lineId] ?? input.kind;
      const { end } = ownRange(line, p.month, input.calendar);
      return [
        {
          id: line.id,
          name: line.name,
          ...lineLook(input.groups, line),
          ...(p.done === undefined || !isUndated(line)
            ? barOf(p, line.name, kind, end, input.history.get(line.id) ?? [])
            : undatedBar(
                { ...p, done: p.done },
                line,
                kind,
                end,
                input.plan ? postponeTo(line, p.month, input.plan) : null,
                input.history.get(line.id) ?? [],
              )),
        },
      ];
    }),
    unplanned: unplannedBar(input),
  };
}

const text = (t: string) => ({ text: t, look: "text" as const });
const amount = (cents: Cents) => ({
  text: formatMoney(cents),
  look: "amount" as const,
});
const inPencil = (cents: Cents) => ({
  text: formatMoney(cents),
  look: "planned" as const,
});

function barOf(
  p: LineProgress,
  name: string,
  kind: HomeMonthKind,
  monthEnd: IsoDate,
  months: LineMonth[],
): Omit<BarView, "id" | "name" | "icon" | "color"> {
  const { planned } = p;
  const room = planned - p.spent;
  const current = kind === "current";
  const bar = {
    level: ratio(room, planned),
    over: false,
    outline: false,
    planned: false,
    end: null as string | null,
  };
  const panel = (
    sentence: BarText,
    second: BarText | null = null,
    cover: Cents = 0,
  ): BarPanel => ({
    sentence,
    second,
    history: current ? historyOf(months) : null,
    actions: current ? actionsOf(cover) : fixable(kind),
  });

  if (planned === 0 && (kind === "future" || p.spent <= 0)) {
    const none = current ? "Rien de prévu ce mois-ci" : "Rien de prévu";
    return {
      ...bar,
      level: null,
      planned: kind === "future",
      spoken: `${name}, ${none.toLocaleLowerCase("fr-FR")}`,
      panel: panel([text(none)]),
    };
  }
  if (kind === "future") {
    return {
      ...bar,
      level: 1,
      planned: true,
      spoken: `${name}, ${spokenMoney(planned, { planned: true })}`,
      panel: panel([inPencil(planned), text(` ${agree(planned, "prévu")}`)]),
    };
  }
  if (room < 0) {
    const of: BarText =
      planned < 0
        ? []
        : [text(`, ${formatMoney(p.spent)} sur `), inPencil(planned)];
    const unplanned = planned === 0;
    return {
      ...bar,
      level: null,
      over: !unplanned,
      outline: true,
      end: unplanned ? null : "dépassé",
      spoken: `${name}, ${spokenMoney(-room)} de trop`,
      panel: panel([amount(-room), text(" de trop"), ...of], null, -room),
    };
  }

  // Only the current month has a week: a past one shows its final figures.
  const week = current ? p.week : null;
  const untilMonth = `jusqu’au ${dayWords(monthEnd)}`;
  const monthLeft: BarText = [
    text("et "),
    amountInLine(room),
    text(` ${untilMonth}`),
  ];
  if (week && week.spent > week.planned) {
    const over = week.spent - week.planned;
    return {
      ...bar,
      level: 0,
      end: "dépassé cette semaine",
      spoken: `${name}, ${spokenMoney(over)} de trop cette semaine`,
      panel: panel([amount(over), text(" de trop cette semaine")], monthLeft),
    };
  }
  if (room === 0) {
    return {
      ...bar,
      level: 0,
      spoken: `${name}, tout est dépensé`,
      panel: panel([text("Tout est dépensé")]),
    };
  }
  if (week) {
    const weekRoom = week.planned - week.spent;
    const left = Math.min(weekRoom, room);
    // The month leaves no more than the week: one sentence says it all.
    const byMonth = room <= weekRoom;
    const until = byMonth ? untilMonth : "jusqu’à dimanche";
    return {
      ...bar,
      level: ratio(left, week.planned),
      spoken: `${name}, reste ${spokenMoney(left)} ${byMonth ? until : "cette semaine"}`,
      panel: panel(
        [text("Il reste "), amount(left), text(` ${until}`)],
        byMonth ? null : monthLeft,
      ),
    };
  }
  const left = current ? "reste" : "restait";
  return {
    ...bar,
    spoken: `${name}, ${current ? "" : "il "}${left} ${spokenMoney(room)}`,
    panel: panel([
      text(`Il ${left} `),
      amount(room),
      text(" sur "),
      inPencil(planned),
    ]),
  };
}

/**
 * A purchase with no date: full until it is made, then nothing is left,
 * whatever it cost less than planned. Over its plan it reads as any line does.
 */
function undatedBar(
  p: LineProgress & { done: boolean },
  line: Line,
  kind: HomeMonthKind,
  monthEnd: IsoDate,
  moveTo: MonthKey | null,
  months: LineMonth[],
): Omit<BarView, "id" | "name" | "icon" | "color"> {
  const { name } = line;
  const { planned, spent, done } = p;
  const current = kind === "current";
  // One time: no other month to compare with; else never an average, which a
  // month without it would halve.
  const history =
    current && line.frequency !== "once" ? historyOf(months) : null;
  const over = spent > planned;
  if (planned <= 0 || (done && over)) {
    const bar = barOf(p, name, kind, monthEnd, []);
    return { ...bar, panel: { ...bar.panel, history: withoutUsual(history) } };
  }
  const base = { over: false, outline: false, planned: false, end: null };
  const panel = (sentence: BarText, actions: BarAction[]): BarPanel => ({
    sentence,
    second: null,
    history: withoutUsual(history),
    actions,
  });
  const plannedText: BarText = [
    inPencil(planned),
    text(` ${agree(planned, "prévu")}`),
  ];
  if (kind === "future") {
    return {
      ...base,
      level: 1,
      planned: true,
      spoken: `${name}, ${spokenMoney(planned, { planned: true })}, ${UNDATED_COPY.hint}`,
      panel: panel([...plannedText, text(`, ${UNDATED_COPY.hint}`)], []),
    };
  }
  if (done) {
    return {
      ...base,
      level: 0,
      end: UNDATED_COPY.made,
      spoken: `${name}, ${UNDATED_COPY.made}, ${spokenMoney(spent)}`,
      panel: panel(
        [
          text(`${UNDATED_COPY.done}, `),
          amount(spent),
          ...(spent === planned ? [] : [text(" sur "), inPencil(planned)]),
        ],
        current ? actionsOf(0) : fixable(kind),
      ),
    };
  }
  const state = current ? UNDATED_COPY.notYet : UNDATED_COPY.never;
  return {
    ...base,
    level: 1,
    spoken: `${name}, ${state.toLocaleLowerCase("fr-FR")}, ${spokenMoney(planned, { planned: true })}`,
    panel: panel(
      [text(`${state}, `), ...plannedText],
      current
        ? [
            { kind: "add", label: UNDATED_COPY.note },
            moveTo === null
              ? { kind: "skip", label: UNDATED_COPY.skip }
              : { kind: "postpone", label: UNDATED_COPY.move(moveTo) },
          ]
        : fixable(kind),
    ),
  };
}

const withoutUsual = (history: BarHistory | null) =>
  history && { ...history, usual: null };

/** An amount of the second sentence: no larger than its words. */
const amountInLine = (cents: Cents) => text(formatMoney(cents));

const ratio = (part: Cents, whole: Cents) =>
  whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0;

/** _Opérations_: the line's own, in the month shown (Home, Point's week). */
export const OPERATIONS: BarAction = {
  kind: "operations",
  label: "Opérations",
};

/** A past month not closed yet: its operations, to put them right first (owner, 23 December 2026). */
const fixable = (kind: HomeMonthKind): BarAction[] =>
  kind === "pastOpen" ? [OPERATIONS] : [];

function actionsOf(cover: Cents): BarAction[] {
  return [
    ...(cover > 0
      ? [{ kind: "cover" as const, label: "Rattraper", amount: cover }]
      : []),
    { kind: "add", label: "Ajouter" },
    OPERATIONS,
  ];
}

/** Null when no month before this one is known. */
function historyOf(months: LineMonth[]): BarHistory | null {
  if (months.length < 2) return null;
  const highest = Math.max(...months.map((m) => m.spent));
  const usual = usualSpending(months);
  return {
    columns: months.map(({ month, spent }, i) => ({
      label: monthName(parseMonthKey(month)[1], "short"),
      amount: formatMoney(spent, { centsMode: "euro" }),
      level: ratio(spent, highest),
      current: i === months.length - 1,
    })),
    usual:
      usual === null
        ? null
        : `D’habitude ${formatMoney(Math.round(usual / 100) * 100)} par mois`,
    spoken: months
      .map(
        ({ month, spent }) =>
          `${monthWord(month)} ${spokenMoney(spent, { centsMode: "euro" })}`,
      )
      .join(", "),
  };
}

function unplannedBar(input: SpendingBarsInput): UnplannedBarView {
  const { amount: total, count: expenses } = input.unplanned;
  const name = "Hors plan";
  const current = input.kind === "current";
  const back = total < 0;
  const end = !current
    ? null
    : back && expenses === 0
      ? "Remboursement"
      : count(expenses, "dépense");
  return {
    visible: input.kind !== "future" && (expenses > 0 || total !== 0),
    name,
    end,
    spoken: [name, spokenMoney(total), end].filter(Boolean).join(", "),
    sentence: back
      ? [amount(-total), text(" de remboursement")]
      : [amount(total), text(` ${agree(total, "dépensé")}`)],
    rows: current
      ? input.unplannedRows.map((r) => ({
          id: r.id,
          name: r.name ?? "Sans nom",
          // Out unsigned, a refund with its plus.
          amount: formatMoney(-r.amount, { sign: "spending" }),
        }))
      : [],
    actions: current ? [OPERATIONS] : fixable(input.kind),
  };
}
