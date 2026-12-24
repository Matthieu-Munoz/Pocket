// Rapports' page on the web, from the shared screen model (@pocket/shared
// views/rapports.ts, x-data) and its words (REPORTS_COPY, x-design): the
// lock in docs/design/prototypes/rapports. Pure: the components draw what
// these return and decide nothing.
import {
  REPORTS_COPY as C,
  capitalize,
  euroAverage,
  formatMoney,
  type GroupColor,
  habitMonths,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  monthName,
  parseMonthKey,
  plannedHabits,
  purchaseKey,
  purchaseLabel,
  type RapportsColumn,
  type RapportsOverview,
  type RapportsView,
  type ReportBar,
  rapportsBarLines,
  rapportsOverview,
  rapportsSinceDay,
  type SpentMode,
  type UnplannedHabit,
} from "@pocket/shared";
import { lineEditHref } from "@/ui/activity/action-links";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import { REPORTS_WEB_COPY } from "./copy";

/**
 * _janvier_: a month's name, no year. Written here, not taken from
 * `@pocket/shared`, whose `monthWord` is Outlook's and brings the projection
 * engine into the page's first load (e2e/first-load.spec.ts).
 */
export const monthWord = (month: MonthKey) =>
  monthName(parseMonthKey(month)[1], "long");

/**
 * A habit's line in the plan: its amount a month, and the month it starts
 * at that amount (_dès janvier_), or null for a line already in the plan
 * at that amount.
 */
export type PlannedHabit = {
  lineId: Id;
  amount: number;
  from: MonthKey | null;
};

export type ReportsData = {
  bundle: NonNullable<RapportsOverview>;
  /** Today's budget month. */
  current: MonthKey;
  /** Every line, archived too, by id: its name and its group's colour. */
  lines: ReadonlyMap<Id, { name: string; color: GroupColor | null }>;
  /** What is in the plan already: `oneOff` (the surprises line), or a habit's key. */
  planned: ReadonlyMap<string, PlannedHabit>;
  /** The first day of the twelve months shown, once there may be older ones. */
  since: IsoDate | null;
};

/** Rapports' data; null before setup (no month rules). */
export function reportsData(
  state: LocalState,
  today: IsoDate,
): ReportsData | null {
  const bundle = rapportsOverview(state, { today });
  if (!bundle) return null;
  const current = bundle.months.at(-1)?.month ?? bundle.nextMonth.month;
  const groups = new Map(state.all("group").map((g) => [g.id, g]));
  const lines = new Map(
    state
      .all("line")
      .map((l) => [
        l.id,
        { name: l.name, color: groups.get(l.groupId)?.color ?? null },
      ]),
  );
  const planned = plannedHabits(state, bundle);
  return {
    bundle,
    current,
    lines,
    planned,
    since: rapportsSinceDay(state, bundle.months),
  };
}

// ---- where a row leads ----

/** Every month shown: Activité's search, from the first of them. */
const everyMonth = (query: string, since: IsoDate | null) =>
  `/activity?${query}${since ? `&from=${since}` : ""}`;

/** _Hors plan_'s operations, of the month read or of all those shown. */
export const unplannedHref = (
  { since }: Pick<ReportsData, "since">,
  month: MonthKey | null,
) => (month ? unplannedActivityHref(month) : everyMonth("unplanned=1", since));

/** Lines' operations over every month shown. */
export const linesHref = (
  { since }: Pick<ReportsData, "since">,
  ids: readonly Id[],
) => everyMonth(`line=${ids.join("&line=")}`, since);

/** One operation, open in its month. */
const operationHref = (id: string, month: MonthKey) =>
  `/activity?month=${month}&tx=${id}`;

const money = (cents: number) => formatMoney(cents);

// ---- the pocket ----

export type PocketWords = {
  label: string;
  amount: number;
  sentence: string;
  /** The yellow key under the columns, or null. */
  key: string | null;
  /** The slider's value text. */
  value: string;
};

