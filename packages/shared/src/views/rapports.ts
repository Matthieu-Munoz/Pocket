// Rapports' screen model, shared by web and Android (D14; the lock in
// docs/design/prototypes/rapports, its README decision table). Numbers and
// keys only: every word comes from the screen's copy object.
//
// - `rapportsBundle(state, { today })`: the months (up to twelve, the first
//   month on), read once.
// - `rapportsView(months, reading)`: the page for all months (`reading`
//   null) or for one: the pocket, the columns, the four bars, the line under
//   them, what wasn't planned. Pure, so tapping a column re-reads instantly.
// - _Prévoir_: `prevoirDraft` (the amount, − and +, the margin it leaves)
//   and `prevoirCommands` (the write and its undo).

import type { CommandInput } from "../commands/types";
import { isUndated } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf, budgetMonthRange } from "../engine/calendar";
import {
  type LateInto,
  purchaseKey,
  REPORT_BARS,
  type ReportBar,
  type ReportMonth,
  type ReportPurchase,
  reportMonths,
  type UnplannedHabit,
  unplannedHabits,
} from "../engine/rapports";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { monthInputFor, monthInputWithRules } from "./month-input";
import { planPocket } from "./plan-board";
import { inReadScope } from "./read-scope";
import { firstBudgetMonth } from "./rows";
import { rulesOf } from "./support";

/** Up to twelve columns. */
export const RAPPORTS_MONTHS = 12;

export type RapportsOverview = {
  today: IsoDate;
  /** Oldest first, the current month last. */
  months: ReportMonth[];
  nextMonth: { month: MonthKey };
  /** The live surprises line, if any: _Prévoir_ on _Achats ponctuels_ changes its amount. */
  surprisesLine: {
    id: Id;
    amount: Cents;
    override?: Cents;
    /** A dated line that ended cannot contribute to next month's margin. */
    ended?: MonthKey;
    priorOverrides?: { month: MonthKey; amount: Cents }[];
  } | null;
} | null;

export type RapportsBundle =
  | (NonNullable<RapportsOverview> & {
      /** _Marge prévue_ of the next month: what _Prévoir_ draws on. */
      nextMonth: { month: MonthKey; margin: Cents };
    })
  | null;

/** Rapports' data; null before setup's start day. */
export function rapportsBundle(
  state: LocalState,
  options: { today: IsoDate },
): RapportsBundle {
  return inReadScope(state, () => {
    const overview = rapportsOverviewOnce(state, options);
    if (!overview) return null;
    const { month } = overview.nextMonth;
    const { margin } = planPocket(monthInputFor(state, month));
    return { ...overview, nextMonth: { month, margin } };
  });
}

/** Web already reads the plan when its lazy _Prévoir_ sheet opens. Leave
 * that calculation and its dependencies out of the initial page. */
export function rapportsOverview(
  state: LocalState,
  options: { today: IsoDate },
): RapportsOverview {
  return inReadScope(state, () => rapportsOverviewOnce(state, options));
}

function rapportsOverviewOnce(
  state: LocalState,
  { today }: { today: IsoDate },
): RapportsOverview {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const first = firstBudgetMonth(rules);
  const earliest = addMonths(current, 1 - RAPPORTS_MONTHS);
  // biome-ignore lint/complexity/useMathMinMax: ISO month keys compare as strings.
  const from = earliest < first ? first : earliest;
  const ctx = monthInputWithRules(state, rules, current);
  const next = addMonths(current, 1);
  const flagged = state
    .all("line")
    .find((l) => l.catchesUnplanned && l.archivedAt === null);
  const exceptions = flagged
    ? state.all("lineOverride").filter((o) => o.lineId === flagged.id)
    : [];
  const override = exceptions.find((o) => o.month === next)?.amount;
  const prior = exceptions
    .filter((o) => o.month < next)
    .map(({ month, amount }) => ({ month, amount }));
  return {
    today,
    months: reportMonths(ctx, from, current, today),
    nextMonth: { month: next },
    surprisesLine: flagged
      ? {
          id: flagged.id,
          amount: flagged.amount,
          override,
          ...(flagged.endMonth && flagged.endMonth < next
            ? { ended: flagged.endMonth }
            : {}),
          ...(prior.length ? { priorOverrides: prior } : {}),
        }
      : null,
  };
}

