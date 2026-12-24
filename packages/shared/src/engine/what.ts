// Quick add's screen 2, "C'était quoi ?": the rows it suggests (remembered
// names and the mode's lines), a name's memory, and what is left on a line
// (docs/superpowers/specs/2026-12-10-quick-add-design.md § Ranking, § Screen
// 2, docs/design/screens/add.md). Both apps rank with it, so they can't
// disagree. Pure: no clock, no Intl, no I/O.
import type { Line } from "../domain/lines";
import {
  type Cents,
  diffDays,
  type Id,
  type IsoDate,
  type MonthKey,
} from "../domain/primitives";
import type { Transaction, TransactionType } from "../domain/transactions";
import { searchKey } from "../format/search";
import { type LikelyMode, likelyLines } from "./logging";
import { lineRoom } from "./month";
import { planFor } from "./schedule";
import type { LineProgress, PlanContext } from "./types";

/** What a remembered name brings to a save: its latest use's choices, still valid. */
export type WhatMemory = {
  /** The line, if it is still live and offered in this mode; else null (_Hors plan_). */
  lineId: Id | null;
  emoji: string | null;
  /** The account, if it is still open; else null (the default account). */
  accountId: Id | null;
};

export type WhatSuggestion =
  | {
      kind: "name";
      /** `searchKey` of the trimmed name: spellings that fold alike are one name. */
      key: string;
      /** The latest use's spelling, trimmed. */
      name: string;
      memory: WhatMemory;
      lastUsed: IsoDate;
    }
  | {
      kind: "line";
      line: Line;
      /** Due for one tap (an income or savings line; a bill only when searched). */
      due: boolean;
      /** `plannedAmount` for the month, as in `likelyLines`. */
      planned: Cents;
    };

export type WhatInput = {
  mode: LikelyMode;
  month: MonthKey;
  today: IsoDate;
  ctx: PlanContext;
  query: string;
};

/** Suggestions shown at most, before _Sans nom, hors plan_. */
export const WHAT_MAX = 8;

/** Days a name is remembered for: a use 0–180 days ago (today is 0). */
const WINDOW_DAYS = 180;
/** A use 0–30 days ago weighs `1 ÷ (1 + daysAgo ÷ 7)`; older ones a flat 0.05. */
const RECENT_DAYS = 30;

/**
 * lcm(7…37): every weight `7 ÷ (7 + daysAgo)` for 0–30 days ago, and 0.05
 * (1 ÷ 20), is a whole number of `1 ÷ DENOMINATOR`, so weights are summed
 * exactly as bigints and equal fractions tie whatever the rows' order.
 * `BigInt(…)`, not a literal: the web app compiles below ES2020.
 */
const DENOMINATOR = BigInt("5342931457063200");
const SEVEN = BigInt(7);
const ZERO = BigInt(0);
const OLD_USE = DENOMINATOR / BigInt(20);

/** The transaction types whose rows count in each mode. */
const MODE_TYPES: Record<LikelyMode, readonly TransactionType[]> = {
  expense: ["expense", "refund"],
  refund: ["expense", "refund"],
  income: ["income"],
  transfer: [],
};

type Ranked = {
  suggestion: WhatSuggestion;
  weight: bigint;
  /** The latest use's date; null for a line with no unnamed use in the window. */
  lastUsed: IsoDate | null;
  /** Plan order, lines only. */
  rank: number | null;
  /** `searchKey` of the title. */
  sortKey: string;
  /** A purchase with no date, already made. */
  made?: true;
  /** Due lines: their place in `likelyLines` (by due date, then plan order); else null. */
  dueOrder: number | null;
  /** Searching: the title is the query itself (folded), so it comes first. */
  exact: boolean;
};

/**
 * Screen 2's rows, best first.
 *
 * Candidates: every distinct name (`searchKey` of the trimmed name) on a live
 * row of the mode's types (expense and refund in `expense` and `refund`
 * modes, income in `income` mode, none in `transfer`) dated 0–180 days ago,
 * before-Pocket rows left out; and the mode's lines (`likelyLines`), due
 * bills only when the query matches them.
 *
 * Weight: each use 0–30 days ago `1 ÷ (1 + daysAgo ÷ 7)`, 31–180 days ago
 * 0.05. A line counts only its rows without a name, so "Carrefour · Courses"
 * and "Courses" don't count the same row twice.
 *
 * Order: searching, the name or line titled exactly as typed first; then due
 * lines (as in `likelyLines`), then the rest, a purchase with no date already
 * made after all of it: by weight, then the most recent use, then plan order between lines, then alphabetical. At most
 * `WHAT_MAX`, with or without a query. A query (trimmed, `searchKey`) keeps
 * the names and lines whose folded title contains it; a query of spaces is
 * no query.
 */
export const whatSuggestions = (input: WhatInput): WhatSuggestion[] =>
  rankedWhat(input).slice(0, WHAT_MAX);

/**
 * The lines still offered under _Créer « Pressing »_ (WB-59), in the order
 * they have with no search. Only for a name nothing matches: _cour_ is
 * _Courses_ being looked for, not a name for another line. Due bills are not
 * among them, as with no search.
 */
