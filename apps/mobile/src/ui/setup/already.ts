// Step 6, _Avant Pocket_ (setup.md § Step 6): what already happened this
// month before Pocket. Pure: the rows, the day-to-day lines and the body of
// `POST setup/before-pocket`.
import {
  type BeforePocketRequest,
  budgetMonthOf,
  budgetMonthRange,
  type Cents,
  DATED_LINE_KINDS,
  formatMoney,
  type Id,
  type IsoDate,
  type Line,
  type LineKind,
  type MonthStartRule,
  monthName,
  type PlanContext,
  planFor,
  SCHEMA_MESSAGES,
  spokenMoney,
} from "@pocket/shared";

/** A dated line due this month on or before today. */
export type AlreadyRow = { line: Line; planned: Cents; dueDate: IsoDate };

const KIND_ORDER: Record<LineKind, number> = {
  income: 0,
  bill: 1,
  savings: 2,
  spending: 3,
};

/**
 * Income, bills and savings due this budget month up to today, by due date
 * (income first on a day, then plan order). Lines due later aren't listed:
 * they'll happen normally.
 */
export function alreadyRows(today: IsoDate, ctx: PlanContext): AlreadyRow[] {
  const month = budgetMonthOf(today, ctx.rules);
  const plan = planFor(month, ctx);
  return plan
    .flatMap((p, order) =>
      DATED_LINE_KINDS.includes(p.line.kind) &&
      p.dueDate !== null &&
      p.dueDate <= today &&
      p.planned > 0
        ? [
            {
              row: { line: p.line, planned: p.planned, dueDate: p.dueDate },
              order,
            },
          ]
        : [],
    )
    .sort(
      (a, b) =>
        a.row.dueDate.localeCompare(b.row.dueDate) ||
        KIND_ORDER[a.row.line.kind] - KIND_ORDER[b.row.line.kind] ||
        a.order - b.order,
    )
    .map((x) => x.row);
}

/** Due before today: checked to begin with. Due today: the owner checks it if the bank shows it. */
export function preChecked(row: AlreadyRow, today: IsoDate): boolean {
  return row.dueDate < today;
}

/** The spending lines of the month, in plan order (_Détailler par ligne_). */
export function dayToDayLines(
  today: IsoDate,
  ctx: PlanContext,
): { line: Line; planned: Cents }[] {
  const month = budgetMonthOf(today, ctx.rules);
  return planFor(month, ctx)
    .filter((p) => p.line.kind === "spending")
    .map((p) => ({ line: p.line, planned: p.planned }));
}

/** The step's help: _… Coche ce qui est passé depuis le 5 décembre._ (09-content § Setup). */
export function sinceSentence(today: IsoDate, rules: MonthStartRule[]): string {
  const { start } = budgetMonthRange(budgetMonthOf(today, rules), rules);
  const day = Number(start.slice(8));
  const month = monthName(Number(start.slice(5, 7)), "long");
  return `Tes soldes d’aujourd’hui en tiennent déjà compte. Coche ce qui est passé depuis le ${day === 1 ? "1er" : day} ${month}.`;
}

/** A row's checkbox name: _Salaire, 2400 euros prévus_ (setup.md § Accessibility). */
export function rowLabel(row: AlreadyRow): string {
  return `${row.line.name}, ${spokenMoney(row.planned, { planned: true })}`;
}

/** What the step holds when _Commencer_ is pressed. */
export type AlreadyInput = {
  checked: ReadonlySet<Id>;
  /** Amounts changed from the plan (null: emptied). */
  amounts: ReadonlyMap<Id, Cents | null>;
  /** _Déjà dépensé au quotidien_ (null: empty). */
  total: Cents | null;
  /** _Détailler par ligne_ is open. */
  detail: boolean;
  byLine: ReadonlyMap<Id, Cents | null>;
};

/**
 * The before-Pocket entries: each checked line at its amount; the day-to-day
 * spending per line when detailed, and what the total holds beyond the
 * details hors plan. A checked line left empty asks for an amount.
 */
export function beforePocketBody(
  rows: readonly AlreadyRow[],
  input: AlreadyInput,
):
  | { ok: true; body: BeforePocketRequest }
  | { ok: false; errors: Map<Id, string> } {
  const errors = new Map<Id, string>();
  const lines: BeforePocketRequest["lines"] = [];
  for (const row of rows) {
    if (!input.checked.has(row.line.id)) continue;
    const amount = input.amounts.has(row.line.id)
      ? input.amounts.get(row.line.id)
      : row.planned;
    if (!amount) errors.set(row.line.id, SCHEMA_MESSAGES.amountMissing);
    else lines.push({ lineId: row.line.id, amount });
  }
  if (errors.size > 0) return { ok: false, errors };

  const spent: BeforePocketRequest["spent"] = [];
  let detailed = 0;
  if (input.detail) {
    for (const [lineId, amount] of input.byLine) {
      if (!amount) continue;
      spent.push({ lineId, amount });
      detailed += amount;
    }
  }
  const rest = (input.total ?? 0) - detailed;
  if (rest > 0) spent.push({ lineId: null, amount: rest });
  return { ok: true, body: { lines, spent } };
}

/**
 * _Détailler par ligne_ and the total above it (setup.md § Step 6, audit
 * S9): _276,70 € à répartir_ counting down as the lines take their part,
 * _0 € à répartir_ at the end, _20 € de trop_ past it. Null without a
 * total: there is nothing to share out. Mirrors the web's `splitSentence`.
 */
export function splitView(
  total: Cents | null,
  byLine: ReadonlyMap<Id, Cents | null>,
): { text: string; spoken: string } | null {
  if (total === null) return null;
  let rest = total;
  for (const amount of byLine.values()) rest -= amount ?? 0;
  const words = rest < 0 ? "de trop" : "à répartir";
  const amount = Math.abs(rest);
  return {
    text: `${formatMoney(amount)} ${words}`,
    spoken: `${spokenMoney(amount)} ${words}`,
  };
}

/** A line's plan as its field's placeholder, before the field's own `€`: _sur 155_ €. */
export const plannedHint = (planned: Cents): string =>
  `sur ${formatMoney(planned).replace(/\s€$/, "")}`;
