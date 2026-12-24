// Add's form as pure data (add.md; patterns § Adding an expense, § Defaults,
// § Switching type, § Counts-for suggestion, § Validation). The screen holds
// one `AddDraft` and changes it only through these functions, so the rules
// (the account follows the line, a manual counts-for stays, a line that
// doesn't fit the type goes) are tested here without a browser.
import {
  ACCOUNTS_COPY,
  type Account,
  addMonths,
  addStartDate,
  beforeStartNote,
  budgetMonthOf,
  type Cents,
  checkTransactionRules,
  countsForMonth,
  countsForRange,
  DESCRIPTION_MAX,
  EXPENSE_NAME_MAX,
  formatMoney,
  type Id,
  type IsoDate,
  isLate,
  type LikelyMode,
  type Line,
  type MonthKey,
  type MonthStartRule,
  type PendingTransfer,
  type PotPaymentLine,
  type PotWithBalance,
  potAvailable,
  potPaymentLine,
  type RefundStart,
  SCHEMA_MESSAGES,
  spendFromPot,
  TAG_MAX,
  type Transaction,
  type TransactionUpsert,
  tooLong,
  VALIDATION_MESSAGES,
  type WhatMemory,
} from "@pocket/shared";
import { rawCents, rawFromCents, readAddAmount } from "./amount";

/** The type switch's segments (_Dépense_, _Revenu_, _Virement_). */
export type AddType = "expense" | "income" | "transfer";

/** Everything Add reads besides the draft (loaded once when it opens). */
export type AddContext = {
  today: IsoDate;
  rules: MonthStartRule[];
  /** Active and archived lines (an edit may point at an archived one). */
  lines: Line[];
  accounts: Account[];
  /** With their balance and owed back (`listPots`): what each can still cover. */
  pots: PotWithBalance[];
  /**
   * The pending transfers as stored (`GET transfers/pending` leaves the done
   * ones out; edit mode needs them: a done repay locks the pot).
   */
  pendingTransfers?: PendingTransfer[];
  /** Settings' _Compte par défaut_. */
  defaultAccountId: Id | null;
  /**
   * Edit mode: the month the transaction counts for now. Add keeps offering
   * it even when it is neither the date's month nor the next (income
   * validated late: dated 7 December, counts for November).
   */
  storedCountsFor?: MonthKey | null;
  /**
   * An edit: _Compte pour_ offers every month (patterns § Counts-for
   * suggestion: _any other month is set from the edit screen_).
   */
  anyMonth?: boolean;
};

export type AddDraft = {
  type: AddType;
  /** _Remboursement_: the expense switch (patterns § Switching type). */
  refund: boolean;
  /** The amount as typed, without grouping (`12,4`); empty: none yet. */
  amountText: string;
  date: IsoDate;
  lineId: Id | null;
  /** _Compte_, or _De_'s account in a transfer. */
  accountId: Id | null;
  /** Picked by hand: a line's default account no longer replaces it. */
  accountByHand: boolean;
  /** Transfer out of a pot (_De_ is a pot of `accountId`). */
  fromPotId: Id | null;
  /** _Vers_: an account, or a pot (then `toAccountId` is its account). */
  toAccountId: Id | null;
  toPotId: Id | null;
  description: string;
  /**
   * The operation's own name (empty: none): set by a row of _C’était
   * quoi ?_, with or without a line (quick add § Names everywhere).
   */
  name: string;
  /** Its emoji, one of `EXPENSE_EMOJIS`; null: none. */
  emoji: string | null;
  tags: string[];
  /** A counts-for month chosen by hand; null follows the rule. */
  countsFor: MonthKey | null;
  /** _Payé avec une poche…_ (expense only): the pot that covers it. */
  paidFromPotId: Id | null;
};

/** A side of a transfer: an account, or a pot. */
export type Side = { account: Id } | { pot: Id };

/** Add's query parameters (add.md § Routes). */
export type AddParams = {
  type?: AddType;
  lineId?: Id;
  /** `#from=`: the account it is on; a transfer's _De_. */
  from?: Id;
  /** `#pot=`: _Payer avec cette poche_ (Comptes), an expense paid from it. */
  pot?: Id;
  /** `?date=`: a past month's last day (Activité's empty month, a line). */
  date?: string;
};

