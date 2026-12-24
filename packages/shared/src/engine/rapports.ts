// Rapports as locked (D14; docs/design/prototypes/rapports): the closed months
// read one at a time, four bars, and what wasn't planned. The engine part:
// each month's figures by bar and by line, its purchases outside the plan,
// and the habits found in them. The screen's model is `views/rapports.ts`.
import type { LineKind } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { countedMonthOf } from "./account-months";
import { addMonths, budgetMonthOf, budgetMonthRange } from "./calendar";
import { closePreview, liveClose } from "./close";
import { potCovered } from "./pots";
import { lateChangeRows, reportActuals, sentToPotOf } from "./reports";
import type { MonthInput, PlanContext } from "./types";

/**
 * Rapports' four bars: _À date fixe_ (bills), _Au fil du mois_ (spending
 * lines), _Hors plan_, _Épargné_ (savings lines and what a close sent to a pot).
 */
export const REPORT_BARS = ["fixed", "everyday", "unplanned", "saved"] as const;
export type ReportBar = (typeof REPORT_BARS)[number];

/** A line's month: what it planned and what really happened. */
export type ReportLine = {
  lineId: Id;
  kind: Exclude<LineKind, "income">;
  bar: Exclude<ReportBar, "unplanned">;
  planned: Cents;
  real: Cents;
};

/** A purchase outside the plan, counted in the month. */
export type ReportPurchase = {
  transactionId: Id;
  /** Its name, trimmed: what a habit is found by. */
  name: string | null;
  /** Its description, for one with no name (`purchaseLabel`). */
  description?: string | null;
  date: IsoDate;
  /** Less what a pot paid. */
  amount: Cents;
};

/**
 * One month as Rapports reads it.
 *
 * - `status`: `closed` (a live close: its snapshot, moved by its late
 *   change), `current` (today's month: real so far, a fainter column),
 *   `toClose` (ended, not closed: _Clôturer_, not counted).
 * - The bars: `fixed` + `everyday` + `unplanned` = `spent`; `saved` =
 *   `savings` (the savings lines) + `sentToPot` (the yellow part: what the
 *   close sent to a pot, − when it covered from one).
 * - `kept` = `income` − `spent` − `saved`: > 0 kept for the next month, < 0
 *   came from the month before or went over.
 * - `planned.margin`: _Marge prévue_, income − bills − everyday − savings planned.
 * - `lateUnplanned`: the hors plan added after the close (_Dont 12 €
 *   ajoutés après la clôture_).
 * - `lateInto`: its late changes that went further than the next month,
 *   already closed by then: each month they reached, signed. Absent: none.
 */
export type ReportMonth = {
  month: MonthKey;
  status: "closed" | "current" | "toClose";
  income: Cents;
  fixed: Cents;
  everyday: Cents;
  unplanned: Cents;
  savings: Cents;
  sentToPot: Cents;
  saved: Cents;
  spent: Cents;
  kept: Cents;
  planned: {
    income: Cents;
    fixed: Cents;
    everyday: Cents;
    savings: Cents;
    margin: Cents;
  };
  lines: ReportLine[];
  purchases: ReportPurchase[];
  lateUnplanned: Cents;
  lateInto?: LateInto[];
};

export type LateInto = { month: MonthKey; amount: Cents };

const BAR_OF: Record<Exclude<LineKind, "income">, ReportLine["bar"]> = {
  bill: "fixed",
  spending: "everyday",
  savings: "saved",
};