export const linesForNewName = (
  input: WhatInput,
): (WhatSuggestion & { kind: "line" })[] =>
  searchKey(input.query.trim()) === "" || rankedWhat(input).length > 0
    ? []
    : rankedWhat({ ...input, query: "" })
        .filter((s) => s.kind === "line")
        .slice(0, WHAT_MAX);

function rankedWhat(input: WhatInput): WhatSuggestion[] {
  const { mode, month, today, ctx } = input;
  const query = searchKey(input.query.trim());
  const types = MODE_TYPES[mode];

  const likely = likelyLines({ mode, month, today, ctx });
  const offered = new Set<string>(likely.map((l) => l.line.id));
  const planRank = new Map<string, number>(
    planFor(month, ctx).map((p, i) => [p.line.id, i]),
  );
  const openAccounts = new Set<string>(
    ctx.accounts.filter((a) => a.archivedAt === null).map((a) => a.id),
  );

  const names = new Map<string, { weight: bigint; latest: Transaction }>();
  const lineUse = new Map<string, { weight: bigint; lastUsed: IsoDate }>();
  for (const tx of ctx.transactions) {
    if (tx.deletedAt !== null || tx.beforePocket) continue;
    if (!types.includes(tx.type)) continue;
    const daysAgo = diffDays(tx.date, today);
    if (daysAgo < 0 || daysAgo > WINDOW_DAYS) continue;
    const weight =
      daysAgo <= RECENT_DAYS
        ? (DENOMINATOR / BigInt(7 + daysAgo)) * SEVEN
        : OLD_USE;
    const name = tx.name?.trim() ?? "";
    if (name !== "") {
      const key = searchKey(name);
      const seen = names.get(key);
      if (seen === undefined) names.set(key, { weight, latest: tx });
      else {
        seen.weight += weight;
        if (later(tx, seen.latest)) seen.latest = tx;
      }
    } else if (tx.lineId !== null) {
      const seen = lineUse.get(tx.lineId);
      if (seen === undefined)
        lineUse.set(tx.lineId, { weight, lastUsed: tx.date });
      else {
        seen.weight += weight;
        if (tx.date > seen.lastUsed) seen.lastUsed = tx.date;
      }
    }
  }

  const ranked: Ranked[] = [];
  for (const [key, { weight, latest }] of names) {
    if (query !== "" && !key.includes(query)) continue;
    const memoryLine =
      latest.paidFromPotId === null &&
      latest.lineId !== null &&
      offered.has(latest.lineId)
        ? latest.lineId
        : null;
    const memoryAccount =
      latest.paidFromPotId === null && openAccounts.has(latest.accountId)
        ? latest.accountId
        : null;
    ranked.push({
      suggestion: {
        kind: "name",
        key,
        name: (latest.name ?? "").trim(),
        memory: {
          lineId: memoryLine,
          emoji: latest.emoji ?? null,
          accountId: memoryAccount,
        },
        lastUsed: latest.date,
      },
      weight,
      lastUsed: latest.date,
      rank: null,
      sortKey: key,
      dueOrder: null,
      exact: query !== "" && key === query,
    });
  }
  for (const [i, { line, due, planned, made }] of likely.entries()) {
    const sortKey = searchKey(line.name);
    if (query === "") {
      if (due && line.kind === "bill") continue;
    } else if (!sortKey.includes(query)) continue;
    const use = lineUse.get(line.id);
    ranked.push({
      suggestion: { kind: "line", line, due, planned },
      weight: use?.weight ?? ZERO,
      lastUsed: use?.lastUsed ?? null,
      rank: planRank.get(line.id) ?? null,
      sortKey,
      dueOrder: due ? i : null,
      made,
      exact: query !== "" && sortKey === query,
    });
  }

  ranked.sort(compare);
  return ranked.map((r) => r.suggestion);
}

/** Whether `a` is a later use than `b`: by date, then saved time, then id. */
function later(a: Transaction, b: Transaction): boolean {
  if (a.date !== b.date) return a.date > b.date;
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt;
  return a.id > b.id;
}

function compare(a: Ranked, b: Ranked): number {
  if (a.exact !== b.exact) return a.exact ? -1 : 1;
  if (a.dueOrder !== b.dueOrder) {
    if (a.dueOrder === null) return 1;
    if (b.dueOrder === null) return -1;
    return a.dueOrder - b.dueOrder;
  }
  if (a.made !== b.made) return a.made ? 1 : -1;
  if (a.weight !== b.weight) return a.weight < b.weight ? 1 : -1;
  if (a.lastUsed !== b.lastUsed) {
    if (a.lastUsed === null) return 1;
    if (b.lastUsed === null) return -1;
    return a.lastUsed < b.lastUsed ? 1 : -1;
  }
  if (a.rank !== null && b.rank !== null && a.rank !== b.rank) {
    return a.rank - b.rank;
  }
  if (a.sortKey !== b.sortKey) return a.sortKey < b.sortKey ? -1 : 1;
  // Same folded title: the name before the line; two names never share a key.
  if (a.suggestion.kind !== b.suggestion.kind) {
    return a.suggestion.kind === "name" ? -1 : 1;
  }
  return 0;
}

/**
 * What is left on a spending line this period: this week's plan − spent for
 * a weekly line, else the month's (rollover carry included). Negative when
 * over (_−20 €_).
 */
export function lineLeft(progress: LineProgress): Cents {
  return lineRoom(progress.week ?? progress);
}
