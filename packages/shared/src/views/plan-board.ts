// Plan's list and editor share the same month calculation, including the
// shortened first month, calendar changes, overrides and frozen months.
import type { Group } from "../domain/groups";
import {
  isUndated,
  LINE_KINDS,
  type Line,
  type LineKind,
} from "../domain/lines";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { liveClose } from "../engine/close";
import { openingOf } from "../engine/first-month";
import { lineHistory } from "../engine/line-history";
import {
  inputOfMonth,
  moveSources,
  purchasedLines,
  rowsOfMonth,
} from "../engine/month";
import { potTargetPace } from "../engine/pots";
import {
  dueDate,
  instalmentMonths,
  lastMonthOf,
  planFor,
  plannedAmount,
  planOverrideAmount,
  planSummary,
} from "../engine/schedule";
import type { MonthInput, PlannedLine } from "../engine/types";
import { capitalize, formatMonth } from "../format/dates";
import { formatMoney, spokenMoney } from "../format/money";
import { ignoredLines, PLAN_BAND_TITLES } from "../ui/plan-bands";
import { dayLabel, monthWords, weeklyMeta } from "../ui/schedule";
import { UNDATED_COPY } from "../ui/undated";

export type PlanBar = {
  line: Line;
  amount: number;
  carried: number;
  override: number | null;
  hint: string;
  outline: boolean;
  ratio: number;
  spoken: string;
};
export type PlanCluster = {
  group: Group;
  rows: PlanBar[];
  total: number;
  foldable: boolean;
  ratio: number;
};
export type PlanSection = {
  kind: LineKind;
  title: string;
  emptyLabel: string;
  total: number;
  clusters: PlanCluster[];
};
export type PlanSlice = {
  kind: LineKind | "margin";
  label: string;
  spoken: string;
  amount: number;
  ratio: number;
};
export type PlanPocket = {
  income: number;
  expenses: number;
  margin: number;
  opening: number;
  slices: PlanSlice[];
  marker: number | null;
};
export type PlanPoint = {
  month: MonthKey;
  margin: number;
  label: string;
  spoken: string;
  ratio: number;
}; // label = initial. ratios & marker 0..1
export type PlanChange = {
  month: MonthKey;
  line: Line;
  hint: string;
  amountLabel: string;
};
/** How many of _Ce qui change_ show before _Tout voir_, on both apps. */
export const PLAN_CHANGES_SHOWN = 8;
export type PlanBoard = {
  sections: PlanSection[];
  pocket: PlanPocket;
  months: PlanPoint[];
  caption: string;
  changes: PlanChange[];
  short: PlanPoint | null;
  cover: PlanBar[];
  closed: boolean;
};

const prompts: Record<LineKind, string> = {
  income: "Ce que tu gagnes",
  bill: "Loyer, factures, prêts",
  spending: "Courses, sorties, essence",
  savings: "Ce que tu mets de côté",
};
const labels = {
  bill: "À date fixe",
  spending: "Au fil du mois",
  savings: "Épargne",
  margin: "Marge",
};
const paid = (line: Line) =>
  line.kind === "bill" && line.paidFromPotId !== null;
const value = (p: PlannedLine) => p.planned + p.carried;

function ledger(input: MonthInput) {
  const { month } = input;
  const close = liveClose(input.closes, month);
  const planned = planFor(month, input);
  const frozen = close?.snapshot;
  const rows = frozen?.lines.length
    ? input.lines.flatMap((line) => {
        const kept = frozen.lines.find((r) => r.lineId === line.id);
        if (!kept) return [];
        const carried =
          planned.find((p) => p.line.id === line.id)?.carried ?? 0;
        return [
          {
            line,
            month,
            planned: kept.planned - carried,
            carried,
            override: null,
            dueDate: dueDate(line, month, input),
          },
        ];
      })
    : planned;
  const opening = frozen
    ? (frozen.opening ?? 0)
    : (openingOf(month, input.rules) ?? 0);
  const totals: Record<LineKind, number> = {
    income: 0,
    bill: 0,
    spending: 0,
    savings: 0,
  };
  for (const p of rows) if (!paid(p.line)) totals[p.line.kind] += value(p);
  if (frozen) {
    const t = frozen.planned;
    Object.assign(totals, {
      income: t.income,
      bill: t.bills,
      savings: t.savings,
      spending: t.spending,
    });
  }
  const expenses = totals.bill + totals.spending + totals.savings;
  const summary = frozen
    ? {
        income: totals.income,
        expenses,
        margin: opening + totals.income - expenses,
      }
    : planSummary(rows, opening);
  return { rows, totals, opening, ...summary, closed: Boolean(close) };
}

