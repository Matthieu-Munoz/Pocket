// Add's form as pure data (add.md; patterns § Adding an expense, § Defaults,
// § Switching type, § Counts-for suggestion, § Validation). The screen holds
// one `AddDraft` and changes it only through these functions, so the rules
// (the account follows the line, a manual counts-for stays, a line that
// doesn't fit the type goes) are tested here without a browser.
import {
  type Account,
  addMonths,
  budgetMonthOf,
  type Cents,
  checkTransactionRules,
  countsForMonth,
  DESCRIPTION_MAX,
  type Id,
  type IsoDate,
  type LikelyMode,
  type Line,
  type MonthKey,
  type MonthStartRule,
  type Pot,
  SCHEMA_MESSAGES,
  TAG_MAX,
  type Transaction,
  type TransactionUpsert,
  tooLong,
  VALIDATION_MESSAGES,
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
  pots: Pot[];
  /** Settings' _Compte par défaut_. */
  defaultAccountId: Id | null;
  /**
   * Edit mode: the month the transaction counts for now. Add keeps offering
   * it even when it is neither the date's month nor the next (income
   * validated late: dated 7 December, counts for November).
   */
  storedCountsFor?: MonthKey | null;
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
  tags: string[];
  /** A counts-for month chosen by hand; null follows the rule. */
  countsFor: MonthKey | null;
};

/** A side of a transfer: an account, or a pot. */
export type Side = { account: Id } | { pot: Id };

/** Add's query parameters (add.md § Routes). */
export type AddParams = {
  type?: AddType;
  lineId?: Id;
  /** `?from=`: the transfer's _De_ account. */
  from?: Id;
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

/** A fresh Add: today, the defaults, what the query asks for. */
export function newDraft(ctx: AddContext, params: AddParams = {}): AddDraft {
  const type = params.type ?? "expense";
  const line = lineOf(ctx, params.lineId ?? null);
  const lineId =
    line &&
    line.archivedAt === null &&
    lineFits(line, modeOf({ type, refund: false }))
      ? line.id
      : null;
  const from =
    type === "transfer" &&
    params.from &&
    usableAccounts(ctx).some((a) => a.id === params.from)
      ? params.from
      : null;
  return {
    type,
    refund: false,
    amountText: "",
    date: ctx.today,
    lineId,
    accountId: from ?? defaultAccountFor(ctx, lineId),
    accountByHand: from !== null,
    fromPotId: null,
    toAccountId: null,
    toPotId: null,
    description: "",
    tags: [],
    countsFor: null,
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
  return refit({ ...draft, refund }, ctx);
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
    ? offeredMonths(date, ctx).includes(draft.countsFor)
    : true;
  return offered ? next : { ...next, countsFor: null };
}

export function setDescription(draft: AddDraft, description: string): AddDraft {
  return { ...draft, description };
}

export function setTags(draft: AddDraft, tags: string[]): AddDraft {
  return { ...draft, tags };
}

/** _Compte pour_ chosen by hand: it stays until changed by hand again. */
export function setCountsFor(draft: AddDraft, month: MonthKey): AddDraft {
  return { ...draft, countsFor: month };
}

/** What the counts-for rule suggests for the draft's line and date. */
function suggestedCountsFor(
  draft: Pick<AddDraft, "lineId" | "date">,
  ctx: AddContext,
): MonthKey {
  return countsForMonth(
    { lineId: draft.lineId, date: draft.date, countsFor: null } as Transaction,
    ctx.lines,
    ctx.rules,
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

/** The date's month, the next, and an edit's stored month, oldest first. */
function offeredMonths(date: IsoDate, ctx: AddContext): MonthKey[] {
  const own = budgetMonthOf(date, ctx.rules);
  const months = new Set([own, addMonths(own, 1)]);
  if (ctx.storedCountsFor) months.add(ctx.storedCountsFor);
  return [...months].sort();
}

/**
 * The months Add offers for _Compte pour_: the date's and the next (the
 * rule only ever suggests one of them), plus, in edit mode, the month the
 * transaction counts for now. The draft's month is always one of them.
 */
export function countsForChoices(draft: AddDraft, ctx: AddContext): MonthKey[] {
  const months = offeredMonths(draft.date, ctx);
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

/** The fields Add can show an error on, in the form's order. */
export type AddField = "amount" | "date" | "to" | "description" | "tags";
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
  opts: { prefill?: Cents | null; original?: Transaction } = {},
): DraftResult {
  const errors: AddErrors = {};
  const amount =
    draft.amountText === "" && opts.prefill
      ? { cents: opts.prefill }
      : readAddAmount(draft.amountText);
  if ("error" in amount) errors.amount = amount.error;

  const original = opts.original;
  if (original?.beforePocket) {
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
    // Add has no pot field: an edit keeps the original's pot while the
    // expense stays an expense on that pot's account.
    paidFromPotId:
      original?.paidFromPotId &&
      type === "expense" &&
      draft.accountId === original.accountId
        ? original.paidFromPotId
        : null,
    tags: draft.tags.map((t) => t.trim()).filter((t) => t !== ""),
  } satisfies TransactionUpsert;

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
  return { ok: true, body };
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
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
  };
}

/** What edit mode allows (add.md § Edit mode); null: not edited in Add. */
export type EditLimits = {
  /** The segments offered: plain operations switch between expense and income. */
  types: AddType[];
  /** Before-Pocket entries: only the amount and the line. */
  fields: "all" | "amountAndLine";
};

export function editLimits(tx: Transaction): EditLimits | null {
  if (tx.type === "adjustment") return null;
  if (tx.beforePocket) {
    return {
      types: [tx.type === "income" ? "income" : "expense"],
      fields: "amountAndLine",
    };
  }
  if (tx.type === "transfer") return { types: ["transfer"], fields: "all" };
  return { types: ["expense", "income"], fields: "all" };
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
    tags: [...tx.tags],
    countsFor:
      tx.countsFor !== null && tx.countsFor !== suggested ? tx.countsFor : null,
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
    });
  return norm(start) !== norm(draft);
}
