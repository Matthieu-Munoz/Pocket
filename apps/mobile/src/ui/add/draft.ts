// Add's draft (patterns.md § Adding an expense: Defaults, Switching type,
// Counts-for suggestion, Validation; add.md § Edit mode): what the person
// has entered, the rules that move it, and the body it saves as. Pure.
import {
  type Account,
  addDays,
  addMonths,
  addStartDate,
  budgetMonthOf,
  type Cents,
  countsForMonth,
  countsForRange,
  DESCRIPTION_MAX,
  ERROR_MESSAGES,
  EXPENSE_NAME_MAX,
  formatDayMonth,
  type Id,
  type IsoDate,
  isUndated,
  type Line,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  type Pot,
  type RefundStart,
  SCHEMA_MESSAGES,
  sharedPurchase,
  type Transaction,
  type TransactionUpsert,
  tooLong,
  VALIDATION_MESSAGES,
  type WhatMemory,
} from "@pocket/shared";
import { ADD_COPY } from "./copy";
import {
  type KeyOutcome,
  type KeypadKey,
  keypadCents,
  MAX_TRANSACTION_CENTS,
  pressKey,
} from "./keypad-input";

/** The type switch's segments (_Remboursement_ is a switch on the expense). */
export type AddType = "expense" | "income" | "transfer";

export type Draft = {
  type: AddType;
  /** Expense mode only: the expense in reverse (`refund`). */
  refund: boolean;
  /** The keypad's text (`12,4`), empty when nothing is typed. */
  amount: string;
  /** A planned amount shown in pencil until a key is pressed; saving confirms it. */
  prefill: Cents | null;
  lineId: Id | null;
  /** Expense and income: the account; transfer: _De_. */
  accountId: Id | null;
  /** The person picked the account: a line no longer moves it. */
  accountByHand: boolean;
  /** Expense only: paid with this pot (_Payé avec la poche Voyage_). */
  paidFromPotId: Id | null;
  /** Transfer: out of this pot (in `accountId`). */
  fromPotId: Id | null;
  /** Transfer: _Vers_. */
  toAccountId: Id | null;
  toPotId: Id | null;
  date: IsoDate;
  /** The person picked the date (even _Aujourd’hui_): a new day no longer moves it. */
  dateByHand: boolean;
  /** A month chosen by hand; null follows the counts-for rule. */
  countsFor: MonthKey | null;
  description: string;
  tags: string[];
  /**
   * The name (quick add § Names everywhere), as picked or typed; empty for
   * none. Saved trimmed on an expense, a refund or an income; null on a
   * transfer.
   */
  name: string;
  /** The name's emoji, one of `EXPENSE_EMOJIS`; null for none. */
  emoji: string | null;
};

export type DraftContext = {
  lines: Line[];
  accounts: Account[];
  pots: Pot[];
  rules: MonthStartRule[];
  /** Settings' _Compte par défaut_. */
  defaultAccountId: Id | null;
  /**
   * An edit: _Compte pour_ offers every month, the stored one with them
   * (patterns § Counts-for suggestion; LG-58).
   */
  edit?: { today: IsoDate; stored: MonthKey | null };
  /** What a purchase with no date waits for on that day; null once made (`undatedPlan`). */
  undatedPlan?: (line: Line, date: IsoDate) => Cents | null;
};

/** What the chip said about the line chosen: due, and its planned amount. */
export type LinePick = { due: boolean; planned: Cents };

function lineById(ctx: DraftContext, id: Id | null): Line | undefined {
  return id === null ? undefined : ctx.lines.find((l) => l.id === id);
}

/** Whether a line can carry an operation of this type. */
export function lineFits(line: Line, type: AddType): boolean {
  switch (type) {
    case "expense":
      return line.kind === "spending" || line.kind === "bill";
    case "income":
      return line.kind === "income";
    case "transfer":
      return line.kind === "savings";
  }
}

/**
 * The account an operation goes on by default: the first of `wanted` that is
 * open and not a loan, else the first open non-loan account (plan order).
 * Null only when there is none at all (setup creates one).
 */