/** Every month `from` to `to` (included), as Rapports reads it. */
export function reportMonths(
  ctx: PlanContext,
  from: MonthKey,
  to: MonthKey,
  today: IsoDate,
): ReportMonth[] {
  const current = budgetMonthOf(today, ctx.rules);
  const months: ReportMonth[] = [];
  for (let month = from; month <= to; month = addMonths(month, 1)) {
    const input: MonthInput = {
      ...ctx,
      month,
      range: budgetMonthRange(month, ctx.rules),
    };
    const close = liveClose(ctx.closes, month);
    const s = close ? close.snapshot : closePreview(input, []);
    const late = close ? lateChangeRows(close, ctx) : null;
    const actuals = late?.actuals ?? reportActuals(s, input, !!close);
    const kinds = new Map(ctx.lines.map((l) => [l.id, l.kind]));
    const lines: ReportLine[] = [];
    for (const r of s.lines) {
      const kind = kinds.get(r.lineId) ?? r.kind;
      if (kind === "income") continue;
      lines.push({
        lineId: r.lineId,
        kind,
        bar: BAR_OF[kind],
        planned: r.planned,
        real:
          (actuals.get(r.lineId) ?? 0) +
          (late?.actuals ? 0 : (late?.onLines.get(r.lineId) ?? 0)),
      });
    }
    let fixedLate = 0;
    let everydayLate = 0;
    for (const [lineId, amount] of late?.onLines ?? []) {
      if (kinds.get(lineId) === "bill") fixedLate += amount;
      else everydayLate += amount;
      if (!s.lines.some((r) => r.lineId === lineId)) {
        const kind = kinds.get(lineId);
        if (kind === "bill" || kind === "spending")
          lines.push({
            lineId,
            kind,
            bar: BAR_OF[kind],
            planned: 0,
            real: amount,
          });
      }
    }
    for (const [lineId, real] of late?.actuals ?? []) {
      if (
        real !== 0 &&
        kinds.get(lineId) === "savings" &&
        !s.lines.some((l) => l.lineId === lineId)
      ) {
        lines.push({ lineId, kind: "savings", bar: "saved", planned: 0, real });
      }
    }
    const lateUnplanned = late ? late.unplanned - late.rest : 0;
    const income = s.income + (late?.income ?? 0);
    const fixed = s.bills + fixedLate;
    const everyday = s.spending + everydayLate;
    const unplanned = s.unplanned + lateUnplanned;
    const savings = s.savings + (late?.saved ?? 0);
    const sentToPot = close ? sentToPotOf(ctx, month, close) : 0;
    const saved = savings + sentToPot;
    const spent = fixed + everyday + unplanned;
    const p = s.planned;
    const lateInto = close ? lateBeyondNext(ctx, month) : [];
    months.push({
      month,
      status: close ? "closed" : month === current ? "current" : "toClose",
      income,
      fixed,
      everyday,
      unplanned,
      savings,
      sentToPot,
      saved,
      spent,
      kept: income - spent - saved,
      planned: {
        income: p.income,
        fixed: p.bills,
        everyday: p.spending,
        savings: p.savings,
        margin: p.income - p.bills - p.spending - p.savings,
      },
      lines,
      purchases: purchasesOf(input),
      lateUnplanned,
      ...(lateInto.length > 0 && { lateInto }),
    });
  }
  return months;
}

/** The month's late changes by the month they reached, the next one left out. */
function lateBeyondNext(ctx: PlanContext, month: MonthKey): LateInto[] {
  const next = addMonths(month, 1);
  const into = new Map<MonthKey, Cents>();
  for (const c of ctx.carried)
    if (
      c.reason === "lateChange" &&
      c.fromMonth === month &&
      c.intoMonth > next
    )
      into.set(c.intoMonth, (into.get(c.intoMonth) ?? 0) + c.amount);
  return [...into]
    .filter(([, amount]) => amount !== 0)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([to, amount]) => ({ month: to, amount }));
}

/** The month's purchases with no line (or a line that is gone), largest first. */
function purchasesOf(input: MonthInput): ReportPurchase[] {
  const lineIds = new Set(input.lines.map((l) => l.id));
  const out: ReportPurchase[] = [];
  for (const tx of input.transactions) {
    if (
      tx.deletedAt !== null ||
      tx.type !== "expense" ||
      tx.beforePocket ||
      (tx.lineId !== null && lineIds.has(tx.lineId)) ||
      countedMonthOf(tx, input) !== input.month
    )
      continue;
    const amount = tx.amount - potCovered(tx, input.pendingTransfers);
    if (amount <= 0) continue;
    out.push({
      transactionId: tx.id,
      name: trimmed(tx.name),
      description: trimmed(tx.description),
      date: tx.date,
      amount,
    });
  }
  return out.sort((a, b) => b.amount - a.amount || (a.date < b.date ? -1 : 1));
}