/** Accounts that can pay or receive (loans are repaid through bills). */
export function usableAccounts(ctx: Pick<AddContext, "accounts">): Account[] {
  return ctx.accounts.filter((a) => a.archivedAt === null && a.kind !== "loan");
}

/** The line-picker mode of a draft. */
export function modeOf(draft: Pick<AddDraft, "type" | "refund">): LikelyMode {
  if (draft.type === "expense") return draft.refund ? "refund" : "expense";
  return draft.type;
}

/** Whether a line can be chosen in a mode (pocket-components § Line picker). */
export function lineFits(line: Line, mode: LikelyMode): boolean {
  switch (mode) {
    case "expense":
      return line.kind === "spending" || line.kind === "bill";
    case "refund":
      return line.kind === "spending";
    case "income":
      return line.kind === "income";
    case "transfer":
      return line.kind === "savings";
  }
}

const lineOf = (ctx: AddContext, id: Id | null) =>
  id === null ? undefined : ctx.lines.find((l) => l.id === id);

/** The global default account, or the first one that can pay. */
function globalDefault(ctx: AddContext): Id | null {
  const usable = usableAccounts(ctx);
  if (usable.some((a) => a.id === ctx.defaultAccountId)) {
    return ctx.defaultAccountId;
  }
  return usable[0]?.id ?? null;
}

/** A line's own default account, when it can pay; else the global default. */
function defaultAccountFor(ctx: AddContext, lineId: Id | null): Id | null {
  const own = lineOf(ctx, lineId)?.defaultAccountId ?? null;
  if (own && usableAccounts(ctx).some((a) => a.id === own)) return own;
  return globalDefault(ctx);
}

/**
 * A fresh Add: today, the defaults, what the query asks for. `refund`: as a
 * purchase's refund (_Rembourser_), everything it knows still to change.
 */
export function newDraft(
  ctx: AddContext,
  params: AddParams = {},
  refund: RefundStart | null = null,
): AddDraft {
  if (refund) {
    const draft = setRefund(newDraft(ctx), true, ctx);
    return {
      ...draft,
      amountText: rawFromCents(refund.amount),
      name: refund.name,
      emoji: refund.emoji,
      lineId: refund.lineId,
      accountId: refund.accountId ?? defaultAccountFor(ctx, refund.lineId),
      accountByHand: refund.accountId !== null,
    };
  }
  const type = params.type ?? "expense";
  const line = lineOf(ctx, params.lineId ?? null);
  const lineId =
    line &&
    line.archivedAt === null &&
    lineFits(line, modeOf({ type, refund: false }))
      ? line.id
      : null;
  const from =
    params.from && usableAccounts(ctx).some((a) => a.id === params.from)
      ? params.from
      : null;
  return {
    type,
    refund: false,
    amountText: "",
    date: addStartDate(params.date, ctx.today) ?? ctx.today,
    lineId,
    accountId: from ?? defaultAccountFor(ctx, lineId),
    accountByHand: from !== null,
    fromPotId: null,
    toAccountId: null,
    toPotId: null,
    description: "",
    name: "",
    emoji: null,
    tags: [],
    countsFor: null,
    paidFromPotId:
      type === "expense" &&
      params.pot &&
      potChoices(ctx).some((c) => c.pot.id === params.pot && !c.empty)
        ? params.pot
        : null,
  };
}

/** Keeps the line if it fits the new mode; the account follows. */
function refit(draft: AddDraft, ctx: AddContext): AddDraft {
  const line = lineOf(ctx, draft.lineId);
  const keep = line !== undefined && lineFits(line, modeOf(draft));
  const lineId = keep ? draft.lineId : null;
  return {
    ...draft,
    lineId,
    accountId: draft.accountByHand
      ? draft.accountId
      : defaultAccountFor(ctx, lineId),
  };
}

/** The type switch: keeps the amount and the date; resets a line that doesn't fit. */
export function setType(
  draft: AddDraft,
  type: AddType,
  ctx: AddContext,
): AddDraft {
  if (type === draft.type) return draft;
  return refit(
    {
      ...draft,
      type,
      refund: false,
      paidFromPotId: type === "expense" ? draft.paidFromPotId : null,
      fromPotId: type === "transfer" ? draft.fromPotId : null,
      toAccountId: type === "transfer" ? draft.toAccountId : null,
      toPotId: type === "transfer" ? draft.toPotId : null,
    },
    ctx,
  );
}