export function usableAccount(
  ctx: DraftContext,
  ...wanted: (Id | null | undefined)[]
): Id | null {
  const open = ctx.accounts
    .filter((a) => a.archivedAt === null && a.kind !== "loan")
    .sort((a, b) => a.sortOrder - b.sortOrder);
  for (const id of wanted) {
    if (id && open.some((a) => a.id === id)) return id;
  }
  // Before the local data loads there are no accounts: keep the setting.
  if (ctx.accounts.length === 0) return ctx.defaultAccountId;
  return open[0]?.id ?? null;
}

/**
 * Add with nothing to save on (R8): the data loaded and no open account that
 * takes operations, which is the phone before setup (setup creates the
 * accounts). Every save would be refused, so Add leaves for Home, whose
 * before-setup state has no Add button and offers setup (home.md § States).
 */
export function addNeedsSetup(
  data: { accounts: readonly Account[] } | null,
): boolean {
  if (data === null) return false;
  return !data.accounts.some((a) => a.archivedAt === null && a.kind !== "loan");
}

function followLine(
  draft: Draft,
  ctx: DraftContext,
  line: Line | undefined,
): Id | null {
  if (draft.accountByHand || draft.type === "transfer") return draft.accountId;
  return usableAccount(ctx, line?.defaultAccountId, ctx.defaultAccountId);
}

/** A fresh Add (query parameters as on the web: `type`, `from`, `line`, `refund`). */
export function newDraft(i: {
  today: IsoDate;
  ctx: DraftContext;
  type?: AddType;
  /** `from`: the account; a transfer's _De_. */
  from?: Id | null;
  lineId?: Id | null;
  /** `pot`: _Payer avec cette poche_ (an expense paid from this pot). */
  pot?: Id | null;
  /** `refund`: _Rembourser_, what the purchase gives its refund (LG-57). */
  refund?: RefundStart | null;
  /** `date`: the day it is on, a past month's last. */
  date?: string | null;
}): Draft {
  const type = i.refund ? "expense" : (i.type ?? "expense");
  const pot =
    type === "expense" && i.pot && !i.refund
      ? i.ctx.pots.find((p) => p.id === i.pot && p.archivedAt === null)
      : undefined;
  const on = addStartDate(i.date, i.today);
  const base: Draft = {
    type,
    refund: false,
    amount: "",
    prefill: null,
    lineId: null,
    accountId: usableAccount(i.ctx, i.ctx.defaultAccountId),
    accountByHand: false,
    paidFromPotId: pot?.id ?? null,
    fromPotId: null,
    toAccountId: null,
    toPotId: null,
    date: on ?? i.today,
    dateByHand: on !== null,
    countsFor: null,
    description: "",
    tags: [],
    name: "",
    emoji: null,
  };
  if (i.refund) {
    const { amount, name, emoji, lineId, accountId } = i.refund;
    return {
      ...base,
      refund: true,
      amount: amountText(amount),
      name,
      emoji,
      lineId,
      // The money comes back where it left from.
      accountId: accountId ?? base.accountId,
      accountByHand: accountId !== null,
    };
  }
  if (type === "transfer" && i.from) base.accountId = i.from;
  // Opened from an account (AC-45): a line no longer moves it.
  else if (i.from && usableAccount(i.ctx, i.from) === i.from) {
    base.accountId = i.from;
    base.accountByHand = true;
  }
  const line = lineById(i.ctx, i.lineId ?? null);
  if (line && lineFits(line, type)) {
    return {
      ...base,
      lineId: line.id,
      accountId: followLine(base, i.ctx, line),
    };
  }
  return base;
}

/** Keeps the amount and the date; a line that doesn't fit the new type goes. */
export function setType(draft: Draft, type: AddType, ctx: DraftContext): Draft {
  if (type === draft.type) return draft;
  const line = lineById(ctx, draft.lineId);
  const keep = line !== undefined && lineFits(line, type);
  const next: Draft = {
    ...draft,
    type,
    refund: type === "expense" ? draft.refund : false,
    lineId: keep ? draft.lineId : null,
    prefill: keep ? draft.prefill : null,
    toAccountId: type === "transfer" ? draft.toAccountId : null,
    toPotId: type === "transfer" ? draft.toPotId : null,
    fromPotId: type === "transfer" ? draft.fromPotId : null,
    paidFromPotId: type === "expense" ? draft.paidFromPotId : null,
  };
  return {
    ...next,
    accountId: followLine(next, ctx, keep ? line : undefined),
  };
}

