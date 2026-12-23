// Pots and loans: what a pot covers, its pace, set-asides, a loan's and an
// instalment's progress (docs/spec/02-concepts.md#pot, #set-aside-sinking-fund,
// #instalment-purchase, #account; Phase 4 plan, Decisions). Implemented in
// Phase 4 (engine-pots).
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { EffectiveTransfer } from "../domain/transfers";
import {
  countedMonthOf,
  lineMonthOf,
  lineRules,
  ownMonthAccounts,
} from "./account-months";
import { addMonths, budgetMonthOf, monthsBetween } from "./calendar";
import { ignoredIn, paidMonths } from "./first-month";
import {
  dayLeftOut,
  instalmentMonths,
  lastMonthOf,
  lineRuns,
  planFor,
  plannedAmount,
  plannedIn,
  scheduledIn,
  usualAmount,
} from "./schedule";
import type {
  InstalmentProgress,
  LoanProgress,
  MonthInput,
  PlanContext,
  PlannedLine,
  PotPace,
  PotWithBalance,
  SetAsideProposal,
} from "./types";

/**
 * The pot covers what it has available, never going below zero; the rest
 * counts as normal spending. `available` is `potAvailable(pot)`.
 */
export function spendFromPot(
  available: Cents,
  amount: Cents,
): { fromPot: Cents; fromBudget: Cents } {
  const fromPot = Math.min(Math.max(available, 0), amount) as Cents;
  return { fromPot, fromBudget: (amount - fromPot) as Cents };
}

/**
 * The monthly savings that cover a bill in `months` months, rounded up to
 * the cent so the pot is never short (350 € ÷ 12 = 29,17 €). Throws a
 * RangeError for fewer than one whole month.
 */
export function setAsideMonthly(billAmount: Cents, months: number): Cents {
  if (!Number.isInteger(months) || months < 1) {
    throw new RangeError(`A set-aside needs 1 month or more, got ${months}`);
  }
  return Math.ceil(billAmount / months) as Cents;
}

/** What the pot can still cover: its balance minus what it owes back. */
export function potAvailable(pot: PotWithBalance): Cents {
  return (pot.balance - pot.owedBack) as Cents;
}

/**
 * The part of an expense its pot pays: min(amount, Σ live `potRepay` amounts
 * whose `sourceTransactionId` is the expense), done or not. It doesn't count
 * in _spent_ or _committed_.
 */
export function potCovered(
  tx: Transaction,
  pending: EffectiveTransfer[],
): Cents {
  let repaid = 0;
  for (const p of pending) {
    if (
      p.kind === "potRepay" &&
      p.sourceTransactionId === tx.id &&
      p.deletedAt === null
    ) {
      repaid += p.potContribution ?? p.amount;
    }
  }
  return Math.min(tx.amount, repaid) as Cents;
}

/** How far the month walks look ahead: a bill's next occurrence, a loan's last payment. */
const MAX_MONTHS_AHEAD = 1200;

/**
 * The payments still to come of months before `current`: on an account later
 * than the budget (the 10th, the budget on the 5th), a line is still in
 * décembre on 7 January. From the line's own month on; not those settled, nor
 * those of a closed month (its close settled or skipped them). Months in
 * order, lines in plan order.
 *
 * Input: `ctx.transactions` with the rows of the months around `current` when
 * an account has its own month.
 */
export function earlierOccurrences(
  ctx: PlanContext,
  current: MonthKey,
  today: IsoDate,
): PlannedLine[] {
  if (!ownMonthAccounts(ctx.accounts)) return [];
  const since = new Map<Id, MonthKey>();
  let first = current;
  for (const line of ctx.lines) {
    const month = lineMonthOf(line, today, ctx);
    if (month >= current) continue;
    since.set(line.id, month);
    if (month < first) first = month;
  }
  const found: PlannedLine[] = [];
  for (let month = first; month < current; month = addMonths(month, 1)) {
    if (ctx.closes.some((c) => c.month === month && c.reopenedAt === null)) {
      continue;
    }
    for (const p of planFor(month, ctx)) {
      const start = since.get(p.line.id);
      if (start === undefined || month < start) continue;
      if (!lineActuals(p.line, ctx).has(month)) found.push(p);
    }
  }
  return found;
}