/**
 * The first month _tous les mois_ covers, when Pocket may hold older ones:
 * the operations a bar leads to start there, as its figure does. Null while
 * every month is shown.
 */
export function rapportsSince(
  months: readonly Pick<ReportMonth, "month">[],
): MonthKey | null {
  return months.length < RAPPORTS_MONTHS ? null : (months[0]?.month ?? null);
}

/** That month's first day, for a list read by dates. */
export function rapportsSinceDay(
  state: LocalState,
  months: readonly Pick<ReportMonth, "month">[],
): IsoDate | null {
  const since = rapportsSince(months);
  return since && budgetMonthRange(since, rulesOf(state)).start;
}

/** Whether Rapports has this month's column, read from `current`. */
export function inRapports(month: MonthKey, current: MonthKey): boolean {
  return month <= current && month > addMonths(current, -RAPPORTS_MONTHS);
}

/** A whole-euro average, as the lock's _par mois_ figures. */
export function euroAverage(values: readonly Cents[], n: number): Cents {
  if (n <= 0) return 0;
  const total = values.reduce((a, v) => a + v, 0);
  return Math.round(total / n / 100) * 100;
}

/** One column: white the saving that was planned, yellow what the close sent. */
export type RapportsColumn = {
  month: MonthKey;
  status: ReportMonth["status"];
  /** Savings lines (white). */
  saved: Cents;
  /** What the close sent to a pot (yellow); < 0 never drawn. */
  sent: Cents;
  /** Not closed: the planned saving still to come (fainter white). */
  ghost: Cents;
};

export type RapportsBarView = {
  bar: ReportBar;
  /** All months: the average in whole euros; one month: to the cent. */
  amount: Cents;
  /** The average over the closed months (whole euros). */
  usual: Cents;
  /** Reading a closed month more than 10 % away from `usual`: _d'habitude 484 €_. */
  far: boolean;
};

export type RapportsView = {
  /** No closed month and nothing to close: one sentence and one button. */
  firstMonth: boolean;
  /** The month ended and not closed yet: the slip with _Clôturer_. */
  toClose: MonthKey | null;
  reading: MonthKey | null;
  closedCount: number;
  /** The closed months' span: _de juillet à novembre_. */
  span: { from: MonthKey; to: MonthKey } | null;
  pocket:
    | {
        kind: "all";
        saved: Cents;
        perMonth: Cents;
        /** Share of the income, a whole percent. */
        incomeShare: number;
      }
    | {
        kind: "closed";
        month: MonthKey;
        saved: Cents;
        incomeShare: number;
        /** More than two closed months and this one saved the most. */
        best: boolean;
      }
    | {
        kind: "open";
        month: MonthKey;
        status: "current" | "toClose";
        saved: Cents;
        plannedSavings: Cents;
      };
  columns: RapportsColumn[];
  /** Largest usual first; the order never moves while months are read. */
  bars: RapportsBarView[];
  /** Under the bars, so the figures add up to the income. */
  foot: {
    spent: Cents;
    /** All months: _par mois_. */
    perMonth: boolean;
    /** A month not closed: _jusqu'ici_. */
    soFar: boolean;
    /** Null when nothing is said (a month not closed, or 0). */
    kept: /** `into` null: a part went further than the next month (`late`). */
      | { kind: "kept"; amount: Cents; into: MonthKey | null }
      | { kind: "fromBefore"; amount: Cents; from: MonthKey }
      | { kind: "over"; amount: Cents }
      | null;
    /**
     * One month: what was added after its close to a month beyond the next
     * one, on its own line (_1,02 € ajoutés à décembre._). Part of `kept`.
     */
    late: LateInto[];
  };
  /** All months: _Ce qui n'était pas prévu_. */
  unplanned: {
    /** Hors plan over the planned margin, a whole percent; > 100: _Plus que toute ta marge_. */
    marginShare: number | null;
    habits: UnplannedHabit[];
  } | null;
  /** One month: _Pas prévu en octobre_, the four largest then the others together. */
  monthUnplanned: {
    month: MonthKey;
    top: ReportPurchase[];
    others: { count: number; amount: Cents } | null;
    /** Added after the close: _Dont 12 € ajoutés après la clôture._ */
    late: Cents;
  } | null;
};

const BAR_VALUE: Record<ReportBar, (m: ReportMonth) => Cents> = {
  fixed: (m) => m.fixed,
  everyday: (m) => m.everyday,
  unplanned: (m) => m.unplanned,
  saved: (m) => m.saved,
};