/**
 * A refund is money back: it isn't paid from a pot, and it goes on an
 * everyday line or none (patterns § Refund), so a bill's is left.
 */
export function setRefund(
  draft: Draft,
  on: boolean,
  ctx: Pick<DraftContext, "lines">,
): Draft {
  if (draft.type !== "expense") return draft;
  const line = ctx.lines.find((l) => l.id === draft.lineId);
  const leaves = on && line !== undefined && line.kind !== "spending";
  return {
    ...draft,
    refund: on,
    lineId: leaves ? null : draft.lineId,
    prefill: leaves ? null : draft.prefill,
    paidFromPotId: on ? null : draft.paidFromPotId,
  };
}

/** _Payé avec une poche…_: an expense's pot, or null to pay from the account alone. */
export function setPot(draft: Draft, potId: Id | null): Draft {
  if (draft.type !== "expense" || (draft.refund && potId !== null))
    return draft;
  return { ...draft, paidFromPotId: potId };
}

/**
 * Selects a line (null: _Hors plan_). The account follows the line unless
 * picked by hand; a due or income line with no amount typed prefills its
 * planned amount in pencil, and so does a purchase with no date not made yet.
 */
export function selectLine(
  draft: Draft,
  lineId: Id | null,
  ctx: DraftContext,
  pick: LinePick,
): Draft {
  const line = lineById(ctx, lineId);
  let prefill: Cents | null = null;
  if (line && draft.amount === "") {
    if (isUndated(line) && ctx.undatedPlan)
      prefill = draft.refund ? null : ctx.undatedPlan(line, draft.date);
    else if (pick.due || draft.type === "income") prefill = pick.planned;
  }
  return {
    ...draft,
    lineId: line ? line.id : null,
    prefill,
    accountId: followLine(draft, ctx, line),
  };
}

export function setAccount(draft: Draft, accountId: Id): Draft {
  return { ...draft, accountId, accountByHand: true };
}

/** A transfer's end: _De_ (`from`) or _Vers_ (`to`), an account or a pot in it. */
export function setTransferEnd(
  draft: Draft,
  end: "from" | "to",
  value: { accountId: Id; potId: Id | null },
): Draft {
  return end === "from"
    ? {
        ...draft,
        accountId: value.accountId,
        fromPotId: value.potId,
        accountByHand: true,
      }
    : { ...draft, toAccountId: value.accountId, toPotId: value.potId };
}

/** _De_ and _Vers_ turned round (LG-28); as it was while an end is empty. */
export function turnTransferEnds(draft: Draft): Draft {
  const { accountId, fromPotId, toAccountId, toPotId } = draft;
  if (!accountId || !toAccountId) return draft;
  const from = setTransferEnd({ ...draft, lineId: null }, "from", {
    accountId: toAccountId,
    potId: toPotId,
  });
  return setTransferEnd(from, "to", { accountId, potId: fromPotId });
}

/**
 * A future date is refused (_La date ne peut pas être dans le futur_). A
 * _Compte pour_ picked by hand that the new date no longer offers goes back
 * to the suggestion (`ctx` given).
 */
export function setDate(
  draft: Draft,
  date: IsoDate,
  today: IsoDate,
  ctx?: DraftContext,
): { draft: Draft; error: string | null } {
  if (date > today) return { draft, error: VALIDATION_MESSAGES.futureDate };
  const next = { ...draft, date };
  if (
    ctx &&
    next.countsFor !== null &&
    !countsForChoices(next, ctx).includes(next.countsFor)
  )
    next.countsFor = null;
  return { draft: next, error: null };
}

/** The date sheet: a date the person picked, kept on a new day (`withSaveDay`). */
export function pickDate(
  draft: Draft,
  date: IsoDate,
  today: IsoDate,
  ctx?: DraftContext,
): { draft: Draft; error: string | null } {
  const result = setDate(draft, date, today, ctx);
  return result.error
    ? result
    : { ...result, draft: { ...result.draft, dateByHand: true } };
}

