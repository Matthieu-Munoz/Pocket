// The last step of setup and the restart that opens it again (owner round 4,
// design §1.3, §1.5; setup.md § Step 6): what the person changed, and the
// body of `month.begin` it makes. The lines, the dates and the pinned figure
// are the shared ones (`beginPreview`, `beginResult`). Pure.
import {
  budgetMonthOf,
  type Cents,
  dayLabel,
  FIRST_MONTH_COPY,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type LineKind,
  type LocalState,
  ledgerRules,
  ledgerWithWrites,
  type MonthBegin,
  monthInputFor,
  monthParts,
  newId,
  parseIsoDate,
  runCommand,
  spokenMoney,
} from "@pocket/shared";
import { type BeginStep, beginPreview, beginResult } from "@/lib/first-month";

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

/** _Reste à dépenser aujourd’hui_: what Home shows next. */
export const beginFigure = (
  state: LocalState,
  body: MonthBegin,
  today: IsoDate,
  now: IsoDateTime,
): Cents =>
  // Run in memory only: the device is never stored.
  beginResult(state, body, { today, now, deviceId: newId(), newId }).left;

/** 09-content § Starting from today's balances. */
export const STILL_PLANNED = "Dépenses au fil du mois, encore prévues";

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
  today: IsoDate,
  now: IsoDateTime,
): OtherRows {
  // Run in memory only: the device is never stored.
  const ctx = { today, now, deviceId: newId(), newId };
  const body = beginBody(step, draft);
  const out = runCommand(state, { type: "month.begin", body }, ctx);
  const after =
    "error" in out ? state : ledgerWithWrites(state, out.writes, ctx);
  const rules = ledgerRules(after);
  if (rules.length === 0) return { planned: 0, pots: [] };
  const input = monthInputFor(after, budgetMonthOf(today, rules));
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
    ? { label: "Il manque", amount: -left }
    : { label: FIRST_MONTH_COPY.left, amount: left };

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