/**
 * The pot's savings lines month by month to its target month, from today's
 * budget month (accounts.md § Data, Projection; Phase 4 plan, Pace):
 *
 * - the target is the pot's own, except for a set-aside pot (a live bill
 *   line has it as `paidFromPotId`): that bill's next occurrence from the
 *   current month (the next one when this month's is settled), its planned
 *   amount and month, `fromBill` the line;
 * - the months run from the current month to the target month; the current
 *   month only when one of the pot's lines planned in it isn't settled (or
 *   none is planned in it). Each counts every unsettled occurrence of the
 *   pot's savings lines at its planned amount (overrides included). A line on
 *   an account with its own month may already have made a later month's
 *   saving: that month is read as the current one (`alreadyMade`). One on an
 *   account later than the budget may still have an earlier month's to come
 *   (`earlierOccurrences`): it counts as already in the pot, outside `months`,
 *   so the figures are the same before and after that payment;
 * - `projectedAtTarget` = available (balance − owed back) + those amounts;
 *   `neededMonthly` = (target − available) ÷ months, rounded up to the euro,
 *   when the projection falls short and a month is left (null with `months`
 *   0: the target month is the current one and its savings are all settled,
 *   `projectedAtTarget` still set); `reachedIn` the first month the running
 *   projection reaches the target (the current month when available already
 *   does), within those months;
 * - `monthly`: Σ the amounts of the pot's live savings lines not ended yet.
 *
 * No target month, or one before the current month: only `monthly` and the
 * target fields; `months` 0 and the projection null. On an account later than
 * the budget, two such months still have a projection (`months` 0, the
 * savings still to come up to the target included): a set-aside pot's bill
 * still to pay for an earlier month, and a target a saving is still to come
 * for (not missed yet).
 *
 * Input: `pot` with its balance from `potBalance` over every row (as
 * `input.pots` carries it); `input.transactions` holding the
 * rows that count for today's budget month (the input of that month, as
 * `loadMonthInput(db, current, today)` gives, does); the plan whole.
 */
export function potTargetPace(
  pot: PotWithBalance,
  input: MonthInput,
  today: IsoDate,
): PotPace {
  const current = budgetMonthOf(today, input.rules);
  const savings = input.lines.filter(
    (l) => l.kind === "savings" && l.potId === pot.id,
  );
  const monthly = savings
    .filter((l) => lineRuns(l, current, today, input))
    .reduce((sum, l) => sum + l.amount, 0);
  const earlier = earlierOccurrences(input, current, today);
  const bill = setAsideTarget(pot, input, current, earlier);
  const targetAmount = bill ? bill.amount : pot.targetAmount;
  const targetMonth = bill ? bill.month : pot.targetMonth;
  const pace: PotPace = {
    monthly,
    months: 0,
    targetAmount,
    targetMonth,
    projectedAtTarget: null,
    neededMonthly: null,
    reachedIn: null,
    fromBill: bill ? bill.lineId : null,
  };
  if (targetMonth === null) return pace;
  const toCome = earlier.filter(
    ({ line, month, planned }) =>
      line.kind === "savings" &&
      line.potId === pot.id &&
      month <= targetMonth &&
      planned > 0,
  );
  const isPast = targetMonth < current;
  if (isPast && !bill && toCome.length === 0) return pace;

  const made = new Map(savings.map((l) => [l.id, lineActuals(l, input)]));
  const isMade = (line: Line, month: MonthKey) =>
    alreadyMade(line, month, made.get(line.id), current, input);
  const allMade = (month: MonthKey) => {
    const planned = savings.filter(
      (l) =>
        plannedIn(l, month, input) ||
        (scheduledIn(l, month, input) && ignoredIn(l, month, input)),
    );
    return planned.length > 0 && planned.every((l) => isMade(l, month));
  };

  const available = toCome.reduce(
    (sum, { planned }) => sum + planned,
    potAvailable(pot),
  );
  let running = available;
  let reachedIn: MonthKey | null = null;
  if (targetAmount !== null && running >= targetAmount) {
    reachedIn = isPast ? targetMonth : current;
  }
  let months = 0;
  for (let month = current; month <= targetMonth; month = addMonths(month, 1)) {
    if (allMade(month)) continue;
    months += 1;
    for (const line of savings) {
      if (isMade(line, month)) continue;
      running += plannedAmount(line, month, input);
    }
    if (
      reachedIn === null &&
      targetAmount !== null &&
      running >= targetAmount
    ) {
      reachedIn = month;
    }
  }
  const short = targetAmount !== null && running < targetAmount;
  return {
    ...pace,
    months,
    projectedAtTarget: running,
    neededMonthly:
      short && targetAmount !== null && months > 0
        ? Math.ceil((targetAmount - available) / (months * 100)) * 100
        : null,
    reachedIn,
  };
}