/** _Remboursement_ (expense only): refunds offer spending lines only. */
export function setRefund(
  draft: AddDraft,
  refund: boolean,
  ctx: AddContext,
): AddDraft {
  if (draft.type !== "expense") return draft;
  return refit(
    { ...draft, refund, paidFromPotId: refund ? null : draft.paidFromPotId },
    ctx,
  );
}

// ---- paying from a pot (patterns § Paid from a pot) ----

/** _Payé avec une poche…_ off; set: _Payé avec la poche Voyage_ (09-content § Add). */
export function potOptionLabel(potName: string | null): string {
  return potName === null
    ? "Payé avec une poche…"
    : `Payé avec la poche ${potName}`;
}

/** A pot in _Payé avec une poche…_'s menu. */
export type PotChoice = {
  pot: PotWithBalance;
  /** What it can still cover for this expense. */
  available: Cents;
  /** Nothing to cover: disabled with _La poche est vide_. */
  empty: boolean;
  /** _Voyage, 1 620,00 €_; empty: _Voyage, La poche est vide_. */
  label: string;
};

/** The live undone repay an expense already has (edit mode). */
function ownRepay(
  ctx: Pick<AddContext, "pendingTransfers">,
  original: Transaction | undefined,
): PendingTransfer | undefined {
  if (!original) return undefined;
  return ctx.pendingTransfers?.find(
    (p) =>
      p.kind === "potRepay" &&
      p.sourceTransactionId === original.id &&
      p.deletedAt === null,
  );
}

/**
 * The pots an expense can be paid from, in their stored order, with what
 * each can still cover: its balance minus what it owes back, this expense's
 * own repay left out in edit mode (as the server counts it). Archived pots
 * aren't offered, except the one an edit is already paid from.
 */
export function potChoices(
  ctx: Pick<AddContext, "pots" | "pendingTransfers">,
  original?: Transaction,
): PotChoice[] {
  const own = ownRepay(ctx, original);
  return ctx.pots
    .filter((p) => p.archivedAt === null || p.id === original?.paidFromPotId)
    .map((pot) => {
      const back =
        own && own.doneAt === null && own.fromPotId === pot.id ? own.amount : 0;
      const available = (potAvailable(pot) + back) as Cents;
      const empty = available <= 0;
      return {
        pot,
        available,
        empty,
        label: `${pot.name}, ${
          empty
            ? ACCOUNTS_COPY.potEmpty
            : formatMoney(available, { centsMode: "always" })
        }`,
      };
    });
}

/** _Payé avec une poche…_: a pot, or none. */
export function setPaidFromPot(draft: AddDraft, potId: Id | null): AddDraft {
  if (draft.type !== "expense" || draft.refund) return draft;
  return { ...draft, paidFromPotId: potId };
}

/**
 * Edit mode: once the expense's transfer is done, its pot can't change or be
 * cleared (409 on the server); the option shows, disabled.
 */
export function potLocked(
  ctx: Pick<AddContext, "pendingTransfers">,
  original?: Transaction,
): boolean {
  const own = ownRepay(ctx, original);
  return own !== undefined && own.doneAt !== null;
}

/**
 * The line under the amount with a pot chosen: _250 € à reprendre de la
 * poche Voyage_, or the shortfall sentence. Null with no pot or no amount,
 * and once the expense's own repay is done: the money has moved, nothing is
 * left to take back, and the server keeps the done repay whatever the amount
 * becomes (the budget sees min(amount, repay)).
 */
export function potLine(
  draft: AddDraft,
  ctx: Pick<AddContext, "pots" | "pendingTransfers">,
  opts: { original?: Transaction; prefill?: Cents | null } = {},
): PotPaymentLine | null {
  if (draft.paidFromPotId === null) return null;
  if (potLocked(ctx, opts.original)) return null;
  const choice = potChoices(ctx, opts.original).find(
    (c) => c.pot.id === draft.paidFromPotId,
  );
  if (!choice) return null;
  const amount = readAddAmount(
    draft.amountText === "" && opts.prefill
      ? rawFromCents(opts.prefill)
      : draft.amountText,
  );
  if (!("cents" in amount) || amount.cents <= 0) return null;
  return potPaymentLine(
    spendFromPot(choice.available, amount.cents),
    choice.pot.name,
    choice.available,
  );
}