function split({
  income,
  expenses,
  margin,
  totals,
  opening,
}: ReturnType<typeof ledger>): PlanPocket {
  // A signed rollover can be larger than its line. Keep the arithmetic
  // signed but never draw a negative length.
  const parts = {
    bill: totals.bill,
    spending: totals.spending,
    savings: totals.savings,
    margin,
  };
  const width = Object.values(parts).reduce(
    (sum, n) => sum + Math.max(n, 0),
    0,
  );
  const available = income + opening;
  const slices = (Object.keys(parts) as (keyof typeof parts)[]).flatMap(
    (kind) => {
      const amount = parts[kind];
      if (amount <= 0) return [];
      const name = kind === "margin" ? labels.margin : PLAN_BAND_TITLES[kind];
      const share =
        available > 0
          ? ", " +
            Math.round((amount * 100) / available) +
            " % " +
            (opening ? "du budget" : "de tes revenus")
          : "";
      return [
        {
          kind,
          amount,
          label: labels[kind],
          ratio: amount / width,
          spoken: `${name}, ${spokenMoney(amount)}${share}`,
        },
      ];
    },
  );
  return {
    income,
    expenses,
    margin,
    opening,
    slices,
    marker:
      margin < 0 && available > 0 && width
        ? Math.min(1, available / width)
        : null,
  };
}

export function planPocket(input: MonthInput): PlanPocket {
  return split(ledger(input));
}

function hintFor(p: PlannedLine, input: MonthInput) {
  const { line, carried, dueDate: date } = p;
  if (isUndated(line))
    return purchasedLines(rowsOfMonth(input)).has(line.id)
      ? UNDATED_COPY.made
      : UNDATED_COPY.hint;
  if (paid(line)) return "avec sa poche";
  if (carried) return `dont ${formatMoney(carried)} reportés`;
  if (line.instalmentCount) {
    const i = instalmentMonths(line, input).indexOf(input.month);
    if (i >= 0) return `${i + 1} sur ${line.instalmentCount}`;
  }
  if (line.frequency === "weekly") return weeklyMeta(line.amount, line.weekDay);
  return date ? dayLabel(Number(date.slice(-2))) : "";
}

/** The hint as said: an amount from its cents (D9), the rest as shown. */
function spokenHintFor(p: PlannedLine, input: MonthInput) {
  if (!paid(p.line) && p.carried)
    return `dont ${spokenMoney(p.carried)} reportés`;
  return hintFor(p, input);
}