/**
 * Add last read today as `opened`; a draft still on that default date
 * follows the day (`today`), at save and when the app comes back to the
 * foreground or the screen gets focus: _Aujourd’hui_ opened at 23:59 and
 * saved at 00:01 is the new day. A date the person picked stays, even
 * _Aujourd’hui_ (`dateByHand`).
 */
export function withSaveDay(
  draft: Draft,
  opened: IsoDate,
  today: IsoDate,
  ctx: DraftContext,
): Draft {
  if (draft.dateByHand || today === opened || draft.date !== opened)
    return draft;
  return setDate(draft, today, today, ctx).draft;
}

export function setCountsFor(draft: Draft, month: MonthKey): Draft {
  return { ...draft, countsFor: month };
}

export function setDescription(draft: Draft, description: string): Draft {
  return { ...draft, description };
}

export function setTags(draft: Draft, tags: string[]): Draft {
  return { ...draft, tags };
}

/**
 * A text shared to Pocket (SY-76): the one amount it names, unless it is more
 * than Add takes, and its words as the description, cut to what it holds.
 */
export function withShared(draft: Draft, text: string): Draft {
  const { amount, note } = sharedPurchase(text);
  const fits = amount !== null && amount <= MAX_TRANSACTION_CENTS;
  return {
    ...draft,
    amount: fits ? amountText(amount) : draft.amount,
    // An amount Add can't hold is still said.
    description: [...(fits ? note : note || text.trim())]
      .slice(0, DESCRIPTION_MAX)
      .join("")
      .trim(),
  };
}

/** A name as typed (kept as is until saved, trimmed then); transfers save none. */
export function setName(draft: Draft, name: string): Draft {
  return { ...draft, name };
}

/** The emoji sheet's pick; null is _Aucun émoji_. */
export function setEmoji(draft: Draft, emoji: string | null): Draft {
  return { ...draft, emoji };
}

/**
 * Whether this draft saves a name and an emoji: an expense, a refund or an
 * income (quick add § Types); a transfer never does.
 */
function carriesName(draft: Draft): boolean {
  return draft.type !== "transfer";
}

/** A keypad key on the draft: the first key replaces a pencil prefill. */
export function keyPress(
  draft: Draft,
  key: KeypadKey,
): { draft: Draft; outcome: KeyOutcome } {
  if (draft.prefill !== null && draft.amount === "") {
    const cleared = { ...draft, prefill: null };
    if (key === "back" || key === "clear")
      return { draft: cleared, outcome: "ok" };
    const r = pressKey("", key);
    return { draft: { ...cleared, amount: r.text }, outcome: r.outcome };
  }
  const r = pressKey(draft.amount, key);
  return { draft: { ...draft, amount: r.text }, outcome: r.outcome };
}

/** What saving would record: the typed amount, else the prefill. */
export function draftCents(draft: Draft): Cents | null {
  return draft.amount === "" ? draft.prefill : keypadCents(draft.amount);
}

function asTransaction(draft: Draft, countsFor: MonthKey | null): Transaction {
  return {
    id: "" as Id,
    createdAt: "",
    updatedAt: "",
    type: draft.type === "expense" && draft.refund ? "refund" : draft.type,
    amount: draftCents(draft) ?? 0,
    date: draft.date,
    countsFor,
    accountId: draft.accountId ?? ("" as Id),
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: draft.lineId,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
  } as Transaction;
}

/**
 * The rules, or months starting on the 1st while setup hasn't set a start
 * day (and before the local data has loaded): Add opens either way.
 */
export function monthRules(
  rules: MonthStartRule[],
  today: IsoDate,
): MonthStartRule[] {
  return rules.length > 0
    ? rules
    : [{ fromMonth: monthOf(today), startDay: 1 }];
}

/** The month it counts for: the hand-picked one, else the counts-for rule. */
export function effectiveCountsFor(draft: Draft, ctx: DraftContext): MonthKey {
  return countsForMonth(asTransaction(draft, draft.countsFor), ctx.lines, ctx);
}

/** _Compte pour décembre_ shows only when the month isn't the date's own. */
export function showCountsForChip(draft: Draft, ctx: DraftContext): boolean {
  return (
    effectiveCountsFor(draft, ctx) !== budgetMonthOf(draft.date, ctx.rules)
  );
}

