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
  type MonthBegin,
  monthInputFor,
  monthParts,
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

/** What the figure counts besides the balances and the ticked lines: the step's last rows. */
export type OtherRows = {
  /** What the spending lines still plan: taken off. */
  planned: Cents;
  /**
   * Per pot, what it can cover of the ticked bills it pays: given back, since
   * each bill's own row shows its full amount.
   */
  pots: { id: Id; name: string; amount: Cents }[];
};

/**
 * The rows that make the step add up to its pinned figure, once this draft is
 * confirmed (setup.md § Step 6), in the month's own reading (`monthParts`).
 */
export function otherRows(
  state: LocalState,
  step: BeginStep,
  draft: BeginDraft,
  ctx: CommandContext,
): OtherRows {
  const body = beginBody(step, draft);
  const out = runCommand(state, { type: "month.begin", body }, ctx);
  const after =
    "error" in out ? state : ledgerWithWrites(state, out.writes, ctx);
  const rules = ledgerRules(after);
  if (rules.length === 0) return { planned: 0, pots: [] };
  const input = monthInputFor(after, budgetMonthOf(ctx.today, rules));
  const ticked = new Map(
    step.lines
      .filter((l) => isTicked(l, draft))
      .map((l) => [l.lineId, amountOf(l, draft)]),
  );
  let planned = 0;
  const covered = new Map<Id, Cents>();
  for (const { line, counted, remaining } of monthParts(input).lines) {
    planned += remaining;
    const amount = ticked.get(line.id);
    const potId = line.kind === "bill" ? line.paidFromPotId : null;
    if (potId === null || amount === undefined || amount === counted) continue;
    covered.set(potId, (covered.get(potId) ?? 0) + amount - counted);
  }
  const pots = [...covered].map(([id, amount]) => ({
    id,
    name: input.pots.find((p) => p.id === id)?.name ?? "",
    amount,
  }));
  return { planned, pots };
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
