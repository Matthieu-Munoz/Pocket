// Setup's last step and the restart (setup.md § Step 6; owner round 4, design
// §1.3), the part without a screen: what the person changed on the step
// `beginPreview` gave (kept by id, so a change of the store under it loses
// nothing), and the body `month.begin` and `beginResult` both read. Every
// figure, date and tick comes from packages/shared.
import {
  type BeginStep,
  budgetMonthOf,
  type Cents,
  type CommandContext,
  dayLabel,
  FIRST_MONTH_COPY,
  type Id,
  type IsoDate,
  type LocalState,
  ledgerRules,
  ledgerWithWrites,
  leftToSpend,
  type MonthBegin,
  monthInputFor,
  parseIsoDate,
  runCommand,
} from "@pocket/shared";
import { SETUP_COPY } from "./copy";

export type BeginDraft = {
  /** Balances corrected in place. */
  balances: ReadonlyMap<Id, Cents>;
  /** Lines ticked or unticked by hand. */
  ticks: ReadonlyMap<Id, boolean>;
  /** Amounts changed, for this month only. */
  amounts: ReadonlyMap<Id, Cents>;
  /** Income ticked as received early. */
  early: ReadonlyMap<Id, boolean>;
  /** What was received, when it isn't the planned amount. */
  earlyAmounts: ReadonlyMap<Id, Cents>;
};

export const emptyDraft: BeginDraft = {
  balances: new Map(),
  ticks: new Map(),
  amounts: new Map(),
  early: new Map(),
  earlyAmounts: new Map(),
};

type Line = BeginStep["lines"][number];
type Early = BeginStep["early"][number];
type Account = BeginStep["accounts"][number];

export const balanceOf = (a: Account, draft: BeginDraft): Cents =>
  draft.balances.get(a.id) ?? a.balance;
export const isTicked = (l: Line, draft: BeginDraft): boolean =>
  draft.ticks.get(l.lineId) ?? l.ticked;
export const amountOf = (l: Line, draft: BeginDraft): Cents =>
  draft.amounts.get(l.lineId) ?? l.amount;
export const isReceived = (e: Early, draft: BeginDraft): boolean =>
  draft.early.get(e.lineId) ?? false;
export const receivedAmount = (e: Early, draft: BeginDraft): Cents =>
  draft.earlyAmounts.get(e.lineId) ?? e.amount;

/** _Sur tes comptes aujourd’hui_: the balances listed under it. */
export const beginTotal = (step: BeginStep, draft: BeginDraft): Cents =>
  step.accounts.reduce((sum, a) => sum + balanceOf(a, draft), 0);

/** _Téléphone, le 20_. */
export const lineText = (l: { name: string; dueDate: IsoDate }): string =>
  `${l.name}, ${dayLabel(parseIsoDate(l.dueDate)[2])}`;

/** What _Commencer_ sends, and what the pinned figure is worked out from. */
export function beginBody(step: BeginStep, draft: BeginDraft): MonthBegin {
  const kept = step.lines.filter((l) => isTicked(l, draft));
  return {
    balances: step.accounts.map((a) => ({
      accountId: a.id,
      balance: balanceOf(a, draft),
    })),
    kept: kept.map((l) => l.lineId),
    amounts: kept
      .filter((l) => amountOf(l, draft) !== l.amount)
      .map((l) => ({ lineId: l.lineId, amount: amountOf(l, draft) })),
    early: step.early
      .filter((e) => isReceived(e, draft))
      .map((e) => ({ lineId: e.lineId, amount: receivedAmount(e, draft) })),
  };
}

/**
 * What the spending lines still plan once this draft is confirmed, which the
 * pinned figure takes off too: with it the step's rows add up to the figure.
 */
export function stillPlanned(
  state: LocalState,
  body: MonthBegin,
  ctx: CommandContext,
): Cents {
  const out = runCommand(state, { type: "month.begin", body }, ctx);
  const after =
    "error" in out ? state : ledgerWithWrites(state, out.writes, ctx);
  const rules = ledgerRules(after);
  if (rules.length === 0) return 0;
  const month = budgetMonthOf(ctx.today, rules);
  const figures = leftToSpend(monthInputFor(after, month), ctx.today);
  return figures.leftToSpend - figures.forecast;
}

/** The pinned figure as Home says it: below zero, _Il manque_ and a positive amount. */
export const beginStrip = (left: Cents): { label: string; amount: Cents } =>
  left < 0
    ? { label: SETUP_COPY.short, amount: -left }
    : { label: FIRST_MONTH_COPY.left, amount: left };

/** The map with one more entry. */
export const withEntry = <T>(
  map: ReadonlyMap<Id, T>,
  id: Id,
  value: T,
): ReadonlyMap<Id, T> => new Map(map).set(id, value);
