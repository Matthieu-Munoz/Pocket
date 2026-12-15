// The two reports (reports.md; 08-data-viz § Income, spending, saved per
// month, § Spending by group): what each bar, row and label shows, from the
// store's reports (`monthlyReportOf`, `groupsReportOf`). Pure.
import {
  addMonths,
  budgetMonthOf,
  type Cents,
  capitalize,
  countedMonthOf,
  formatMoney,
  type Group,
  type GroupColor,
  type GroupSpending,
  groupsReportOf,
  type Id,
  type IsoDate,
  isCounted,
  type LocalState,
  lateChangeNote,
  liveClose,
  type MonthClose,
  type MonthKey,
  type MonthlyTotal,
  type MonthStartRule,
  monthInputWithRules,
  monthKeySchema,
  monthlyReportOf,
  monthName,
  type PlannedLine,
  parseMonthKey,
  planFor,
  type RowContext,
  settingsResponseOf,
  sinceMonth,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import { linesActivityHref, unplannedActivityHref } from "@/ui/activity/links";

/** The page's fixed strings (09-content; reports.md § Copy). */
export const REPORTS_COPY = {
  title: "Rapports",
  monthly: "Entrées, dépenses et épargne par mois",
  groups: "Dépenses par groupe",
  income: "Entrées",
  spending: "Dépenses",
  saved: "Épargné",
  leftover: "Reste du mois",
  month: "Mois",
  range6: "6 mois",
  range12: "12 mois",
  current: "en cours",
  unplanned: "Hors plan",
  total: "Total",
  empty: "Les rapports apparaissent après ton premier mois clôturé",
  axis: "en €",
} as const;

export type Series = "income" | "spending" | "saved";
/** The bars' order in each month, and the legend's. */
export const SERIES: readonly Series[] = ["income", "spending", "saved"];

/**
 * Each series' fill (08-data-viz § Series colors; audit R1): _Épargné_ is
 * the only colored series; _Entrées_ (`outlineVariant`, with a 1px
 * `outline` edge so the light bars hold 3:1 against the page) and
 * _Dépenses_ (`secondary`) are neutral greys.
 */
export const SERIES_LOOK: Record<Series, string> = {
  income: "bg-outline-variant shadow-[inset_0_0_0_1px_var(--color-outline)]",
  spending: "bg-secondary",
  saved: "bg-group-mimosa-accent",
};

/**
 * _Épargné_'s pattern (08-data-viz § Series colors): _Dépenses_ and
 * _Épargné_ are too close in greyscale (1.5:1 in light, 1.3:1 in dark), so _Épargné_ is
 * banded across its bar, 4px of accent and 2px of the page; `up` for a
 * vertical bar and the legend, `along` for a horizontal one. Straight
 * across: 135 degrees is the plan's hatch and the overspend's.
 */
const bands = (direction: "top" | "right") => ({
  backgroundImage: `repeating-linear-gradient(to ${direction}, transparent 0 4px, var(--color-surface) 4px 6px)`,
});
export const SERIES_STRIPES: Partial<
  Record<Series, Record<"up" | "along", { backgroundImage: string }>>
> = { saved: { up: bands("top"), along: bands("right") } };

/**
 * Report 1's figures in the table and the compact rows (reports.md
 * § Content hierarchy, audit R1): the answer first, _Épargné_ and _Reste du
 * mois_, heavier (`strong`: `amount.body` at weight 600), then _Entrées_
 * and _Dépenses_ at the usual weight.
 */
export const MONTHLY_COLUMNS: readonly {
  key: "saved" | "leftover" | "income" | "spending";
  label: string;
  strong: boolean;
}[] = [
  { key: "saved", label: REPORTS_COPY.saved, strong: true },
  { key: "leftover", label: REPORTS_COPY.leftover, strong: true },
  { key: "income", label: REPORTS_COPY.income, strong: false },
  { key: "spending", label: REPORTS_COPY.spending, strong: false },
];

export type ReportBar = {
  series: Series;
  /** Real, as a fraction of the scale. */
  value: number;
  /** The current month's plan (the dashed, hatched outline); null otherwise. */
  planned: number | null;
};

export type ReportMonth = {
  month: MonthKey;
  /** _nov._ on the axis. */
  label: string;
  current: boolean;
  changed: boolean;
  bars: ReportBar[];
  /** _Novembre : entrées 2580 euros, dépenses 2106 euros 43, épargné 455 euros 57_ */
  spoken: string;
  /** The tooltip's lines: the three exact figures and _Reste du mois_. */
  tooltip: string[];
  /** _En novembre : 2 580,00 € entrés, 2 106,43 € dépensés, 455,57 € épargnés._ */
  sentence: string;
  /** Report 2 on that month. */
  href: string;
};

export type ReportRow = {
  monthKey: MonthKey;
  /** _Novembre_ */
  month: string;
  current: boolean;
  income: string;
  spending: string;
  saved: string;
  leftover: string | null;
  /** _Modifié après clôture : −12 €_; null when unchanged. */
  lateChange: string | null;
  /** _depuis le 15 décembre_: the first month, started from its balances. */
  partial: string | null;
};

export type MonthlyReportView = {
  /** No closed month yet (_Les rapports apparaissent après ton premier mois clôturé_). */
  empty: boolean;
  /** The scale's top, in cents (the last tick). */
  max: Cents;
  /** Gridlines, in cents, from 0. */
  ticks: Cents[];
  months: ReportMonth[];
  rows: ReportRow[];
  /** The chart's accessible summary. */
  summary: string;
};

/** Round steps from 0 covering `max`, at most 4 lines (08-data-viz § Axes). */
export function axisTicks(max: Cents): Cents[] {
  if (max <= 0) return [0];
  const rough = max / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map((k) => k * magnitude).find((s) => s >= rough) ??
    10 * magnitude;
  const count = Math.ceil(max / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** The current month's plan: income, bills (not pot-paid) and spending, savings. */
export function currentPlanned(planned: PlannedLine[]): {
  income: Cents;
  spending: Cents;
  saved: Cents;
} {
  let income = 0;
  let spending = 0;
  let saved = 0;
  for (const { line, planned: amount } of planned) {
    if (line.kind === "income") income += amount;
    else if (line.kind === "savings") saved += amount;
    else if (!(line.kind === "bill" && line.paidFromPotId !== null)) {
      spending += amount;
    }
  }
  return { income, spending, saved };
}

/** Real amounts keep their cents (pocket-components § Money). */
const real = (c: Cents) => formatMoney(c, { centsMode: "always" });

const longMonth = (month: MonthKey) =>
  monthName(parseMonthKey(month)[1], "long");

const groupsHref = (month: MonthKey, range: 6 | 12) =>
  `/reports?month=${month}${range === 12 ? "&range=12" : ""}#groups`;

/** Report 1: the bars, the table, the words. */
export function monthlyReport(
  months: MonthlyTotal[],
  plan: { income: Cents; spending: Cents; saved: Cents },
  range: 6 | 12 = 6,
  rules: MonthStartRule[] = [],
): MonthlyReportView {
  const values = months.flatMap((m) => [
    m.income,
    m.spending,
    m.saved,
    ...(m.current ? [plan.income, plan.spending, plan.saved] : []),
  ]);
  const ticks = axisTicks(Math.max(0, ...values));
  const max = ticks.at(-1) ?? 0;
  const frac = (c: Cents) => (max > 0 ? Math.max(0, c) / max : 0);
  const first = months[0];
  const last = months.at(-1);
  const summary =
    first && last
      ? `Entrées, dépenses et épargne de ${longMonth(first.month)} à ${longMonth(last.month)}. Détail dans le tableau suivant.`
      : "";
  return {
    empty: !months.some((m) => m.leftover !== null),
    max,
    ticks,
    summary,
    months: months.map((m) => {
      const name = capitalize(longMonth(m.month));
      const since = sinceMonth(m.month, rules);
      const titled = since ? `${name}, ${since}` : name;
      const tooltip = [
        titled,
        `${REPORTS_COPY.income} ${real(m.income)}`,
        `${REPORTS_COPY.spending} ${real(m.spending)}`,
        `${REPORTS_COPY.saved} ${real(m.saved)}`,
      ];
      if (m.leftover !== null) {
        tooltip.push(`${REPORTS_COPY.leftover} ${real(m.leftover)}`);
      }
      const note = lateChangeNote(m.lateChange);
      if (note) tooltip.push(note);
      return {
        month: m.month,
        label: monthName(parseMonthKey(m.month)[1], "short"),
        current: m.current,
        changed: m.lateChange !== null,
        bars: [
          { series: "income", value: frac(m.income), planned: null },
          { series: "spending", value: frac(m.spending), planned: null },
          { series: "saved", value: frac(m.saved), planned: null },
        ].map((b) => ({
          ...b,
          series: b.series as Series,
          planned: m.current ? frac(plan[b.series as Series]) : null,
        })),
        spoken: `${titled} : entrées ${spokenMoney(m.income)}, dépenses ${spokenMoney(m.spending)}, épargné ${spokenMoney(m.saved)}`,
        tooltip,
        sentence: `En ${longMonth(m.month)}${since ? `, ${since}` : ""} : ${real(m.income)} entrés, ${real(m.spending)} dépensés, ${real(m.saved)} épargnés.`,
        href: groupsHref(m.month, range),
      };
    }),
    rows: months.map((m) => ({
      monthKey: m.month,
      month: capitalize(longMonth(m.month)),
      current: m.current,
      income: real(m.income),
      spending: real(m.spending),
      saved: real(m.saved),
      leftover: m.leftover === null ? null : real(m.leftover),
      lateChange: lateChangeNote(m.lateChange),
      partial: sinceMonth(m.month, rules),
    })),
  };
}

// ---- report 2 ----

export type GroupBar = {
  key: string;
  kind: "group" | "unplanned";
  name: string;
  /** Null for Hors plan (the neutral unplanned color). */
  color: GroupColor | null;
  /** The solid part, up to the plan, as a fraction of the scale. */
  fill: number;
  /** The stripes past the plan. */
  overWidth: number;
  /** The plan tick; null for Hors plan. */
  tick: number | null;
  /** _851,20 € sur 848 €_ (Hors plan: _524,05 €_). */
  text: string;
  real: string;
  planned: string | null;
  /** _3,20 € de plus que prévu_; null within plan. */
  over: string | null;
  changed: boolean;
  spoken: string;
  href: string;
};

export type GroupsReportView = {
  bars: GroupBar[];
  /** _2 106,43 € sur 1 663,48 € prévus, hors plan compris_ */
  total: string;
};

export type GroupsNames = {
  groups: Pick<Group, "id" | "name" | "color">[];
  lines: { id: Id; groupId: Id }[];
  /** What changed after the month's close (`changedAfterClose`); null when not closed. */
  changed: { lines: Id[]; unplanned: boolean } | null;
};

/** Report 2: bars sorted by real amount, Hors plan last; the plan tick, the stripes past it. */
export function groupsReport(
  report: {
    month: MonthKey;
    groups: GroupSpending[];
    unplanned: Cents;
  },
  names: GroupsNames,
): GroupsReportView {
  const groups = new Map(names.groups.map((g) => [g.id, g]));
  const scale = Math.max(
    1,
    report.unplanned,
    ...report.groups.map((g) => Math.max(g.amount, g.planned)),
  );
  const sorted = [...report.groups].sort((a, b) => b.amount - a.amount);
  const bars: GroupBar[] = sorted.map((g) => {
    const group = groups.get(g.groupId);
    const name = group?.name ?? "";
    const within = Math.max(0, Math.min(g.amount, g.planned));
    const past = Math.max(0, g.amount - g.planned);
    const realText = real(g.amount);
    const planned = formatMoney(g.planned, { centsMode: "hideZero" });
    const over = past > 0 ? `${real(past)} de plus que prévu` : null;
    const lineIds = names.lines
      .filter((l) => l.groupId === g.groupId)
      .map((l) => l.id);
    return {
      key: g.groupId,
      kind: "group",
      name,
      color: group?.color ?? null,
      fill: (g.amount > g.planned ? g.planned : within) / scale,
      overWidth: past / scale,
      tick: g.planned > 0 ? g.planned / scale : null,
      text: `${realText} sur ${planned}`,
      real: realText,
      planned,
      over,
      changed: names.changed?.lines.some((id) => lineIds.includes(id)) ?? false,
      spoken: `${name}, ${spokenMoney(g.amount)} sur ${spokenMoney(g.planned, { planned: true })}${
        past > 0 ? `, ${spokenMoney(past)} de plus que prévu` : ""
      }.`,
      href: linesActivityHref(lineIds, report.month),
    };
  });
  const unplannedReal = real(report.unplanned);
  bars.push({
    key: "unplanned",
    kind: "unplanned",
    name: REPORTS_COPY.unplanned,
    color: null,
    fill: report.unplanned / scale,
    overWidth: 0,
    tick: null,
    text: unplannedReal,
    real: unplannedReal,
    planned: null,
    over: null,
    changed: names.changed?.unplanned ?? false,
    spoken: `${REPORTS_COPY.unplanned}, ${spokenMoney(report.unplanned)}.`,
    href: unplannedActivityHref(report.month),
  });
  const realTotal =
    report.unplanned + report.groups.reduce((s, g) => s + g.amount, 0);
  const plannedTotal = report.groups.reduce((s, g) => s + g.planned, 0);
  return {
    bars,
    total: `${real(realTotal)} sur ${formatMoney(plannedTotal, { centsMode: "hideZero" })} prévus, hors plan compris`,
  };
}

/**
 * What a closed month's rows changed after its close (the engine's late
 * delta, per line): a row created after it and still live, or one created
 * before it and deleted after. A row with no line is Hors plan.
 */
export function changedAfterClose(
  transactions: Transaction[],
  close: Pick<MonthClose, "month" | "closedAt">,
  ctx: RowContext,
): { lines: Id[]; unplanned: boolean } {
  const at = Date.parse(close.closedAt);
  const lines = new Set<Id>();
  let unplanned = false;
  for (const tx of transactions) {
    const month = countedMonthOf(tx, ctx);
    if (month !== close.month || !isCounted(tx, ctx)) continue;
    const created = Date.parse(tx.createdAt);
    const deleted = tx.deletedAt === null ? null : Date.parse(tx.deletedAt);
    const late =
      (created > at && deleted === null) ||
      (created <= at && deleted !== null && deleted > at);
    if (!late) continue;
    if (tx.lineId) lines.add(tx.lineId);
    else if (tx.type === "expense" || tx.type === "refund") unplanned = true;
  }
  return { lines: [...lines], unplanned };
}

/**
 * Report 2's marks on a closed month (decision 3): its group bars are the
 * close's snapshot, so no group bar changed; every late change, on a line
 * or not, is counted in Hors plan, which carries the mark alone.
 */
export function closedMonthChanged(
  rows: { lines: Id[]; unplanned: boolean },
  lateCarried: boolean,
): { lines: Id[]; unplanned: boolean } {
  return {
    lines: [],
    unplanned: rows.unplanned || rows.lines.length > 0 || lateCarried,
  };
}

/** Report 2's month switcher, from the first month to today's. */
export function monthSwitch(
  month: MonthKey,
  first: MonthKey,
  current: MonthKey,
  range: 6 | 12 = 6,
): { label: string; prev: string | null; next: string | null } {
  const [year] = parseMonthKey(month);
  const [currentYear] = parseMonthKey(current);
  const name = capitalize(longMonth(month));
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  return {
    label: year === currentYear ? name : `${name} ${year}`,
    prev: prev >= first ? groupsHref(prev, range) : null,
    next: next <= current ? groupsHref(next, range) : null,
  };
}

export type ReportsPage = {
  view: MonthlyReportView;
  groupsView: GroupsReportView;
  range: 6 | 12;
  /** `?month=` when it names a budget month up to today's, else null. */
  month: MonthKey | null;
  /** The month report 2 shows. */
  groupsMonth: MonthKey;
  switcher: ReturnType<typeof monthSwitch>;
  /** Report 2's month named as partial (_depuis le 15 décembre_), or null. */
  partial: string | null;
};

/**
 * Rapports from the local state: report 1 over `?range=` (12, else 6)
 * months to today's, report 2 on `?month=` (default the last ended month).
 * A closed month's group bars are its snapshot (decision 3): every late
 * change is counted in Hors plan, the only bar that carries edit_calendar.
 * Null before setup's start day.
 */
export function reportsPage(
  state: LocalState,
  query: { today: IsoDate; range?: string; month?: string },
): ReportsPage | null {
  const { today } = query;
  const { rules } = settingsResponseOf(state);
  const first = rules[0]?.fromMonth;
  if (!first) return null;
  const current = budgetMonthOf(today, rules);
  const range: 6 | 12 = query.range === "12" ? 12 : 6;
  const asked = monthKeySchema.safeParse(query.month);
  const month =
    asked.success && asked.data >= first && asked.data <= current
      ? asked.data
      : null;
  const monthly = monthlyReportOf(
    state,
    { from: addMonths(current, 1 - range) },
    today,
  );
  const groups = groupsReportOf(state, { month: month ?? undefined }, today);
  if (!monthly || "error" in monthly || !groups || "error" in groups) {
    return null;
  }
  const input = monthInputWithRules(state, rules, current);
  const view = monthlyReport(
    monthly.months,
    currentPlanned(planFor(current, input)),
    range,
    rules,
  );
  const close = liveClose(input.closes, groups.month);
  const changed = close
    ? closedMonthChanged(
        changedAfterClose(
          monthInputWithRules(state, rules, groups.month).transactions,
          close,
          input,
        ),
        input.carried.some(
          (c) => c.reason === "lateChange" && c.fromMonth === groups.month,
        ),
      )
    : null;
  return {
    view,
    groupsView: groupsReport(groups, {
      groups: input.groups,
      lines: input.lines,
      changed,
    }),
    range,
    month,
    groupsMonth: groups.month,
    switcher: monthSwitch(groups.month, first, current, range),
    partial: sinceMonth(groups.month, rules),
  };
}