/** A line chip or the picker; null for _Hors plan_. The account follows. */
export function selectLine(
  draft: AddDraft,
  lineId: Id | null,
  ctx: AddContext,
): AddDraft {
  return {
    ...draft,
    lineId,
    accountId:
      draft.accountByHand || draft.type === "transfer"
        ? draft.accountId
        : defaultAccountFor(ctx, lineId),
  };
}

/** _Compte_ picked by hand: a line no longer changes it. */
export function pickAccount(draft: AddDraft, accountId: Id): AddDraft {
  return { ...draft, accountId, accountByHand: true };
}

export function setAmountText(draft: AddDraft, amountText: string): AddDraft {
  return { ...draft, amountText };
}

/**
 * A new date. A month chosen by hand stays while the new date still offers
 * it; otherwise it goes and the rule decides, so the month shown is always
 * the month saved (patterns § Counts-for suggestion).
 */
export function setDate(
  draft: AddDraft,
  date: IsoDate,
  ctx: AddContext,
): AddDraft {
  const next = { ...draft, date };
  const offered = draft.countsFor
    ? offeredMonths(next, ctx).includes(draft.countsFor)
    : true;
  return offered ? next : { ...next, countsFor: null };
}

export function setDescription(draft: AddDraft, description: string): AddDraft {
  return { ...draft, description };
}

/** A name as typed, kept as is until saved (trimmed then); transfers save none. */
export function setName(draft: AddDraft, name: string): AddDraft {
  return { ...draft, name };
}

/** The emoji picker: one of `EXPENSE_EMOJIS`, or null for _Aucun émoji_. */
export function setEmoji(draft: AddDraft, emoji: string | null): AddDraft {
  return { ...draft, emoji };
}

/**
 * What a row of _C’était quoi ?_ answers (quick add § Screen 2): a
 * remembered name and its memory, a line, a new name (_Créer « … »_, with
 * the line _Ligne…_ picked, if any), or _Sans nom, hors plan_.
 */
export type WhatPick =
  | { kind: "name"; name: string; memory: WhatMemory }
  | { kind: "line"; lineId: Id; due: boolean; planned: Cents }
  | { kind: "create"; name: string; emoji: string | null; lineId: Id | null }
  | { kind: "none"; emoji?: string | null };

/**
 * A row's pick on the draft (the same contract as the phone's `applyWhat`).
 * A name brings its memory: its line, its emoji and its account (an account
 * gone or that can't pay gives the line's default, else the global one). A
 * bare line clears both. _Sans nom_ keeps only its own emoji. An account picked
 * by hand stays, and the date is never touched. A due line with no amount
 * typed takes its planned amount. Transfers carry no name: unchanged.
 */
export function applyWhat(
  draft: AddDraft,
  pick: WhatPick,
  ctx: AddContext,
): AddDraft {
  if (draft.type === "transfer") return draft;
  const account = (lineId: Id | null, remembered: Id | null = null) => {
    if (draft.accountByHand) return draft.accountId;
    if (remembered && usableAccounts(ctx).some((a) => a.id === remembered)) {
      return remembered;
    }
    return defaultAccountFor(ctx, lineId);
  };
  switch (pick.kind) {
    case "name":
      return {
        ...draft,
        name: pick.name.trim(),
        emoji: pick.memory.emoji,
        lineId: pick.memory.lineId,
        accountId: account(pick.memory.lineId, pick.memory.accountId),
      };
    case "line":
      return {
        ...draft,
        name: "",
        emoji: null,
        lineId: pick.lineId,
        accountId: account(pick.lineId),
        amountText:
          draft.amountText === "" && pick.due && pick.planned > 0
            ? rawFromCents(pick.planned)
            : draft.amountText,
      };
    case "create":
      return {
        ...draft,
        name: pick.name.trim().slice(0, EXPENSE_NAME_MAX).trim(),
        emoji: pick.emoji,
        lineId: pick.lineId,
        accountId: account(pick.lineId),
      };
    case "none":
      return {
        ...draft,
        name: "",
        emoji: pick.emoji ?? null,
        lineId: null,
        accountId: account(null),
      };
  }
}