export function pocketWords(view: RapportsView): PocketWords {
  const { pocket, columns, span } = view;
  const sentOf = (list: readonly RapportsColumn[]) =>
    list.reduce((a, c) => a + c.sent, 0);
  if (pocket.kind === "all") {
    const left = sentOf(columns.filter((c) => c.status === "closed"));
    return {
      label: span
        ? C.savedRange(monthWord(span.from), monthWord(span.to))
        : C.title,
      amount: pocket.saved,
      sentence: C.perMonthShare(money(pocket.perMonth), pocket.incomeShare),
      key: left > 0 ? C.leftovers(money(left), true) : null,
      value: C.readerValue(null, money(pocket.saved)),
    };
  }
  const name = monthWord(pocket.month);
  const left = sentOf(columns.filter((c) => c.month === pocket.month));
  return {
    label: C.savedIn(name),
    amount: pocket.saved,
    sentence:
      pocket.kind === "closed"
        ? C.monthShare(pocket.incomeShare, pocket.best)
        : pocket.status === "current"
          ? C.current(money(pocket.plannedSavings))
          : C.notClosed(money(pocket.plannedSavings)),
    key: left > 0 ? C.leftovers(money(left), false) : null,
    value: C.readerValue(name, money(pocket.saved)),
  };
}

/** Under the columns: _juil._ while there are fewer than eight, else initials. */
export function columnLabels(
  columns: readonly RapportsColumn[],
  initials = false,
): string[] {
  const few = !initials && columns.length < 8;
  return columns.map((c) => {
    const n = parseMonthKey(c.month)[1];
    return few
      ? monthName(n, "short")
      : (monthName(n, "long")[0]?.toUpperCase() ?? "");
  });
}

// ---- Où sont passés tes 2 580 € ----

const BAR_LOOK: Record<ReportBar, { icon: string; color: GroupColor | null }> =
  {
    fixed: { icon: "event_repeat", color: "ardoise" },
    everyday: { icon: "shopping_cart", color: "menthe" },
    unplanned: { icon: "more_horiz", color: null },
    saved: { icon: "savings", color: "mimosa" },
  };

export type BarRow = {
  bar: ReportBar;
  name: string;
  icon: string;
  /** Null: _Hors plan_'s grey. */
  color: GroupColor | null;
  amount: string;
  /** _d’habitude 484 €_, or null. */
  usual: string | null;
  /** The button's name. */
  label: string;
  /** Its length, a share of the longest. */
  level: number;
};

export function barRows(view: RapportsView): BarRow[] {
  const max = Math.max(1, ...view.bars.map((b) => b.amount));
  const perMonth = view.reading === null;
  return view.bars.map((b) => {
    const name = C.bars[b.bar];
    const amount = money(b.amount);
    const usual = b.far ? money(b.usual) : null;
    return {
      bar: b.bar,
      name,
      ...BAR_LOOK[b.bar],
      amount,
      usual: usual ? C.usual(usual) : null,
      label: C.barLabel(name, amount, perMonth, usual),
      level: Math.max(0, b.amount) / max,
    };
  });
}

/** _Où sont passés tes 2 580 €_: the income a month (whole euros), or the month's. */
export function whereTitle(
  data: Pick<ReportsData, "bundle">,
  view: RapportsView,
): string {
  const { months } = data.bundle;
  const read = months.find((m) => m.month === view.reading);
  const closed = months.filter((m) => m.status === "closed");
  return C.where(
    money(
      read
        ? read.income
        : euroAverage(
            closed.map((m) => m.income),
            closed.length,
          ),
    ),
  );
}

/** _2 135 € dépensés par mois, 18 € gardés pour décembre._ */
export function footText(view: RapportsView): string {
  const { foot } = view;
  const mode: SpentMode = foot.perMonth
    ? "average"
    : foot.soFar
      ? "open"
      : "closed";
  const parts = [C.spent(money(foot.spent), mode)];
  const k = foot.kept;
  if (k?.kind === "kept")
    parts.push(
      k.into
        ? C.keptFor(money(k.amount), monthWord(k.into))
        : C.kept(money(k.amount)),
    );
  else if (k?.kind === "fromBefore")
    parts.push(C.cameFrom(money(k.amount), monthWord(k.from)));
  else if (k?.kind === "over") parts.push(C.overIncome(money(k.amount)));
  return C.foot(parts);
}