/** The page for all the months (`reading` null) or for one of them. */
export function rapportsView(
  months: readonly ReportMonth[],
  reading: MonthKey | null,
): RapportsView {
  const closed = months.filter((m) => m.status === "closed");
  const n = closed.length;
  const read = reading
    ? (months.find((m) => m.month === reading) ?? null)
    : null;
  const toClose = months.find((m) => m.status === "toClose")?.month ?? null;
  const sum = (f: (m: ReportMonth) => Cents, list = closed) =>
    list.reduce((a, m) => a + f(m), 0);
  const pct = (part: Cents, whole: Cents) =>
    whole > 0 ? Math.round((part / whole) * 100) : 0;

  const columns = months.map((m) => {
    const saved = m.savings;
    return {
      month: m.month,
      status: m.status,
      saved,
      sent: Math.max(0, m.sentToPot),
      ghost: m.status === "closed" ? 0 : Math.max(0, m.planned.savings - saved),
    };
  });

  const usual = (bar: ReportBar) =>
    euroAverage(
      closed.map((m) => BAR_VALUE[bar](m)),
      n,
    );
  const bars = REPORT_BARS.map((bar) => {
    const u = usual(bar);
    const amount = read ? BAR_VALUE[bar](read) : u;
    return {
      bar,
      amount,
      usual: u,
      far:
        read?.status === "closed" &&
        n > 1 &&
        u > 0 &&
        Math.abs(amount - u) > u * 0.1,
    };
  }).sort((a, b) => b.usual - a.usual);

  let pocket: RapportsView["pocket"];
  if (!read) {
    const saved = sum((m) => m.saved);
    pocket = {
      kind: "all",
      saved,
      perMonth: euroAverage(
        closed.map((m) => m.saved),
        n,
      ),
      incomeShare: pct(
        saved,
        sum((m) => m.income),
      ),
    };
  } else if (read.status === "closed") {
    pocket = {
      kind: "closed",
      month: read.month,
      saved: read.saved,
      incomeShare: pct(read.saved, read.income),
      best: n > 2 && closed.every((m) => m === read || m.saved < read.saved),
    };
  } else {
    pocket = {
      kind: "open",
      month: read.month,
      status: read.status,
      saved: read.saved,
      plannedSavings: read.planned.savings,
    };
  }

  const scope = read ? [read] : closed;
  const done = scope.every((m) => m.status === "closed");
  const kept = sum((m) => m.kept, scope);
  const last = scope.at(-1);
  const late = read?.status === "closed" ? (read.lateInto ?? []) : [];
  // Nothing else was kept: the line of the late change says it all.
  const onlyLate =
    late.length > 0 && late.reduce((a, l) => a + l.amount, 0) === kept;
  const before = read ? months[months.indexOf(read) - 1] : undefined;
  const foot: RapportsView["foot"] = {
    spent: read
      ? read.spent
      : euroAverage(
          closed.map((m) => m.spent),
          n,
        ),
    perMonth: !read,
    soFar: !done,
    kept:
      !done || kept === 0 || onlyLate || !last
        ? null
        : kept > 0
          ? {
              kind: "kept",
              amount: kept,
              into: late.length > 0 ? null : addMonths(last.month, 1),
            }
          : read && before && before.kept > 0 && late.length === 0
            ? { kind: "fromBefore", amount: -kept, from: before.month }
            : { kind: "over", amount: -kept },
    late,
  };

  const unplanned = read
    ? null
    : {
        marginShare:
          n === 0
            ? null
            : pct(
                sum((m) => m.unplanned),
                sum((m) => m.planned.margin),
              ),
        habits: unplannedHabits(closed),
      };
  const monthUnplanned = read
    ? {
        month: read.month,
        top: read.purchases.slice(0, 4),
        others:
          read.purchases.length > 4
            ? {
                count: read.purchases.length - 4,
                amount: read.purchases
                  .slice(4)
                  .reduce((a, p) => a + p.amount, 0),
              }
            : null,
        late: read.lateUnplanned,
      }
    : null;

  return {
    firstMonth: n === 0 && toClose === null,
    toClose,
    reading: read?.month ?? null,
    closedCount: n,
    span:
      n === 0
        ? null
        : {
            from: closed[0]?.month as MonthKey,
            to: closed[n - 1]?.month as MonthKey,
          },
    pocket,
    columns,
    bars,
    foot,
    unplanned,
    monthUnplanned,
  };
}