export function setTags(draft: AddDraft, tags: string[]): AddDraft {
  return { ...draft, tags };
}

/** _Compte pour_ chosen by hand: it stays until changed by hand again. */
export function setCountsFor(draft: AddDraft, month: MonthKey): AddDraft {
  return { ...draft, countsFor: month };
}

/** What the counts-for rule suggests for the draft's line, account and date. */
function suggestedCountsFor(
  draft: Pick<AddDraft, "lineId" | "date" | "accountId">,
  ctx: AddContext,
): MonthKey {
  return countsForMonth(
    {
      lineId: draft.lineId,
      accountId: draft.accountId,
      date: draft.date,
      countsFor: null,
    } as Transaction,
    ctx.lines,
    ctx,
  );
}

/** The month the operation counts for: a manual choice, else the rule. */
export function countsForOf(draft: AddDraft, ctx: AddContext): MonthKey {
  return draft.countsFor ?? suggestedCountsFor(draft, ctx);
}

/** _Compte pour …_ shows when the month isn't the one the date falls in. */
export function countsForShown(draft: AddDraft, ctx: AddContext): boolean {
  return countsForOf(draft, ctx) !== budgetMonthOf(draft.date, ctx.rules);
}

/**
 * The date's month, the next, the one the rule suggests (the month before,
 * for an account that starts its months later than the budget) and an edit's
 * stored month, oldest first; in an edit, every other month too.
 */
function offeredMonths(draft: AddDraft, ctx: AddContext): MonthKey[] {
  if (ctx.anyMonth)
    return countsForRange({
      rules: ctx.rules,
      today: ctx.today,
      date: draft.date,
      suggested: suggestedCountsFor(draft, ctx),
      stored: ctx.storedCountsFor ?? null,
    });
  const own = budgetMonthOf(draft.date, ctx.rules);
  const months = new Set([
    own,
    addMonths(own, 1),
    suggestedCountsFor(draft, ctx),
  ]);
  if (ctx.storedCountsFor) months.add(ctx.storedCountsFor);
  return [...months].sort();
}

/**
 * The months Add offers for _Compte pour_: the date's, the next and the
 * suggested one, plus, in edit mode, the month the transaction counts for
 * now. The draft's month is always one of them.
 */
export function countsForChoices(draft: AddDraft, ctx: AddContext): MonthKey[] {
  const months = offeredMonths(draft, ctx);
  const current = countsForOf(draft, ctx);
  return months.includes(current) ? months : [...months, current].sort();
}

/** The savings line that a transfer into this pot settles, if any. */
export type SavingsLineFor = (potId: Id) => Id | null;

/** _De_: an account, or a pot (its account pays). */
export function setFrom(
  draft: AddDraft,
  side: Side,
  ctx: AddContext,
): AddDraft {
  if ("account" in side) {
    return {
      ...draft,
      accountId: side.account,
      fromPotId: null,
      accountByHand: true,
    };
  }
  const pot = ctx.pots.find((p) => p.id === side.pot);
  if (!pot) return draft;
  return {
    ...draft,
    accountId: pot.accountId,
    fromPotId: pot.id,
    accountByHand: true,
  };
}

/**
 * _Vers_: an account, or a pot. A pot fed by a savings line takes that line,
 * pre-selected, so the transfer settles it (add.md § Virement mode); pass
 * `savingsLine` to offer only a line not settled yet this month.
 */
export function setTo(
  draft: AddDraft,
  side: Side,
  ctx: AddContext,
  savingsLine?: SavingsLineFor,
): AddDraft {
  if ("account" in side) {
    return { ...draft, toAccountId: side.account, toPotId: null, lineId: null };
  }
  const pot = ctx.pots.find((p) => p.id === side.pot);
  if (!pot) return draft;
  const lineId = savingsLine
    ? savingsLine(pot.id)
    : (ctx.lines.find(
        (l) =>
          l.kind === "savings" && l.potId === pot.id && l.archivedAt === null,
      )?.id ?? null);
  return { ...draft, toAccountId: pot.accountId, toPotId: pot.id, lineId };
}