function sectionsFor(
  input: MonthInput,
  { rows, totals, closed }: ReturnType<typeof ledger>,
): PlanSection[] {
  const byId = new Map(rows.map((p) => [p.line.id, p]));
  const held = new Map(
    ignoredLines(input.lines, input.month, input).map((h) => [h.lineId, h]),
  );
  const groups = [...input.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const lines = [...input.lines].sort((a, b) => a.sortOrder - b.sortOrder);
  return LINE_KINDS.flatMap((kind) => {
    const clusters: PlanCluster[] = [];
    for (const group of groups) {
      const bars: PlanBar[] = [];
      let total = 0;
      for (const line of lines) {
        if (line.kind !== kind || line.groupId !== group.id) continue;
        const p = byId.get(line.id);
        const ignored = held.get(line.id);
        if (!p && !ignored) continue;
        const amount = p ? value(p) : (ignored?.amount ?? 0);
        const outline = paid(line) || (!p && !ignored?.paid);
        if (!outline) total += amount;
        const hint = p
          ? hintFor(p, input)
          : ignored?.paid
            ? ""
            : "avant Pocket";
        const spoken = [
          line.name,
          spokenMoney(amount, { planned: true }),
          p ? spokenHintFor(p, input) : hint,
          line.archivedAt ? "archivée" : "",
        ]
          .filter(Boolean)
          .join(", ");
        bars.push({
          line,
          amount,
          carried: p?.carried ?? 0,
          override: p?.override ?? null,
          hint,
          outline,
          ratio: 0,
          spoken,
        });
      }
      if (bars.length)
        clusters.push({ group, total, rows: bars, foldable: false, ratio: 0 });
    }
    if (!clusters.length && closed && !totals[kind]) return [];
    const long = clusters.reduce((n, c) => n + c.rows.length, 0) > 8;
    let max = 1;
    for (const c of clusters) {
      c.foldable = long && c.rows.length >= 3;
      max = Math.max(
        max,
        ...(c.foldable
          ? [c.total]
          : c.rows.map((r) => (r.outline ? 0 : r.amount))),
      );
    }
    for (const c of clusters) {
      c.ratio = Math.min(1, Math.max(0, c.total / max));
      for (const r of c.rows)
        r.ratio = r.outline
          ? 0
          : Math.min(
              1,
              Math.max(0, r.amount / (c.foldable ? Math.max(1, c.total) : max)),
            );
    }
    return [
      {
        kind,
        title: PLAN_BAND_TITLES[kind],
        emptyLabel: prompts[kind],
        total: totals[kind],
        clusters,
      },
    ];
  });
}

function change(p: PlannedLine, input: MonthInput): PlanChange[] {
  const { month, line, override } = p;
  const amount = value(p);
  const rare = line.frequency !== "monthly" && line.frequency !== "weekly";
  const first = line.startMonth === month;
  const last = lastMonthOf(line, input) === month;
  const special = override !== null && !line.instalmentCount;
  if (!rare && !first && !last && !special) return [];
  const hint = paid(line)
    ? "avec sa poche"
    : rare
      ? ""
      : first
        ? line.instalmentCount
          ? `${line.instalmentCount} paiements`
          : "commence"
        : last
          ? "dernier paiement"
          : "montant différent";
  const sign =
    paid(line) || (!rare && !first) || !amount
      ? ""
      : line.kind === "income"
        ? "+"
        : "−";
  return [{ line, month, hint, amountLabel: sign + formatMoney(amount) }];
}

export function planBoard(input: MonthInput, today: IsoDate): PlanBoard {
  const selected = ledger(input);
  const sections = sectionsFor(input, selected);
  const pocket = split(selected);
  const current = budgetMonthOf(today, input.rules);
  const changes: PlanChange[] = [];
  const months = Array.from({ length: 13 }, (_, i) => {
    const month = addMonths(current, i);
    const data =
      month === input.month ? selected : ledger(inputOfMonth(input, month));
    if (i > 0 && month > input.month)
      for (const p of data.rows) changes.push(...change(p, input));
    const { margin } = data;
    const name = capitalize(formatMonth(month, "long"));
    return {
      month,
      margin,
      ratio: 0,
      label: name.charAt(0),
      spoken: `${name}, ${spokenMoney(margin)} de marge`,
    };
  });
  const max = Math.max(1, ...months.map((m) => m.margin));
  for (const point of months) point.ratio = Math.max(0, point.margin / max);
  const low = months.reduce((a, b) => (b.margin < a.margin ? b : a));
  const bad = months.find((m) => m.margin < 0);
  const caption = bad
    ? "Il manque " +
      formatMoney(-bad.margin) +
      " en " +
      monthWords(bad.month, current)
    : capitalize(monthWords(low.month, current)) +
      " est le mois le plus serré" +
      (low.month === input.month ? "" : `, ${formatMoney(low.margin)}`);
  const short = selected.closed
    ? null
    : (months.find((m) => m.month >= input.month && m.margin < 0) ?? null);
  let cover: PlanBar[] = [];
  if (short?.month === input.month) {
    const need = -short.margin;
    const sources = moveSources(input, today, { lineId: null, amount: need });
    const enough = new Set(
      [...sources.spending, ...sources.savings]
        .filter((s) => s.room >= need)
        .map((s) => s.lineId),
    );
    cover = sections
      .flatMap((s) => s.clusters.flatMap((c) => c.rows))
      .filter(
        (r) =>
          enough.has(r.line.id) &&
          r.line.frequency === "monthly" &&
          !r.line.instalmentCount &&
          r.amount - r.carried >= need,
      )
      .sort((a, b) => b.amount - a.amount);
  }
  return {
    pocket,
    sections,
    months,
    changes,
    caption,
    short,
    cover,
    closed: selected.closed,
  };
}

export function planHistory(
  input: MonthInput,
  line: Line,
  today: IsoDate,
  amount: number,
) {
  if (line.kind !== "spending") return null;
  // One purchase has no usual amount.
  if (isUndated(line) && line.frequency === "once") return null;
  const months = lineHistory(input, line.id, today).filter((m) => !m.partial);
  if (!months.length) return null;
  const total = months.reduce((sum, m) => sum + m.spent, 0);
  const average = Math.round(total / (months.length * 100)) * 100;
  const candidate =
    line.frequency === "weekly"
      ? Math.round((total * 70) / (months.length * 304 * 100)) * 100
      : average;
  const regular =
    (line.frequency === "monthly" || line.frequency === "weekly") &&
    !line.rollover &&
    !isUndated(line) &&
    months.filter((m) => m.spent > 0).length >= 4 &&
    average > 0;
  return {
    months,
    sentence: regular
      ? `Tu dépenses ${formatMoney(average)} par mois`
      : `${formatMoney(total)} en ${months.length} mois`,
    suggestion:
      regular && candidate > 0 && Math.abs(candidate - amount) * 20 > amount
        ? candidate
        : null,
  };
}

function withDraft(
  input: MonthInput,
  draft: Line,
  only: boolean,
  preserveOverride: boolean,
): MonthInput {
  const saved = input.lines.find((l) => l.id === draft.id);
  const line = only && saved ? { ...draft, amount: saved.amount } : draft;
  const overrides = input.overrides.filter(
    (o) =>
      o.lineId !== draft.id ||
      ((saved?.frequency === "weekly") === (draft.frequency === "weekly") &&
        (o.month !== input.month || preserveOverride)),
  );
  if (only && saved && !preserveOverride) {
    overrides.push({
      id: draft.id,
      month: input.month,
      lineId: draft.id,
      amount: planOverrideAmount(input, draft),
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
    });
  }
  return {
    ...input,
    lines: [...input.lines.filter((l) => l.id !== draft.id), line],
    overrides,
  };
}

export function previewPlan(
  input: MonthInput,
  draft: Line,
  only: boolean,
  preserveOverride = false,
) {
  const next = ledger(withDraft(input, draft, only, preserveOverride));
  const row = next.rows.find((p) => p.line.id === draft.id);
  const groupTotal = next.rows.reduce(
    (sum, p) =>
      p.line.groupId === draft.groupId && !paid(p.line) ? sum + value(p) : sum,
    0,
  );
  return { pocket: split(next), amount: row ? value(row) : 0, groupTotal };
}

export function planGoal(
  input: MonthInput,
  line: Line,
  today: IsoDate,
  amount: number,
  only = false,
) {
  if (line.kind !== "savings" || !line.potId) return null;
  const pot = input.pots.find((p) => p.id === line.potId);
  if (!pot) return null;
  const current = budgetMonthOf(today, input.rules);
  // A future rate must not alter contributions before the chosen month.
  const projected = (rate: number) => {
    const draft = withDraft(input, { ...line, amount: rate }, only, false);
    const saved = input.lines.find((l) => l.id === line.id);
    if (!only && input.month > current) {
      for (let m = current; m < input.month; m = addMonths(m, 1)) {
        if (!draft.overrides.some((o) => o.lineId === line.id && o.month === m))
          draft.overrides.push({
            id: line.id,
            month: m,
            lineId: line.id,
            amount: saved ? plannedAmount(saved, m, input) : 0,
            createdAt: line.createdAt,
            updatedAt: line.updatedAt,
          });
      }
    }
    return potTargetPace(pot, inputOfMonth(draft, current), today);
  };
  const pace = projected(amount);
  const { targetMonth, targetAmount, projectedAtTarget } = pace;
  if (!targetMonth || !targetAmount || projectedAtTarget === null) return null;
  const when = monthWords(targetMonth, current);
  const goal = formatMoney(targetAmount);
  const met = projectedAtTarget >= targetAmount;
  // Measure only this line's remaining unsettled contributions. Other
  // savings, skipped months and prior payments keep their existing values.
  const gain = met
    ? 0
    : (projected(amount + 100).projectedAtTarget ?? projectedAtTarget) -
      projectedAtTarget;
  const suggestion =
    gain > 0
      ? Math.ceil(
          ((targetAmount - projectedAtTarget) * 100 + amount * gain) /
            (100 * gain),
        ) * 100
      : null;
  return {
    sentence: met
      ? `${pace.fromBill ? "Prête" : "Objectif atteint"} en ${when}`
      : `${formatMoney(projectedAtTarget)} en ${when}, sur ${goal}`,
    suggestion,
    label: `Viser ${goal}`,
  };
}