/**
 * A bar opened in place: each line with its months as small columns, its
 * amount (the average over the closed months in whole euros, or the month
 * read) and its plan when it differs. Hors plan opens on no lines.
 */
export type RapportsBarLine = {
  lineId: Id;
  /** Per column, `months` order: the real (the current month: max(real, plan) drawn, real filled). */
  months: { month: MonthKey; real: Cents; planned: Cents }[];
  amount: Cents;
  /** Shown only when it differs from `amount`. */
  planned: Cents | null;
};

export function rapportsBarLines(
  months: readonly ReportMonth[],
  bar: Exclude<ReportBar, "unplanned">,
  reading: MonthKey | null,
): RapportsBarLine[] {
  const closed = months.filter((m) => m.status === "closed");
  const ids: Id[] = [];
  for (const m of months)
    for (const l of m.lines)
      if (l.bar === bar && !ids.includes(l.lineId)) ids.push(l.lineId);
  const read = reading ? months.find((m) => m.month === reading) : undefined;
  return ids.map((lineId) => {
    const at = (m: ReportMonth) => m.lines.find((l) => l.lineId === lineId);
    const amount = read
      ? (at(read)?.real ?? 0)
      : euroAverage(
          closed.map((m) => at(m)?.real ?? 0),
          closed.length,
        );
    const planned = read
      ? (at(read)?.planned ?? 0)
      : euroAverage(
          closed.map((m) => at(m)?.planned ?? 0),
          closed.length,
        );
    return {
      lineId,
      months: months.map((m) => ({
        month: m.month,
        real: at(m)?.real ?? 0,
        planned: at(m)?.planned ?? 0,
      })),
      amount,
      planned: planned !== 0 && planned !== amount ? planned : null,
    };
  });
}

/** _Prévoir_'s sheet: the amount with − and +, and the margin it leaves. */
export type PrevoirDraft = {
  amount: Cents;
  step: Cents;
  /** − is off at one step. */
  canLess: boolean;
  /** + is off when one more step would pass the margin. */
  canMore: boolean;
  /** _Ta marge prévue passe de 582 € à 142 €._ */
  marginBefore: Cents;
  marginAfter: Cents;
  /** Already budgeted on the line this change replaces. */
  replacing: Cents;
};

export function prevoirDraft(
  habit: Pick<UnplannedHabit, "step">,
  amount: Cents,
  margin: Cents,
  replacing: Cents = 0,
): PrevoirDraft {
  const { step } = habit;
  return {
    amount,
    step,
    canLess: amount > step,
    replacing,
    canMore: amount + step <= margin + replacing,
    marginBefore: margin,
    marginAfter: margin + replacing - amount,
  };
}

/** − or + on the draft, by its step, held at one step. */
export function prevoirStep(
  draft: PrevoirDraft,
  direction: "less" | "more",
): PrevoirDraft {
  const amount =
    direction === "less"
      ? Math.max(draft.step, draft.amount - draft.step)
      : draft.amount + draft.step;
  return prevoirDraft(draft, amount, draft.marginBefore, draft.replacing);
}

/**
 * The amount typed, to the cent. Past the margin it is kept: `marginAfter`
 * goes below zero and says so. What isn't an amount leaves the draft as it is.
 */
export function prevoirSet(draft: PrevoirDraft, amount: Cents): PrevoirDraft {
  if (!Number.isSafeInteger(amount) || amount <= 0) return draft;
  return prevoirDraft(draft, amount, draft.marginBefore, draft.replacing);
}

/**
 * _Ajouter au plan_ and its undo. From the next month, a monthly spending
 * line at `amount` in `groupId`: the surprises line (`catchesUnplanned`) for
 * _Achats ponctuels_, an ordinary one for a habit. When the surprises line
 * exists already, its amount changes from the next month instead (the months
 * before keep theirs), and the undo puts the old amount back. `id` is the
 * new line's (the screen's `newId`), so the undo can delete it; `name` comes
 * from the copy object for _Achats ponctuels_.
 */
