// Setup's last step and the restart (setup.md § Step 6; owner round 4, design
// §1.3), the part without a screen: what the person changed on the step
// `beginPreview` gave (kept by id, so a change of the store under it loses
// nothing), and the body `month.begin` and `beginResult` both read. Every
// figure, date and tick comes from packages/shared.
import {
  type BeginStep,
  type Cents,
  dayLabel,
  type Id,
  type IsoDate,
  type MonthBegin,
  parseIsoDate,
} from "@pocket/shared";

export type BeginDraft = {
  /** Balances corrected in place. */
  balances: ReadonlyMap<Id, Cents>;
  /**
   * The accounts' balances when the step was left (`leaveDraft`), for those
   * typed before: what was typed holds as long as its account hasn't moved.
   */
  leftAt: ReadonlyMap<Id, Cents>;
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
  leftAt: new Map(),
  ticks: new Map(),
  amounts: new Map(),
  early: new Map(),
  earlyAmounts: new Map(),
};

type Line = BeginStep["lines"][number];
type Early = BeginStep["early"][number];
type Account = BeginStep["accounts"][number];

/** What was typed for a balance, while it still holds. */
function typedBalance(a: Account, draft: BeginDraft): Cents | undefined {
  const leftAt = draft.leftAt.get(a.id);
  return leftAt === undefined || leftAt === a.balance
    ? draft.balances.get(a.id)
    : undefined;
}

export const balanceOf = (a: Account, draft: BeginDraft): Cents =>
  typedBalance(a, draft) ?? a.balance;

export function typeBalance(
  draft: BeginDraft,
  id: Id,
  cents: Cents,
): BeginDraft {
  const leftAt = new Map(draft.leftAt);
  leftAt.delete(id);
  return { ...draft, balances: withEntry(draft.balances, id, cents), leftAt };
}

/**
 * The draft of a step that is left and may be opened again: its ticks and
 * amounts stay, a balance typed only until its account moves (corrected at
 * step 2, an expense added meanwhile).
 */
export function leaveDraft(step: BeginStep, draft: BeginDraft): BeginDraft {
  const balances = new Map<Id, Cents>();
  const leftAt = new Map<Id, Cents>();
  for (const account of step.accounts) {
    const typed = typedBalance(account, draft);
    if (typed === undefined) continue;
    balances.set(account.id, typed);
    leftAt.set(account.id, account.balance);
  }
  return { ...draft, balances, leftAt };
}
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

/** Each kept line's amount, for `beginResult`'s rows. */
export const tickedAmounts = (
  step: BeginStep,
  draft: BeginDraft,
): ReadonlyMap<Id, Cents> =>
  new Map(
    step.lines
      .filter((l) => isTicked(l, draft))
      .map((l) => [l.lineId, amountOf(l, draft)]),
  );

/** The map with one more entry. */
export const withEntry = <T>(
  map: ReadonlyMap<Id, T>,
  id: Id,
  value: T,
): ReadonlyMap<Id, T> => new Map(map).set(id, value);