/** The draft's _De_ / _Vers_ as a side, for the selects. */
export function fromSide(draft: AddDraft): Side | null {
  if (draft.fromPotId) return { pot: draft.fromPotId };
  return draft.accountId ? { account: draft.accountId } : null;
}

export function toSide(draft: AddDraft): Side | null {
  if (draft.toPotId) return { pot: draft.toPotId };
  return draft.toAccountId ? { account: draft.toAccountId } : null;
}

/** _De_ and _Vers_ turned round (LG-28); as it was while _Vers_ is empty. */
export function turnSides(
  draft: AddDraft,
  ctx: AddContext,
  savingsLine?: SavingsLineFor,
): AddDraft {
  const from = fromSide(draft);
  const to = toSide(draft);
  return from && to
    ? setTo(setFrom(draft, to, ctx), from, ctx, savingsLine)
    : draft;
}

/** The fields Add can show an error on, in the form's order. */
export type AddField =
  | "amount"
  | "name"
  | "date"
  | "to"
  | "description"
  | "tags";
export type AddErrors = Partial<Record<AddField, string>>;

type Issue = { path?: PropertyKey[]; message?: string };

export type DraftResult =
  | { ok: true; body: TransactionUpsert }
  | { ok: false; errors: AddErrors };

/**
 * Checks the draft on save (patterns § Validation) and builds the PUT body.
 * `prefill` is the planned amount waiting in pencil: an empty amount saves
 * it. `original` (edit mode) keeps what Add doesn't edit: a before-Pocket
 * entry changes only its amount and line.
 */
export function validateDraft(
  draft: AddDraft,
  ctx: AddContext,
  opts: {
    prefill?: Cents | null;
    original?: Transaction;
    /**
     * The id of the pot payment's pending transfer, made once per form (a
     * retry names the same row); an edit keeps its stored repay's id.
     */
    pendingTransferId?: Id;
  } = {},
): DraftResult {
  const errors: AddErrors = {};
  const amount = readAddAmount(
    draft.amountText === "" && opts.prefill
      ? rawFromCents(opts.prefill)
      : draft.amountText,
  );
  if ("error" in amount) errors.amount = amount.error;

  const original = opts.original;
  if (original && editLimits(original, ctx)?.fields === "amountAndLine") {
    if ("error" in amount) return { ok: false, errors };
    return {
      ok: true,
      body: {
        ...bodyOf(original),
        amount: amount.cents,
        lineId: draft.lineId,
      },
    };
  }

  if (draft.date > ctx.today) errors.date = VALIDATION_MESSAGES.futureDate;
  const description = draft.description.trim();
  if (description.length > DESCRIPTION_MAX) {
    errors.description = tooLong(DESCRIPTION_MAX);
  }
  const name = draft.name.trim();
  if (name.length > EXPENSE_NAME_MAX) errors.name = tooLong(EXPENSE_NAME_MAX);
  if (draft.tags.some((t) => t.trim().length > TAG_MAX)) {
    errors.tags = tooLong(TAG_MAX);
  }

  const transfer = draft.type === "transfer";
  const type: TransactionUpsert["type"] = transfer
    ? "transfer"
    : draft.type === "income"
      ? "income"
      : draft.refund
        ? "refund"
        : "expense";
  // A name and an emoji belong to an expense, a refund or an income (quick
  // add § Data); transfers and adjustments carry neither.
  const named = type !== "transfer";
  const body = {
    type,
    amount: "cents" in amount ? amount.cents : 0,
    date: draft.date,
    countsFor: countsForOf(draft, ctx),
    accountId: (draft.accountId ?? "") as Id,
    potId: transfer ? draft.fromPotId : null,
    toAccountId: transfer ? draft.toAccountId : null,
    toPotId: transfer ? draft.toPotId : null,
    lineId: draft.lineId,
    description: description === "" ? null : description,
    name: named && name !== "" ? name : null,
    emoji: named ? draft.emoji : null,
    // A pot pays an expense on any account (Phase 4 Decisions).
    paidFromPotId: type === "expense" ? draft.paidFromPotId : null,
    tags: draft.tags.map((t) => t.trim()).filter((t) => t !== ""),
  } satisfies TransactionUpsert;
  const repayId =
    ownRepay(ctx, original)?.id ?? opts.pendingTransferId ?? undefined;
  const withRepay: TransactionUpsert =
    body.paidFromPotId !== null && repayId !== undefined
      ? { ...body, pendingTransferId: repayId }
      : body;

  if (transfer) {
    // The shared rule: destination missing or the same on both sides.
    const issues: Issue[] = [];
    checkTransactionRules(body, {
      addIssue: (issue: Issue) => issues.push(issue),
    } as unknown as Parameters<typeof checkTransactionRules>[1]);
    const to = issues.find((i) => i.path?.[0] === "toAccountId");
    if (to?.message) errors.to = to.message;
  }
  if (!body.accountId) errors.amount ??= SCHEMA_MESSAGES.invalidRequest;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, body: withRepay };
}