/**
 * The months Add offers: the date's own, the next one and the suggested one
 * (the month before, for an account that starts its months later than the
 * budget), oldest first; an edit, any month (`ctx.edit`).
 */
export function countsForChoices(draft: Draft, ctx: DraftContext): MonthKey[] {
  const own = budgetMonthOf(draft.date, ctx.rules);
  const suggested = effectiveCountsFor({ ...draft, countsFor: null }, ctx);
  if (ctx.edit)
    return countsForRange({
      rules: ctx.rules,
      today: ctx.edit.today,
      date: draft.date,
      suggested,
      stored: draft.countsFor ?? ctx.edit.stored,
    });
  return [...new Set([own, addMonths(own, 1), suggested])].sort();
}

/** The date chip: _Aujourd’hui_, _Hier_, else _8 déc._; spoken lowercase. */
export function dateChoice(
  date: IsoDate,
  today: IsoDate,
): { label: string; spoken: string } {
  if (date === today) return { label: ADD_COPY.today, spoken: "aujourd’hui" };
  if (date === addDays(today, -1))
    return { label: ADD_COPY.yesterday, spoken: "hier" };
  const label = formatDayMonth(date);
  return { label, spoken: label };
}

/**
 * Where a save goes: a new operation (`id: null`, a new id), or the
 * original's id. An edit whose original disappeared while Add was open
 * (deleted here or on the web) is refused with _Cet élément n’existe plus_
 * rather than saved as a new transaction.
 */
export function editTarget(
  editId: Id | undefined,
  original: Transaction | undefined,
): { ok: true; id: Id | null } | { ok: false; message: string } {
  if (editId === undefined) return { ok: true, id: null };
  if (!original || original.deletedAt !== null)
    return { ok: false, message: ERROR_MESSAGES.not_found };
  return { ok: true, id: original.id };
}

export type SaveResult =
  | { ok: true; body: TransactionUpsert }
  | {
      ok: false;
      field: "amount" | "to" | "account" | "type" | "name";
      message: string;
    };

/**
 * The body Add sends, or the first thing to fix. `original` is the
 * transaction being edited: what Add can't change stays as stored (a
 * before-Pocket entry changes only its amount and line, R29). An original
 * Add can't edit (an adjustment) is refused: never saved as another type.
 */
export function buildSave(
  draft: Draft,
  ctx: DraftContext,
  original?: Transaction,
): SaveResult {
  if (original && !canEditInAdd(original))
    return {
      ok: false,
      field: "type",
      message: SCHEMA_MESSAGES.invalidRequest,
    };
  const cents = draftCents(draft);
  const error = checkedAmountError(cents);
  if (error || cents === null)
    return {
      ok: false,
      field: "amount",
      message: error ?? SCHEMA_MESSAGES.amountMissing,
    };
  if (original?.beforePocket) {
    return {
      ok: true,
      body: {
        type: original.type,
        amount: cents,
        date: original.date,
        countsFor: original.countsFor,
        accountId: original.accountId,
        potId: original.potId,
        toAccountId: original.toAccountId,
        toPotId: original.toPotId,
        lineId: draft.lineId,
        description: original.description,
        name: original.name,
        emoji: original.emoji,
        paidFromPotId: original.paidFromPotId,
        tags: original.tags,
      },
    };
  }
  if (draft.accountId === null)
    return {
      ok: false,
      field: "account",
      message: SCHEMA_MESSAGES.invalidRequest,
    };
  const transfer = draft.type === "transfer";
  if (transfer) {
    if (draft.toAccountId === null)
      return {
        ok: false,
        field: "to",
        message: SCHEMA_MESSAGES.transferWithoutDestination,
      };
    if (
      draft.toAccountId === draft.accountId &&
      draft.toPotId === draft.fromPotId
    )
      return {
        ok: false,
        field: "to",
        message: SCHEMA_MESSAGES.transferSameAccount,
      };
  }
  const name = carriesName(draft) ? draft.name.trim() : "";
  if (name.length > EXPENSE_NAME_MAX)
    return { ok: false, field: "name", message: tooLong(EXPENSE_NAME_MAX) };
  const description = draft.description.trim();
  return {
    ok: true,
    body: {
      type: draft.type === "expense" && draft.refund ? "refund" : draft.type,
      amount: cents,
      date: draft.date,
      countsFor: effectiveCountsFor(draft, ctx),
      accountId: draft.accountId,
      potId: transfer ? draft.fromPotId : null,
      toAccountId: transfer ? draft.toAccountId : null,
      toPotId: transfer ? draft.toPotId : null,
      lineId: draft.lineId,
      description: description === "" ? null : description,
      name: name === "" ? null : name,
      emoji: carriesName(draft) ? draft.emoji : null,
      paidFromPotId:
        draft.type === "expense" && !draft.refund ? draft.paidFromPotId : null,
      tags: draft.tags,
    },
  };
}