/**
 * Whether the line's occurrence of the month is settled, so in today's
 * balance: in the first month's opening (`ignoredIn`), or with rows, read in
 * the current month, and in any month for a line whose account has its own (`comingMonths` skips the same ones).
 */
function alreadyMade(
  line: Line,
  month: MonthKey,
  actuals: ReadonlyMap<MonthKey, Cents> | undefined,
  current: MonthKey,
  input: MonthInput,
): boolean {
  if (ignoredIn(line, month, input)) return true;
  if (month !== current && lineRules(line, input) === input.rules) return false;
  return actuals?.has(month) ?? false;
}

/**
 * A set-aside pot's bill: among the live bill lines paid from the pot, the
 * earliest next occurrence from `current` (this month's only if not settled
 * yet), at its planned amount; before it, one still to pay for an earlier
 * month (`earlier`, from `earlierOccurrences`). Null for a pot no bill draws
 * on.
 */
function setAsideTarget(
  pot: PotWithBalance,
  input: MonthInput,
  current: MonthKey,
  earlier: PlannedLine[],
): { lineId: Id; month: MonthKey; amount: Cents } | null {
  const due = earlier.find(
    ({ line, planned }) =>
      line.kind === "bill" &&
      line.paidFromPotId === pot.id &&
      line.archivedAt === null &&
      planned > 0,
  );
  if (due) {
    return { lineId: due.line.id, month: due.month, amount: due.planned };
  }
  let found: { lineId: Id; month: MonthKey; amount: Cents } | null = null;
  for (const line of input.lines) {
    if (line.kind !== "bill" || line.paidFromPotId !== pot.id) continue;
    if (line.archivedAt !== null) continue;
    const settled = lineActuals(line, input);
    const last = lastMonthOf(line, input);
    for (let i = 0; i < MAX_MONTHS_AHEAD; i += 1) {
      const month = addMonths(current, i);
      if (found !== null && month >= found.month) break;
      if (last !== null && month > last) break;
      if (!plannedIn(line, month, input)) continue;
      if (alreadyMade(line, month, settled, current, input)) continue;
      found = {
        lineId: line.id,
        month,
        amount: plannedAmount(line, month, input),
      };
      break;
    }
  }
  return found;
}

/** Months between two bills, by the set-aside's frequency. */
const CYCLE_MONTHS = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
} as const;

/**
 * A set-aside's proposed monthly amount (the bill over a full cycle), and
 * the catch-up when fewer than a cycle's payments fit before the bill:
 * from `fromMonth` to `billMonth` included, `setAsideMonthly(bill, months)`
 * (_Pour être prêt en juillet : 50 € par mois pendant 7 mois_). A bill month
 * before `fromMonth` aims at the bill's next occurrence, a cycle on.
 */
export function setAsideProposal(
  billAmount: Cents,
  frequency: "every2" | "every3" | "every6" | "yearly",
  billMonth: MonthKey,
  fromMonth: MonthKey,
): SetAsideProposal {
  const cycleMonths = CYCLE_MONTHS[frequency];
  const behind = monthsBetween(billMonth, fromMonth);
  const firstBill =
    behind > 0
      ? addMonths(billMonth, Math.ceil(behind / cycleMonths) * cycleMonths)
      : billMonth;
  const months = monthsBetween(fromMonth, firstBill) + 1;
  return {
    cycleMonths,
    cycle: setAsideMonthly(billAmount, cycleMonths),
    catchUp:
      months < cycleMonths
        ? { months, monthly: setAsideMonthly(billAmount, months) }
        : null,
  };
}