/** Under it, what was added after the close to a later month; null: nothing. */
export function lateText({ foot }: RapportsView): string | null {
  if (foot.late.length === 0) return null;
  return C.foot(
    foot.late.map((l) =>
      C.lateInto(money(Math.abs(l.amount)), monthWord(l.month), l.amount > 0),
    ),
  );
}

/** A bar opened: one row per line, each month a small column. */
export type BarLineRow = {
  key: Id | "unplanned" | "leftover";
  name: string;
  /** Its group's colour; null: Hors plan's grey, or _Restes du mois_' yellow. */
  color: GroupColor | null;
  amount: string;
  /** _sur 155 €_ when the plan differs. */
  planned: string | null;
  /** Its operations; _Restes du mois_, the close they came from. */
  href: string | null;
  columns: {
    month: MonthKey;
    /** Its height, a share of the line's tallest month. */
    height: number;
    /** How much of it is filled: the month in progress, what is spent so far. */
    fill: number;
    /** Another month than the one read. */
    dim: boolean;
  }[];
};

export function barLineRows(
  data: ReportsData,
  bar: ReportBar,
  reading: MonthKey | null,
): BarLineRow[] {
  const { months } = data.bundle;
  const closed = months.filter((m) => m.status === "closed");
  const row = (
    key: Id | "unplanned" | "leftover",
    name: string,
    color: GroupColor | null,
    real: (m: (typeof months)[number]) => number,
    plan: (m: (typeof months)[number]) => number,
    amount: number,
    planned: number | null,
    href: string | null,
  ): BarLineRow => {
    const values = months.map((m) => ({
      m,
      real: Math.max(0, real(m)),
      plan: Math.max(0, plan(m)),
    }));
    const max = Math.max(1, ...values.flatMap((v) => [v.real, v.plan]));
    return {
      key,
      name,
      color,
      amount: money(amount),
      planned: planned === null ? null : C.planned(money(planned)),
      href,
      columns: values.map(({ m, real, plan }) => {
        const now = m.status === "current";
        return {
          month: m.month,
          height: Math.max(real, now ? plan : 0) / max,
          fill: now ? real / Math.max(real, plan, 1) : 1,
          dim: reading !== null && m.month !== reading,
        };
      }),
    };
  };
  const read = reading ? months.find((m) => m.month === reading) : undefined;
  const pick = (f: (m: (typeof months)[number]) => number) =>
    read ? f(read) : euroAverage(closed.map(f), closed.length);
  if (bar === "unplanned")
    return [
      row(
        "unplanned",
        C.bars.unplanned,
        null,
        (m) => m.unplanned,
        () => 0,
        pick((m) => m.unplanned),
        null,
        unplannedHref(data, reading),
      ),
    ];
  // Largest first, as the locks list them (FO-04).
  const rows = [...rapportsBarLines(months, bar, reading)]
    .sort((a, b) => b.amount - a.amount)
    .map((l) =>
      row(
        l.lineId,
        data.lines.get(l.lineId)?.name ?? "",
        data.lines.get(l.lineId)?.color ?? null,
        (m) => l.months.find((x) => x.month === m.month)?.real ?? 0,
        (m) => l.months.find((x) => x.month === m.month)?.planned ?? 0,
        l.amount,
        l.planned,
        reading
          ? lineActivityHref(l.lineId, reading)
          : linesHref(data, [l.lineId]),
      ),
    );
  if (bar === "saved")
    rows.push(
      row(
        "leftover",
        C.leftoverRow,
        null,
        (m) => m.sentToPot,
        () => 0,
        pick((m) => m.sentToPot),
        null,
        read?.status === "closed" ? closeUrl(read.month) : null,
      ),
    );
  return rows;
}

// ---- Ce qui n’était pas prévu ----

export type HabitRow = {
  /** `oneOff`, or the habit's name as `purchaseKey` reads it. */
  key: string;
  habit: UnplannedHabit;
  name: string;
  /** _15 en 5 mois_, _5 mois sur 5_. */
  meta: string;
  /** Its cost a month, in whole euros. */
  amount: string;
  level: number;
  /** Opened: the five largest (a one-off's month beside it), or a habit's months. */
  purchases: {
    key: string;
    name: string;
    month: string | null;
    amount: string;
    /** The operation; null for a habit's month. */
    href: string | null;
  }[];
  /** _Prévoir 440 € par mois_, or null once planned. */
  plan: string | null;
  /** _440 € par mois dans ton plan dès janvier._ */
  inPlan: string | null;
  /** That line's editor, in the month it starts. */
  inPlanHref: string | null;
};

