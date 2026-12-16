// What the budget's rows and their sheets decide on the web: where a line
// leads, the geometry of its bar, what _Valider_ starts with, what a retried
// one rewrites. The words come from @pocket/shared; nothing here writes copy.
import {
  budgetMonthOf,
  type Cents,
  type DueItem,
  HOME_COPY,
  type Id,
  type IsoDate,
  type Line,
  type MonthKey,
  type MonthStartRule,
  type PotPaymentLine,
  potPaymentLine,
  spendFromPot,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import { potOptionLabel } from "@/ui/add/draft";

/** A pot as Home's pot-paid bills read it: its name and what it can still cover. */
export type HomePot = { id: Id; name: string; available: Cents };

/** An upcoming row, _Modifier la ligne_: the line editor, on the month shown. */
export function planLineHref(
  lineId: Id,
  month: MonthKey,
  current: MonthKey,
): string {
  return month === current
    ? `/plan?line=${lineId}`
    : `/plan?month=${month}&line=${lineId}`;
}

/** Fractions of the track (0 to 1). */
export type BarGeometry = {
  /** The group-accent fill. */
  fill: number;
  /** The plan mark, only when over (null: none). */
  mark: number | null;
  /** Stripes from the mark to the end. */
  over: boolean;
  /** Where the carried amount starts (a positive rollover). */
  rollover: number | null;
};

/**
 * pocket-components § Line progress: under plan the track is the plan; over
 * it, the track is what was spent and the mark sits at the plan; a zero plan
 * with spending is all stripes from the very start.
 */
export function barGeometry({
  spent,
  planned,
  carried,
}: {
  spent: Cents;
  planned: Cents;
  carried: Cents;
}): BarGeometry {
  const plan = Math.max(0, planned);
  const used = Math.max(0, spent);
  if (plan === 0) {
    return used > 0
      ? { fill: 0, mark: 0, over: true, rollover: null }
      : { fill: 0, mark: null, over: false, rollover: null };
  }
  const over = used > plan;
  const track = over ? used : plan;
  const rollover =
    carried > 0 && carried < plan ? (plan - carried) / track : null;
  return {
    fill: over ? plan / track : used / plan,
    mark: over ? plan / track : null,
    over,
    rollover,
  };
}

/** A piece of a sentence: plain words, or the `figure`-th figure given. */
export type FigurePart = { text: string; figure: number | null };

/**
 * A helper's sentence cut around its figures, in order, so each can take
 * its own style (_64,30 € sur 155 € ce mois-ci_: real in ink, plan in
 * pencil). The words stay the helper's. A figure not found: the text whole.
 */
export function splitFigures(
  text: string,
  figures: readonly string[],
): FigurePart[] {
  const parts: FigurePart[] = [];
  let at = 0;
  for (const [i, figure] of figures.entries()) {
    const found = text.indexOf(figure, at);
    if (found < 0) return [{ text, figure: null }];
    if (found > at) parts.push({ text: text.slice(at, found), figure: null });
    parts.push({ text: figure, figure: i });
    at = found + figure.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), figure: null });
  return parts;
}

/**
 * What the _Valider_ popover starts with (patterns § À valider): the planned
 * amount, the due date once it has come (today when validating early: never
 * a future date), the line's account or the default one.
 */
export function validateDefaults(
  item: Pick<DueItem, "planned" | "dueDate">,
  line: { defaultAccountId: Id | null },
  today: IsoDate,
  settings: { defaultAccountId: Id | null },
): { amount: Cents; date: IsoDate; accountId: Id | null } {
  return {
    amount: item.planned,
    date: item.dueDate <= today ? item.dueDate : today,
    accountId: line.defaultAccountId ?? settings.defaultAccountId,
  };
}

/**
 * _Compte pour novembre_ when the date is in another budget month than the
 * item's: a validated item always counts for its own month (plan Decisions).
 */
export function countsForNote(
  date: IsoDate,
  month: MonthKey,
  rules: MonthStartRule[],
): string | null {
  if (budgetMonthOf(date, rules) === month) return null;
  return HOME_COPY.countsFor(month);
}

/**
 * A _Valider_ retried after a lost answer finds the row the first try made
 * (same `transactionId`). When the form changed since (_Montant réel_ or the
 * date), the upsert that rewrites the stored row with them, its account kept,
 * everything else kept (it still counts for the item's month); null when
 * there is nothing to change (wave 3c decision).
 */
export function validateCorrection(
  stored: Transaction,
  form: { amount: Cents; date: IsoDate; accountId: Id },
): TransactionUpsert | null {
  // The account stays the stored one: a plain upsert skips due/validate's
  // checks (a pot's own account, transferSameAccount).
  if (stored.amount === form.amount && stored.date === form.date) return null;
  return {
    type: stored.type,
    amount: form.amount,
    date: form.date,
    countsFor: stored.countsFor,
    accountId: stored.accountId,
    potId: stored.potId,
    toAccountId: stored.toAccountId,
    toPotId: stored.toPotId,
    lineId: stored.lineId,
    description: stored.description,
    name: stored.name,
    emoji: stored.emoji,
    paidFromPotId: stored.paidFromPotId,
    tags: stored.tags,
  };
}

/**
 * A pot-paid bill's upcoming row (patterns § Provision): _Payé avec la poche
 * Provision assurance auto_ under its name, and the same words in its spoken
 * sentence. Null for a bill its pot doesn't pay.
 */
export function upcomingPot(
  line: Pick<Line, "paidFromPotId">,
  pots: readonly Pick<HomePot, "id" | "name">[],
): { text: string; spoken: string } | null {
  const pot = pots.find((p) => p.id === line.paidFromPotId);
  if (!pot) return null;
  const text = potOptionLabel(pot.name);
  return { text, spoken: `${text.charAt(0).toLowerCase()}${text.slice(1)}` };
}

/**
 * _Valider_ for a pot-paid bill: what its pot will cover of the amount typed
 * (_100 € à reprendre de la poche …_), or the shortfall sentence when the
 * pot holds less. The server pays from the line's pot; the form doesn't
 * change it (Outcome of wave 4a).
 */
export function validatePotLine(
  amount: Cents | null,
  pot: Pick<HomePot, "name" | "available"> | null,
): PotPaymentLine | null {
  if (pot === null || amount === null || amount <= 0) return null;
  return potPaymentLine(
    spendFromPot(pot.available, amount),
    pot.name,
    pot.available,
  );
}