/**
 * A loan's progress from its bill line (`loanAccountId`, a live one first);
 * `remaining` is `loanRemaining`, the current month `input.month`, `today` in it
 * (pocket-components § Loan row; Phase 4 plan, Loan progress):
 *
 * - `endMonth`: the line's last month (`lastMonthOf`: its end month, later
 *   when a change of its account's day left a month out);
 * - `total`: the line's occurrences from its start month to that one;
 *   `made`: those before the current month, plus the current one if settled.
 *   On an account with its own month, a payment already made for a later
 *   month is made too (`alreadyMade`), and one still to come for an earlier
 *   month isn't yet (`earlierOccurrences`). Both null when the line has no
 *   end month or its start is unknown (the bar is hidden): the line starts in the first budget month (setup starts
 *   its lines there) or in the budget month Pocket learnt of the loan, its
 *   starting date's (_Ajouter un prêt_ after setup can only start its line
 *   in the current month: an earlier start would plan and log payments in
 *   the open months before it). A start set in the past from Plan's line
 *   editor is known;
 * - `remainingPayments` = ceil(remaining ÷ payment), 0 once paid off;
 * - `projectedEnd`: the month of the last of those payments, on the line's
 *   schedule past its end month: those still to come for an earlier month
 *   first, then from the current month on, less those already made. So it is
 *   the same before and after a payment, as the `loanEnd` milestone;
 * - `paidOff`: remaining ≤ 0 (_Remboursé_).
 *
 * No bill line: every line field null.
 *
 * Input: the input of today's budget month (`input.month` is taken as the
 * current month; `today` only says which month the line's account is in),
 * holding the rows that count for it, with the months around it when an
 * account has its own; earlier months' rows aren't read. Another month's input
 * counts its own occurrences as made or not.
 */
export function loanProgress(
  loan: Account,
  input: MonthInput,
  remaining: Cents,
  today: IsoDate,
): LoanProgress {
  const paidOff = remaining <= 0;
  const lines = input.lines.filter(
    (l) => l.kind === "bill" && l.loanAccountId === loan.id,
  );
  const line = lines.find((l) => l.archivedAt === null) ?? lines[0];
  if (!line) {
    return {
      lineId: null,
      payment: null,
      dueDay: null,
      endMonth: null,
      made: null,
      total: null,
      remainingPayments: null,
      projectedEnd: null,
      paidOff,
    };
  }

  const current = input.month;
  const actuals = lineActuals(line, input);
  const isMade = (month: MonthKey) =>
    alreadyMade(line, month, actuals, current, input);
  // A skipped payment (planned 0) isn't awaited.
  const toCome = earlierOccurrences(input, current, today).filter(
    (p) => p.line.id === line.id && p.planned > 0,
  );
  const startKnown =
    line.startMonth !== firstBudgetMonth(input) &&
    line.startMonth !== budgetMonthOf(loan.startingDate, input.rules);
  let made: number | null = null;
  let total: number | null = null;
  const endMonth = lastMonthOf(line, input);
  if (startKnown && endMonth !== null) {
    total = occurrences(line, line.startMonth, endMonth, input);
    // A month may be made with no row here: the first month's opening holds it.
    const maybe = [
      current,
      ...actuals.keys(),
      ...paidMonths(line, input.rules),
    ];
    const madeFromNow = [...new Set(maybe)].filter(
      (m) => m >= current && isMade(m) && scheduledIn(line, m, input),
    );
    made =
      occurrences(line, line.startMonth, addMonths(current, -1), input) -
      toCome.length +
      madeFromNow.length;
  }

  const payment = line.amount;
  const remainingPayments = paidOff
    ? 0
    : payment > 0
      ? Math.ceil(remaining / payment)
      : null;
  let projectedEnd: MonthKey | null = null;
  if (remainingPayments !== null && remainingPayments > 0) {
    const open = { ...line, endMonth: null };
    let count = toCome.length;
    projectedEnd = toCome[remainingPayments - 1]?.month ?? null;
    for (let i = 0; projectedEnd === null && i < MAX_MONTHS_AHEAD; i += 1) {
      const month = addMonths(current, i);
      if (!scheduledIn(open, month, input) || isMade(month)) continue;
      count += 1;
      if (count === remainingPayments) projectedEnd = month;
    }
  }

  return {
    lineId: line.id,
    payment,
    dueDay: line.dueDay,
    endMonth,
    made,
    total,
    remainingPayments,
    projectedEnd,
    paidOff,
  };
}

