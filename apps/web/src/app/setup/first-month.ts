// The last step of setup and the restart that opens it again (owner round 4,
// design §1.3, §1.5; setup.md § Step 6): what the person changed, and the
// body of `month.begin` it makes. The lines, the dates and the pinned figure
// are the shared ones (`beginPreview`, `beginResult`). Pure.
import {
  type BeginResult,
  type BeginStep,
  beginPreview,
  beginResult,
  type Cents,
  dayLabel,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type LineKind,
  type LocalState,
  type MonthBegin,
  newId,
  parseIsoDate,
  spokenMoney,
} from "@pocket/shared";

export type { BeginStep };
export type BeginLine = BeginStep["lines"][number];

/** What was changed on the step; the rest is as it opened. */
export type BeginDraft = {
  /** Null: emptied. */
  balances: ReadonlyMap<Id, Cents | null>;
  /**
   * The accounts' balances when the step was left (`leaveDraft`), for those
   * typed before: what was typed holds as long as its account hasn't moved.
   */
  leftAt: ReadonlyMap<Id, Cents>;
  ticks: ReadonlyMap<Id, boolean>;
  amounts: ReadonlyMap<Id, Cents>;
  /** The income ticked under _Déjà reçu pour janvier ?_. */
  early: ReadonlySet<Id>;
};

export const EMPTY_DRAFT: BeginDraft = {
  balances: new Map(),
  leftAt: new Map(),
  ticks: new Map(),
  amounts: new Map(),
  early: new Set(),
};

export const beginStep = (
  state: LocalState,
  today: IsoDate,
  now: IsoDateTime,
): BeginStep => beginPreview(state, today, now);

export const isTicked = (line: BeginLine, draft: BeginDraft): boolean =>
  draft.ticks.get(line.lineId) ?? line.ticked;

export const amountOf = (line: BeginLine, draft: BeginDraft): Cents =>
  draft.amounts.get(line.lineId) ?? line.amount;

type BeginAccount = BeginStep["accounts"][number];

/** What was typed for a balance: null, emptied; undefined, nothing that still holds. */
export function typedBalance(
  account: BeginAccount,
  draft: BeginDraft,
): Cents | null | undefined {
  const leftAt = draft.leftAt.get(account.id);
  return leftAt === undefined || leftAt === account.balance
    ? draft.balances.get(account.id)
    : undefined;
}

/** A balance as edited; emptied, as it was until an amount is typed. */
export const balanceOf = (account: BeginAccount, draft: BeginDraft): Cents =>
  typedBalance(account, draft) ?? account.balance;

export function typeBalance(
  draft: BeginDraft,
  accountId: Id,
  cents: Cents | null,
): BeginDraft {
  const leftAt = new Map(draft.leftAt);
  leftAt.delete(accountId);
  return {
    ...draft,
    balances: new Map(draft.balances).set(accountId, cents),
    leftAt,
  };
}

/**
 * The draft of a step that is left and may be opened again: its ticks and
 * amounts stay, a balance typed only until its account moves (an expense
 * added meanwhile is newer than it).
 */
export function leaveDraft(step: BeginStep, draft: BeginDraft): BeginDraft {
  const balances = new Map<Id, Cents | null>();
  const leftAt = new Map<Id, Cents>();
  for (const account of step.accounts) {
    const typed = typedBalance(account, draft);
    if (typed === undefined) continue;
    balances.set(account.id, typed);
    leftAt.set(account.id, account.balance);
  }
  return { ...draft, balances, leftAt };
}

/** _Sur tes comptes aujourd’hui_: the balances under it, added up. */
export const openingTotal = (step: BeginStep, draft: BeginDraft): Cents =>
  step.accounts.reduce((sum, a) => sum + balanceOf(a, draft), 0);

/** The first account whose balance was emptied, or null. */
export const missingBalance = (step: BeginStep, draft: BeginDraft): Id | null =>
  step.accounts.find((a) => typedBalance(a, draft) === null)?.id ?? null;

export function beginBody(step: BeginStep, draft: BeginDraft): MonthBegin {
  const kept = step.lines.filter((l) => isTicked(l, draft));
  return {
    balances: step.accounts.map((a) => ({
      accountId: a.id,
      balance: balanceOf(a, draft),
    })),
    kept: kept.map((l) => l.lineId),
    amounts: kept
      .filter((l) => draft.amounts.has(l.lineId))
      .map((l) => ({ lineId: l.lineId, amount: amountOf(l, draft) })),
    early: step.early
      .filter((e) => draft.early.has(e.lineId))
      .map((e) => ({ lineId: e.lineId, amount: e.amount })),
  };
}

/**
 * The pinned figure, what Home shows next, and the rows that make the step
 * add up to it, once this draft is confirmed.
 */
export const beginOutcome = (
  state: LocalState,
  step: BeginStep,
  draft: BeginDraft,
  today: IsoDate,
  now: IsoDateTime,
): BeginResult =>
  beginResult(
    state,
    beginBody(step, draft),
    // Run in memory only: the device is never stored.
    { today, now, deviceId: newId(), newId },
    new Map(
      step.lines
        .filter((l) => isTicked(l, draft))
        .map((l) => [l.lineId, amountOf(l, draft)]),
    ),
  );

/** _le 20_, _le 1er_: each day comes once in a budget month. */
export const lineWhen = ({ dueDate }: { dueDate: IsoDate }): string =>
  dayLabel(parseIsoDate(dueDate)[2]);

/** Signed as money will move: income in, the rest out. */
export const signedAmount = (kind: LineKind, amount: Cents): Cents =>
  kind === "income" ? amount : -amount;

/** _Téléphone, le 20, 16 euros prévus_: its checkbox's name. */
export const lineSpoken = (
  line: { name: string; dueDate: IsoDate },
  amount: Cents,
): string =>
  `${line.name}, ${lineWhen(line)}, ${spokenMoney(amount, { planned: true })}`;