const trimmed = (text: Transaction["name"] | undefined) => text?.trim() || null;

/** What a purchase is shown by: its name, else its description, as Activité does. */
export function purchaseLabel(
  purchase: Pick<ReportPurchase, "name" | "description">,
): string | null {
  return purchase.name ?? purchase.description ?? null;
}

/** The same name, however it is written (_Pharmacie_, _pharmacie _). */
export function purchaseKey(name: string): string {
  return name.normalize("NFC").trim().toLocaleLowerCase("fr");
}

/**
 * What comes back outside the plan (the lock's _Ce qui n'était pas prévu_):
 *
 * - `recurring`: the same name in at least 3 of the closed months and in 60 %
 *   of them; its cost a month is its total over the closed months.
 * - `oneOff`: _Achats ponctuels_, every other purchase (one with no name
 *   too), when there are at least 3 of them.
 *
 * `perMonth` is exact cents (rounded); `suggested` the amount _Prévoir_
 * offers, rounded up by its `step` (10 € for _Achats ponctuels_, 5 € for a
 * habit), at least one step. _Achats ponctuels_ first, then the habits, the
 * costliest first.
 */
export type UnplannedHabit = {
  kind: "oneOff" | "recurring";
  /** The name as first written; null for _Achats ponctuels_. */
  name: string | null;
  /** The closed months it appears in. */
  months: number;
  /** How many purchases. */
  count: number;
  total: Cents;
  perMonth: Cents;
  step: Cents;
  suggested: Cents;
  purchases: (ReportPurchase & { month: MonthKey })[];
};

export const ONE_OFF_STEP = 1000;
export const HABIT_STEP = 500;

export function unplannedHabits(
  closed: readonly Pick<ReportMonth, "month" | "purchases">[],
): UnplannedHabit[] {
  const n = closed.length;
  if (n === 0) return [];
  const byName = new Map<
    string,
    { name: string; items: (ReportPurchase & { month: MonthKey })[] }
  >();
  const rest: (ReportPurchase & { month: MonthKey })[] = [];
  for (const m of closed) {
    for (const p of m.purchases) {
      const item = { ...p, month: m.month };
      if (p.name === null) {
        rest.push(item);
        continue;
      }
      const key = purchaseKey(p.name);
      const entry = byName.get(key) ?? { name: p.name, items: [] };
      entry.items.push(item);
      byName.set(key, entry);
    }
  }
  const habit = (
    kind: UnplannedHabit["kind"],
    name: string | null,
    items: (ReportPurchase & { month: MonthKey })[],
  ): UnplannedHabit => {
    const total = items.reduce((a, p) => a + p.amount, 0);
    const step = kind === "oneOff" ? ONE_OFF_STEP : HABIT_STEP;
    return {
      kind,
      name,
      months: new Set(items.map((p) => p.month)).size,
      count: items.length,
      total,
      perMonth: Math.round(total / n),
      step,
      suggested: Math.max(step, Math.ceil(total / (n * step)) * step),
      purchases: items,
    };
  };
  const recurring: UnplannedHabit[] = [];
  for (const { name, items } of byName.values()) {
    const months = new Set(items.map((p) => p.month)).size;
    if (months >= 3 && months >= n * 0.6)
      recurring.push(habit("recurring", name, items));
    else rest.push(...items);
  }
  recurring.sort((a, b) => b.total - a.total);
  return [
    ...(rest.length >= 3 ? [habit("oneOff", null, rest)] : []),
    ...recurring,
  ];
}