/** A stored transaction as an upsert body (what an edit starts from). */
export function bodyOf(tx: Transaction): TransactionUpsert {
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor: tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId: tx.lineId,
    description: tx.description,
    name: tx.name,
    emoji: tx.emoji,
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
  };
}

/** What edit mode allows (add.md § Edit mode); null: not edited in Add. */
export type EditLimits = {
  /** The segments offered: plain operations switch between expense and income. */
  types: AddType[];
  /**
   * Before-Pocket entries: only the amount and the line. Not one typed since
   * the first month's start for a date before it: its date is how it counts
   * again.
   */
  fields: "all" | "amountAndLine";
};

export function editLimits(
  tx: Transaction,
  ctx: Pick<AddContext, "rules" | "lines" | "accounts">,
): EditLimits | null {
  if (tx.type === "adjustment") return null;
  if (tx.beforePocket && isLate(tx.date, tx, ctx) !== true) {
    return {
      types: [tx.type === "income" ? "income" : "expense"],
      fields: "amountAndLine",
    };
  }
  if (tx.type === "transfer") return { types: ["transfer"], fields: "all" };
  return { types: ["expense", "income"], fields: "all" };
}

/**
 * Under the date, for one before the first month's start: the balances given
 * then hold it already (`beforeStartNote`). Null when the date doesn't decide
 * that: from the start on, or a row typed before it.
 */
export function beforeNote(
  draft: AddDraft,
  stored: Transaction | null,
  ctx: AddContext,
  transactions: Transaction[],
): string | null {
  return beforeStartNote(
    {
      date: draft.date,
      lineId: draft.lineId,
      countsFor: countsForOf(draft, ctx),
    },
    stored,
    { ...ctx, transactions },
  );
}

/** Edit mode's starting draft, from the stored transaction. */
export function draftFromTransaction(
  tx: Transaction,
  ctx: AddContext,
): AddDraft {
  const type: AddType =
    tx.type === "transfer"
      ? "transfer"
      : tx.type === "income"
        ? "income"
        : "expense";
  const base = {
    lineId: tx.lineId,
    accountId: tx.accountId,
    date: tx.date,
  };
  // A stored month that the rule would give anyway follows the rule; one
  // that differs was chosen by hand and stays (phase plan, Review focus 3).
  const suggested = suggestedCountsFor(base, ctx);
  return {
    type,
    refund: tx.type === "refund",
    amountText: rawFromCents(Math.abs(tx.amount)),
    date: tx.date,
    lineId: tx.lineId,
    accountId: tx.accountId,
    accountByHand: true,
    fromPotId: type === "transfer" ? tx.potId : null,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    description: tx.description ?? "",
    name: tx.name ?? "",
    emoji: tx.emoji,
    tags: [...tx.tags],
    countsFor:
      tx.countsFor !== null && tx.countsFor !== suggested ? tx.countsFor : null,
    paidFromPotId: tx.type === "expense" ? tx.paidFromPotId : null,
  };
}

/** The form has changes: a value differs from where it started (patterns § Rules). */
export function draftChanged(start: AddDraft, draft: AddDraft): boolean {
  const norm = (d: AddDraft) =>
    JSON.stringify({
      ...d,
      // 12,9 and 12,90 are the same amount.
      amountText: rawCents(d.amountText),
      accountByHand: undefined,
      description: d.description.trim(),
      name: d.name.trim(),
    });
  return norm(start) !== norm(draft);
}