/** Typing then erasing back is no change; a pencil prefill isn't one either. */
export function isDirty(draft: Draft, start: Draft): boolean {
  return (
    draft.type !== start.type ||
    draft.refund !== start.refund ||
    keypadCents(draft.amount) !== keypadCents(start.amount) ||
    draft.lineId !== start.lineId ||
    draft.accountId !== start.accountId ||
    draft.fromPotId !== start.fromPotId ||
    draft.paidFromPotId !== start.paidFromPotId ||
    draft.toAccountId !== start.toAccountId ||
    draft.toPotId !== start.toPotId ||
    draft.date !== start.date ||
    draft.countsFor !== start.countsFor ||
    draft.description.trim() !== start.description.trim() ||
    draft.tags.join("\n") !== start.tags.join("\n") ||
    draft.name.trim() !== start.name.trim() ||
    draft.emoji !== start.emoji
  );
}

/** `1240` → `12,40`, `1200` → `12`: the keypad text of a stored amount. */
function amountText(cents: Cents): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0
    ? String(euros)
    : `${euros},${String(rest).padStart(2, "0")}`;
}

/** Add in edit mode, pre-filled from the transaction (queued ones too). */
export function draftFromTransaction(
  tx: Transaction,
  ctx: DraftContext,
): Draft {
  const type: AddType =
    tx.type === "income"
      ? "income"
      : tx.type === "transfer"
        ? "transfer"
        : "expense";
  const automatic = countsForMonth({ ...tx, countsFor: null }, ctx.lines, ctx);
  return {
    type,
    refund: tx.type === "refund",
    amount: amountText(Math.abs(tx.amount)),
    prefill: null,
    lineId: tx.lineId,
    accountId: tx.accountId,
    accountByHand: true,
    paidFromPotId: tx.type === "expense" ? tx.paidFromPotId : null,
    fromPotId: tx.type === "transfer" ? tx.potId : null,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    date: tx.date,
    dateByHand: true,
    countsFor:
      tx.countsFor !== null && tx.countsFor !== automatic ? tx.countsFor : null,
    description: tx.description ?? "",
    tags: tx.tags,
    name: tx.name ?? "",
    emoji: tx.emoji,
  };
}

/**
 * The segments an edit may switch to: _Dépense_ and _Revenu_ (refund being
 * the expense's switch); a transfer or a before-Pocket entry keeps its type;
 * an adjustment isn't edited in Add (Correct balance).
 */
export function editTypes(tx: Transaction): AddType[] {
  if (tx.type === "adjustment") return [];
  if (tx.type === "transfer") return ["transfer"];
  if (tx.beforePocket) return [tx.type === "income" ? "income" : "expense"];
  return ["expense", "income"];
}

/**
 * Whether `/add?edit=<id>` can open on it: a transaction there is (queued
 * ones included) of a type Add edits. Adjustments open Correct balance from
 * the detail instead (add.md § Edit mode).
 */
export function canEditInAdd(tx: Transaction | undefined): boolean {
  return tx !== undefined && editTypes(tx).length > 0;
}

/** The screen's content description (_Nouvelle dépense_, _Modifier le revenu_…). */
export function addTitle(draft: Draft, editing: boolean): string {
  const key = draft.type === "expense" && draft.refund ? "refund" : draft.type;
  return editing ? ADD_COPY.editTitle[key] : ADD_COPY.title[key];
}

// Quick add (add.md § Screen 1, § Screen 2, § Edit mode): the amount, then
// _C’était quoi ?_, where a row is the answer.