/** The first budget month: the earliest month start rule's. */
function firstBudgetMonth(ctx: PlanContext): MonthKey | null {
  let first: MonthKey | null = null;
  for (const rule of ctx.rules) {
    if (first === null || rule.fromMonth < first) first = rule.fromMonth;
  }
  return first;
}

/** The line's occurrences from `from` to `to`, both included (0 when `to` is before `from`). */
function occurrences(
  line: Line,
  from: MonthKey,
  to: MonthKey,
  ctx: PlanContext,
): number {
  let count = 0;
  for (let month = from; month <= to; month = addMonths(month, 1)) {
    if (scheduledIn(line, month, ctx)) count += 1;
  }
  return count;
}

/**
 * An instalment line's payments (`instalmentMonths`): a month with a live
 * row on the line counting for it is settled, at its rows' net (ink, _Déjà
 * payé_); the others at their planned amount, the last one the remainder
 * (pencil, _Reste à payer_). A row that still counts for a month its
 * account's change of day left out (paid early, or placed by hand) is the
 * next month's payment, the one with the line's day: paid + to pay stays the
 * total. A payment the first month's opening already holds (`ignoredIn`) is
 * made too, at its usual amount when no row says another.
 *
 * Input: every live row on the line, from every month of the line (not only
 * `input.month`'s: the month's input from `loadMonthInput` holds only those,
 * and its earlier payments would show as unpaid). On the web, pass every live
 * row (the accounts service has them); on the phone, the bootstrap carries
 * every live row of an instalment line, whatever its month. The month itself
 * isn't read: a month is settled by its rows, not by today.
 */
export function instalmentProgress(
  line: Line,
  input: MonthInput,
): InstalmentProgress {
  const actuals = lineActuals(line, everyRow(input));
  for (const [month, amount] of [...actuals]) {
    if (!dayLeftOut(line, month, input)) continue;
    const next = addMonths(month, 1);
    actuals.set(next, (actuals.get(next) ?? 0) + amount);
  }
  const months = instalmentMonths(line, input);
  const payments = months.map((month) => {
    const actual =
      actuals.get(month) ??
      (ignoredIn(line, month, input)
        ? usualAmount(line, month, input)
        : undefined);
    return actual === undefined
      ? { month, amount: plannedAmount(line, month, input), settled: false }
      : { month, amount: actual, settled: true };
  });
  let paid = 0;
  let toPay = 0;
  let made = 0;
  for (const p of payments) {
    if (p.settled) {
      made += 1;
      paid += p.amount;
    } else {
      toPay += p.amount;
    }
  }
  return {
    count: line.instalmentCount ?? months.length,
    made,
    paid,
    toPay,
    lastMonth: months.at(-1) ?? lastMonthOf(line, input) ?? line.startMonth,
    payments,
  };
}

/**
 * The input with the rows the opening already holds back in (`history`),
 * less those that never moved a balance, typed late.
 */
function everyRow(input: MonthInput): MonthInput {
  if (!input.history) return input;
  const transactions = input.history.filter((tx) => !tx.beforePocket);
  return { ...input, transactions };
}

/**
 * Per budget month, the net of the line's live rows counting for it
 * (expenses, income and transfers in, refunds out, adjustments nothing, as a
 * dated line's actual in `month.ts`). Present in the map = settled.
 */
function lineActuals(line: Line, input: PlanContext): Map<MonthKey, Cents> {
  const actuals = new Map<MonthKey, Cents>();
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null || tx.lineId !== line.id) continue;
    const month = countedMonthOf(tx, input);
    const amount =
      tx.type === "refund"
        ? -tx.amount
        : tx.type === "adjustment"
          ? 0
          : tx.amount;
    actuals.set(month, (actuals.get(month) ?? 0) + amount);
  }
  return actuals;
}
