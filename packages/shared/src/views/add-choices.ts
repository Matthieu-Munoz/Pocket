// What Add and the operation editor offer, the same on both apps (actions
// round, `ledger-add`; patterns § Pickers, § Refund; add.md): which menu
// items, their order and words and when one is there, the tags as they are
// typed, the months an edit can count for, a refund's start and a new
// line's. Pure; the apps draw them.
import type { Account } from "../domain/accounts";
import type { Group } from "../domain/groups";
import type { Line, LineKind } from "../domain/lines";
import { EXPENSE_NAME_MAX } from "../domain/messages";
import {
  type Cents,
  type Id,
  type IsoDate,
  isoDateSchema,
  type MonthKey,
  parseIsoDate,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import {
  addMonths,
  budgetMonthOf,
  type MonthStartRule,
} from "../engine/calendar";
import type { LikelyMode } from "../engine/logging";
import type { PlanContext } from "../engine/types";
import { whatSuggestions } from "../engine/what";
import { searchKey } from "../format/search";

const NNBSP = "\u202f";

/** A menu's item: what it does, and its words. */
export type Choice<K extends string> = { key: K; label: string };

// ---- C'était quoi ? (LG-14) ----

export type WhatRowAction = "line" | "emoji";

/**
 * What a hold, a right click or an accessibility action offers on a row of
 * _C’était quoi ?_. Only a row with a name has any: _Ligne…_ puts that name on
 * another line this time.
 */
export function whatRowActions(i: {
  named: boolean;
  /** There is a line to pick. */
  anyLine: boolean;
}): Choice<WhatRowAction>[] {
  if (!i.named) return [];
  return [
    ...(i.anyLine ? [{ key: "line" as const, label: "Ligne…" }] : []),
    { key: "emoji", label: "Changer l’émoji" },
  ];
}

// ---- Tags (LG-23) ----

/**
 * The tags offered under the field: nothing typed, the first of `all` (their
 * own order); typed, every tag holding it, those that start with it first.
 * Never one already chosen. Case and accents don't count.
 */
export function tagSuggestions(
  all: readonly string[],
  chosen: readonly string[],
  typed: string,
  limit: number,
): string[] {
  const query = searchKey(typed.trim());
  const taken = new Set(chosen.map((t) => searchKey(t.trim())));
  const left = all.filter((t) => !taken.has(searchKey(t)));
  if (query === "") return left.slice(0, limit);
  const starts = left.filter((t) => searchKey(t).startsWith(query));
  const holds = left.filter(
    (t) => !starts.includes(t) && searchKey(t).includes(query),
  );
  return [...starts, ...holds].slice(0, limit);
}

// ---- Compte pour, in an edit (LG-58) ----

/**
 * The months an edit can count for (patterns § Counts-for suggestion: _any
 * other month is set from the edit screen_): from the first budget month to
 * the one after this one or the date's, with the suggested and the stored
 * month always among them. Oldest first.
 */
export function countsForRange(i: {
  rules: MonthStartRule[];
  today: IsoDate;
  date: IsoDate;
  suggested: MonthKey;
  stored: MonthKey | null;
}): MonthKey[] {
  const own = budgetMonthOf(i.date, i.rules);
  const now = budgetMonthOf(i.today, i.rules);
  const first = i.rules
    .map((r) => r.fromMonth)
    .reduce((a, b) => (b < a ? b : a), now);
  const last = addMonths(own > now ? own : now, 1);
  const months = new Set<MonthKey>([own, addMonths(own, 1), i.suggested]);
  if (i.stored) months.add(i.stored);
  for (let m = first; m <= last; m = addMonths(m, 1)) months.add(m);
  return [...months].sort();
}

/** The months as a select's options, a closed one saying so. */
export function countsForMonths(
  months: readonly MonthKey[],
  closed: readonly MonthKey[],
  label: (month: MonthKey) => string,
): { value: MonthKey; label: string }[] {
  return months.map((m) => ({
    value: m,
    label: closed.includes(m) ? `${label(m)}, clôturé` : label(m),
  }));
}

// ---- The operation editor's menu (LG-57, LG-60) ----

export type EditorAction = "repeat" | "split" | "refund" | "line";

export type EditorActionInput = {
  tx: Transaction;
  /** Its line, archived or not; null outside the plan. */
  line: Line | null;
  /** Its account can still pay. */
  accountOpen: boolean;
  /** Its pot was paid back: the amount is settled. */
  potLocked: boolean;
  /** Another line can take a part of it. */
  otherLines: boolean;
  /** The editor shows _Ligne_ as a row (not the lines as buttons). */
  lineRow: boolean;
};

/** A purchase that can be paid back. */
export function canRefund(tx: Transaction): boolean {
  return tx.type === "expense" && tx.deletedAt === null;
}

/** The editor's ⋮, before _Supprimer_, which every operation has. */
export function editorActions(i: EditorActionInput): Choice<EditorAction>[] {
  const { tx, line } = i;
  const daily =
    tx.type === "expense" &&
    !tx.beforePocket &&
    (tx.lineId === null || line?.kind === "spending");
  const out: Choice<EditorAction>[] = [];
  if (daily && !line?.archivedAt && i.accountOpen)
    out.push({ key: "repeat", label: "Refaire aujourd’hui" });
  if (
    daily &&
    !i.potLocked &&
    tx.amount > 1 &&
    (tx.lineId !== null || i.otherLines)
  )
    out.push({ key: "split", label: "Séparer une partie" });
  if (canRefund(tx)) out.push({ key: "refund", label: "Rembourser" });
  if (tx.type === "expense" && !i.lineRow)
    out.push({ key: "line", label: "Changer de ligne" });
  return out;
}

// ---- Rembourser (LG-57) and Add's address (AC-45) ----

export type RefundStart = {
  amount: Cents;
  name: string;
  emoji: string | null;
  /** Refunds take everyday lines only: null for a bill or an archived one. */
  lineId: Id | null;
  /** Null when it can't take money any more: Add's default. */
  accountId: Id | null;
};

/** Add as this purchase's refund, dated today; null when there is none to refund. */
export function refundStart(
  tx: Transaction | null | undefined,
  ctx: { lines: readonly Line[]; accounts: readonly Account[] },
): RefundStart | null {
  if (!tx || !canRefund(tx)) return null;
  const line = ctx.lines.find((l) => l.id === tx.lineId);
  const account = ctx.accounts.find((a) => a.id === tx.accountId);
  const described =
    tx.description !== null && tx.description.length <= EXPENSE_NAME_MAX
      ? tx.description
      : "";
  return {
    amount: tx.amount,
    name: tx.name ?? described,
    emoji: tx.emoji,
    lineId:
      line && line.kind === "spending" && line.archivedAt === null
        ? line.id
        : null,
    accountId:
      account && account.archivedAt === null && account.kind !== "loan"
        ? account.id
        : null,
  };
}

/** What Add can open on. One at a time, but `type` and `from`. */
export type AddStart = {
  /** _Dépense_ when left out. */
  type?: "expense" | "income" | "transfer";
  /** The account it is on; a transfer's _De_. */
  from?: Id;
  line?: Id;
  /** Paid from this pot. */
  pot?: Id;
  /** _Rembourser_: the purchase paid back, by its id alone. */
  refund?: Id;
  /** The day it is on: a past month's last (LG-42, LG-45). Today when left out. */
  date?: IsoDate | null;
};

/** The day Add was asked to open on: never one to come, nor what isn't a day. */
export function addStartDate(
  raw: string | null | undefined,
  today: IsoDate,
): IsoDate | null {
  const day = isoDateSchema.safeParse(raw);
  return day.success && day.data < today ? day.data : null;
}

/** Add's address, the same path on both apps (`/add?type=income&from=…`). */
export function addPath(start: AddStart = {}): `/add${string}` {
  const query = (["type", "from", "line", "pot", "refund", "date"] as const)
    .flatMap((k) =>
      start[k] ? [`${k}=${encodeURIComponent(start[k] as string)}`] : [],
    )
    .join("&");
  return query ? `/add?${query}` : "/add";
}

// ---- A line made from the line sheet (LG-17, LG-60) ----

/** _Nouvelle ligne…_, or _Créer la ligne « Pressing »_ once something is typed. */
export function createLineLabel(query: string): string {
  const name = query.trim();
  return name === ""
    ? "Nouvelle ligne…"
    : `Créer la ligne «${NNBSP}${name}${NNBSP}»`;
}

const active = <T extends { archivedAt: string | null }>(rows: readonly T[]) =>
  rows.filter((r) => r.archivedAt === null);

/** Whether the sheet ends with it: a group can hold it and no line has that name. */
export function newLineOffer(i: {
  mode: LikelyMode;
  query: string;
  lines: readonly Line[];
  groups: readonly Group[];
}): boolean {
  if (i.mode === "transfer" || active(i.groups).length === 0) return false;
  const name = searchKey(i.query.trim());
  return (
    name === "" ||
    !active(i.lines).some(
      (l) => fitsMode(l.kind, i.mode) && searchKey(l.name) === name,
    )
  );
}

const fitsMode = (kind: LineKind, mode: LikelyMode) =>
  mode === "income"
    ? kind === "income"
    : mode === "refund"
      ? kind === "spending"
      : kind === "spending" || kind === "bill";

/** The first group in plan order that holds lines of that kind, else the first. */
export function newLineGroupId(
  kind: LineKind,
  groups: readonly Group[],
  lines: readonly Line[],
): Id | null {
  const open = active(groups).sort((a, b) => a.sortOrder - b.sortOrder);
  const holds = new Set(
    active(lines)
      .filter((l) => l.kind === kind)
      .map((l) => l.groupId),
  );
  return (open.find((g) => holds.has(g.id)) ?? open[0])?.id ?? null;
}

export type NewLineStart = {
  name: string;
  kind: "spending" | "income";
  groupId: Id | null;
  /** From the month the sheet is about, so the new line is in it. */
  startMonth: MonthKey;
  /** An income is dated: the operation's day. */
  dueDay: number | null;
};

/** The new line's form as it opens over the operation. */
export function newLineStart(i: {
  mode: Exclude<LikelyMode, "transfer">;
  name: string;
  date: IsoDate;
  month: MonthKey;
  groups: readonly Group[];
  lines: readonly Line[];
}): NewLineStart {
  const kind = i.mode === "income" ? "income" : "spending";
  return {
    name: i.name.trim(),
    kind,
    groupId: newLineGroupId(kind, i.groups, i.lines),
    startMonth: i.month,
    dueDay: kind === "income" ? parseIsoDate(i.date)[2] : null,
  };
}

/** _Pas encore acheté ? Prévois-le_: a purchase with no date, next month. */
export type PlanAheadStart = NewLineStart & { undated: true; amount: Cents };

/**
 * Add takes no day to come: what was typed becomes a line _Sans date fixe_
 * instead, once, in the month after the current one (its field can change it).
 */
export function planAheadStart(i: {
  name: string;
  amount: Cents;
  /** The current month. */
  month: MonthKey;
  groups: readonly Group[];
  lines: readonly Line[];
}): PlanAheadStart {
  return {
    name: i.name.trim(),
    kind: "spending",
    groupId: newLineGroupId("spending", i.groups, i.lines),
    startMonth: addMonths(i.month, 1),
    dueDay: null,
    undated: true,
    amount: i.amount,
  };
}

// ---- Nom, in the editor (LG-61) ----

/** Known names shown at most, under _Nom_. */
export const NAME_SUGGESTIONS = 4;

/**
 * The names already used that hold what is typed, best first as in _C’était
 * quoi ?_, so one shop keeps one spelling. The very spelling typed is no
 * suggestion; another case or accent of it is.
 */
export function nameSuggestions(i: {
  mode: LikelyMode;
  typed: string;
  today: IsoDate;
  month: MonthKey;
  ctx: PlanContext;
}): { name: string; emoji: string | null }[] {
  const typed = i.typed.trim();
  if (typed === "") return [];
  return whatSuggestions({
    mode: i.mode,
    month: i.month,
    today: i.today,
    ctx: i.ctx,
    query: typed,
  })
    .flatMap((s) =>
      s.kind === "name" && s.name !== typed
        ? [{ name: s.name, emoji: s.memory.emoji }]
        : [],
    )
    .slice(0, NAME_SUGGESTIONS);
}