/** Screen 1, the amount; screen 2, _C’était quoi ?_. */
export type Step = "amount" | "what";

/** A new operation opens on the amount; an edit and a refund of a purchase on screen 2. */
export function firstStep(i: { editing: boolean; refund?: boolean }): Step {
  return i.editing || i.refund ? "what" : "amount";
}

/**
 * Screen 1's tall key: _Suivant_ (`next`); _Enregistrer_ (`save`) when the
 * line (`?line=`) or the pot (`?pot=`) is already known, saving without
 * screen 2; in an edit ✓ (`done`), back to screen 2.
 */
export function tallKey(i: {
  editing: boolean;
  line: boolean;
  pot: boolean;
}): "next" | "save" | "done" {
  if (i.editing) return "done";
  return i.line || i.pot ? "save" : "next";
}

/** What keeps screen 1 from moving on: no amount, or zero (`REJECT`). */
export function amountError(draft: Draft): string | null {
  return checkedAmountError(draftCents(draft));
}

function checkedAmountError(cents: Cents | null) {
  if (cents === null) return SCHEMA_MESSAGES.amountMissing;
  if (cents > MAX_TRANSACTION_CENTS) return SCHEMA_MESSAGES.amountTooLarge;
  if (cents <= 0) return SCHEMA_MESSAGES.amountNotPositive;
  return null;
}

/**
 * Whether leaving asks _Abandonner les modifications ?_: a new operation
 * only once something is typed, an amount, a note or a tag (a line chosen at
 * 0 € is nothing to lose); an edit on any change.
 */
export function closeAsks(
  draft: Draft,
  start: Draft,
  editing: boolean,
): boolean {
  if (editing) return isDirty(draft, start);
  return (
    // A sum not finished is worth nothing yet, and is typed all the same.
    draft.amount.includes("+") ||
    (keypadCents(draft.amount) ?? 0) !== (keypadCents(start.amount) ?? 0) ||
    draft.description.trim() !== start.description.trim() ||
    draft.tags.join("\n") !== start.tags.join("\n")
  );
}

/** A screen 2 row, as the draft takes it. */
export type WhatPick =
  /** A remembered name, with its latest use's choices. */
  | { kind: "name"; name: string; memory: WhatMemory }
  /** A line, bare. */
  | { kind: "line"; lineId: Id; due: boolean; planned: Cents }
  /** _Créer « … »_: a new name, its guessed (or picked) emoji, a line from _Ligne…_ or none. */
  | { kind: "create"; name: string; emoji: string | null; lineId: Id | null }
  /** _Sans nom, hors plan_. */
  | { kind: "none"; emoji?: string | null };

/**
 * The draft with a row's answer: its name, emoji and line, and the account
 * it brings (the memory's, else the line's default, else the default)
 * unless one was picked by hand. The date is never touched: a date picked
 * by hand stays. A transfer takes no row.
 */
export function applyWhat(
  draft: Draft,
  pick: WhatPick,
  ctx: DraftContext,
): Draft {
  if (draft.type === "transfer") return draft;
  switch (pick.kind) {
    case "line":
      return {
        ...selectLine(draft, pick.lineId, ctx, pick),
        name: "",
        emoji: null,
      };
    case "none":
      return {
        ...selectLine(draft, null, ctx, NO_PICK),
        name: "",
        emoji: pick.emoji ?? null,
      };
    case "create":
      return {
        ...selectLine(draft, pick.lineId, ctx, NO_PICK),
        name: pick.name.trim().slice(0, EXPENSE_NAME_MAX),
        emoji: pick.emoji,
      };
    case "name": {
      const lined = selectLine(draft, pick.memory.lineId, ctx, NO_PICK);
      const line = lineById(ctx, lined.lineId);
      return {
        ...lined,
        name: pick.name,
        emoji: pick.memory.emoji,
        accountId: draft.accountByHand
          ? draft.accountId
          : usableAccount(
              ctx,
              pick.memory.accountId,
              line?.defaultAccountId,
              ctx.defaultAccountId,
            ),
      };
    }
  }
}

/** A line chosen without its chip. */
export const NO_PICK: LinePick = { due: false, planned: 0 };