export function prevoirCommands(
  bundle: Pick<NonNullable<RapportsOverview>, "nextMonth" | "surprisesLine">,
  input: {
    habit: Pick<UnplannedHabit, "kind" | "name">;
    name: string;
    amount: Cents;
    groupId: Id;
    id: Id;
  },
): { write: CommandInput; undo: CommandInput } {
  const surprises = input.habit.kind === "oneOff";
  const existing = surprises ? bundle.surprisesLine : null;
  const scope = { month: bundle.nextMonth.month, only: false };
  if (existing) {
    return {
      write: {
        type: "line.patch",
        id: existing.id,
        body: {
          amount: input.amount,
          ...(existing.ended ? { endMonth: null } : {}),
        },
        scope,
      },
      undo: {
        type: "line.patch",
        id: existing.id,
        body: {
          amount: existing.amount,
          ...(existing.ended ? { endMonth: existing.ended } : {}),
        },
        scope: {
          ...scope,
          restoreOverride: existing.override,
          keepEarlier: existing.priorOverrides ?? [],
        },
      },
    };
  }
  return {
    write: {
      type: "line.create",
      body: {
        id: input.id,
        groupId: input.groupId,
        name: input.habit.name ?? input.name,
        kind: "spending",
        amount: input.amount,
        frequency: "monthly",
        startMonth: bundle.nextMonth.month,
        ...(surprises ? { catchesUnplanned: true } : {}),
      },
    },
    undo: { type: "line.delete", id: input.id },
  };
}

/** A recurring habit opens on months, not on individual receipts. */
export function habitMonths(habit: UnplannedHabit) {
  const sums = new Map<MonthKey, Cents>();
  for (const p of habit.purchases)
    sums.set(p.month, (sums.get(p.month) ?? 0) + p.amount);
  return [...sums].sort(([a], [b]) => (a < b ? 1 : -1));
}

/** Both clients re-read the plan when reopening a recurring habit. */
export function plannedHabits(
  state: LocalState,
  bundle: NonNullable<RapportsOverview>,
) {
  const next = bundle.nextMonth.month;
  const current = bundle.months.at(-1)?.month ?? next;
  const overrides = state.all("lineOverride");
  // What the plan gives the line in a month: its override there, if any.
  const amountIn = (
    l: { id: Id; amount: number; frequency: string },
    m: MonthKey,
  ) =>
    (l.frequency === "monthly"
      ? overrides.find((o) => o.lineId === l.id && o.month === m)?.amount
      : undefined) ?? l.amount;
  // The first month from `m` the line's own amount holds again (no
  // one-month override), within two years.
  const lastingFrom = (l: Parameters<typeof amountIn>[0], m: MonthKey) => {
    for (let i = 0, at = m; i < 24; i++, at = addMonths(at, 1))
      if (amountIn(l, at) === l.amount) return at;
    return null;
  };
  // What the month before this one planned for each line, as Rapports
  // reads it (a closed month's frozen amount, else the plan's).
  const before = new Map(
    bundle.months
      .find((m) => m.month === addMonths(current, -1))
      ?.lines.map((r) => [r.lineId, r.planned]) ?? [],
  );
  const planned = new Map<
    string,
    { lineId: Id; amount: Cents; from: MonthKey | null }
  >();
  for (const l of state.all("line")) {
    if (
      l.archivedAt !== null ||
      l.kind !== "spending" ||
      (l.endMonth && l.endMonth < next) ||
      // One purchase, its month over: it plans nothing any more.
      (isUndated(l) && l.frequency === "once" && l.startMonth < next)
    )
      continue;
    // _dès_ only for a lasting change, at the amount every month gets from
    // then (D14 XV2): a line new to the plan, from its first month, or one
    // whose own amount changed from the next month, from the first month it
    // holds. Such a change (Prévoir raising the surprises line, Plan's
    // _À partir de janvier_) keeps this month and the month before at the
    // old amount; a one-month override (_Ce mois-ci seulement_) leaves the
    // month before at the line's own amount and is not a new monthly amount.
    // A line the month before didn't plan can't tell them apart: lasting.
    const wasBefore = before.get(l.id);
    const from =
      l.startMonth > current
        ? l.startMonth
        : amountIn(l, current) !== l.amount &&
            (wasBefore === undefined || wasBefore !== l.amount)
          ? lastingFrom(l, next)
          : null;
    const at = {
      lineId: l.id,
      amount: from ? l.amount : amountIn(l, next),
      from,
    };
    if (l.catchesUnplanned) planned.set("oneOff", at);
    else planned.set(purchaseKey(l.name), at);
  }
  return planned;
}