export function habitKey(habit: Pick<UnplannedHabit, "kind" | "name">) {
  return habit.kind === "oneOff" || habit.name === null
    ? "oneOff"
    : purchaseKey(habit.name);
}

export function unplannedRows(
  view: RapportsView,
  data: Pick<ReportsData, "planned">,
): {
  share: { bold: string; rest: string } | null;
  rows: HabitRow[];
} | null {
  const u = view.unplanned;
  if (!u || u.habits.length === 0) return null;
  const perMonth = (h: UnplannedHabit) =>
    euroAverage([h.total], view.closedCount);
  const max = Math.max(1, ...u.habits.map(perMonth));
  return {
    share: u.marginShare === null ? null : C.marginShare(u.marginShare),
    rows: u.habits.map((h) => {
      const key = habitKey(h);
      const one = h.kind === "oneOff";
      const planned = data.planned.get(key) ?? null;
      const purchases = one
        ? [...h.purchases]
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5)
            .map((p) => ({
              key: p.transactionId,
              name: purchaseLabel(p) ?? REPORTS_WEB_COPY.unnamed,
              month: monthWord(p.month),
              amount: money(p.amount),
              href: operationHref(p.transactionId, p.month),
            }))
        : habitMonths(h).map(([m, total]) => ({
            key: m,
            name: capitalize(monthWord(m)),
            month: null,
            amount: money(total),
            href: null,
          }));
      return {
        key,
        habit: h,
        name: one ? C.oneOffs : (h.name ?? ""),
        meta: one
          ? C.oneOffsMeta(h.count, view.closedCount)
          : C.habitMeta(h.months, view.closedCount),
        amount: money(perMonth(h)),
        level: perMonth(h) / max,
        purchases,
        // An old line: the surprises line's amount is what _Prévoir_
        // changes; a habit's own line is not offered twice.
        plan:
          !planned || (one && planned.from === null)
            ? C.planButton(money(h.suggested))
            : null,
        inPlan: planned?.from
          ? C.inPlanFrom(money(planned.amount), monthWord(planned.from))
          : null,
        inPlanHref: planned?.from
          ? lineEditHref(planned.lineId, planned.from)
          : null,
      };
    }),
  };
}

/** _Pas prévu en octobre_: the four largest, then the others together. */
export function monthUnplannedRows(view: RapportsView): {
  title: string;
  rows: { key: string; name: string; amount: string; href: string }[];
  late: string | null;
  /** What was added or changed after the close. */
  lateHref: string;
} | null {
  const m = view.monthUnplanned;
  if (!m || m.top.length === 0) return null;
  const rows = m.top.map((p) => ({
    key: p.transactionId as string,
    name: purchaseLabel(p) ?? REPORTS_WEB_COPY.unnamed,
    amount: money(p.amount),
    href: operationHref(p.transactionId, m.month),
  }));
  if (m.others)
    rows.push({
      key: "others",
      name: C.others(m.others.count),
      amount: money(m.others.amount),
      href: unplannedActivityHref(m.month),
    });
  return {
    title: C.notPlannedIn(monthWord(m.month)),
    rows,
    late: m.late > 0 ? C.lateAdded(money(m.late)) : null,
    lateHref: `/activity?month=${m.month}&afterClose=1`,
  };
}

// ---- the reader (ui/ahead/month-reader) ----

/** `?month=` read only if it is one of the columns. */
export function readingOf(
  months: readonly { month: MonthKey }[],
  asked: string | undefined,
): MonthKey | null {
  return months.find((m) => m.month === asked)?.month ?? null;
}

/**
 * The close's URL for a month (as `closeHref` in ui/close/close-view.ts,
 * whose module brings the close's words into this page's first load).
 */
export const closeUrl = (month: MonthKey) => `/close/${month}`;
