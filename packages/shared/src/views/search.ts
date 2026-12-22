// Activity's list and search over the local state, as the service
// `transactions.ts`'s `listTransactions` answers it: `month` alone lists the
// rows counting for that budget month; any filter switches to search over
// every month. Text matches fold accents and case as the server does
// (`searchKey`, the same map). Newest first; `cursor` + `limit` page through.
import { CONFLICT_MESSAGES } from "../api/errors";
import {
  TRANSACTIONS_PAGE_SIZE,
  type TransactionsListQuery,
  type TransactionsListResponse,
  transactionsListQuerySchema,
} from "../api/transactions";
import { ledgerCalendar } from "../commands/late-changes";
import { SCHEMA_MESSAGES } from "../domain/messages";
import {
  type Id,
  idSchema,
  isoDateSchema,
  type MonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { countedMonthOf } from "../engine/account-months";
import { monthName } from "../format/dates";
import { amountQuery, searchKey } from "../format/search";
import type { LocalState } from "../local/types";
import { transactionsOf } from "./rows";
import {
  check,
  conflict,
  invalid,
  isRefusal,
  type Refusal,
  rulesOf,
} from "./support";

export const MAX_LIST_LIMIT = 500;

/**
 * `searchKey`, remembered (Phase 7, F1): a search folds every row's
 * description and name again on each keystroke; the same few thousand
 * texts come back each time.
 */
const folded = new Map<string, string>();
function foldOnce(text: string): string {
  const known = folded.get(text);
  if (known !== undefined) return known;
  const key = searchKey(text);
  if (folded.size >= 20_000) folded.clear();
  folded.set(text, key);
  return key;
}

// ---- the cursor: base64url of `[date, createdAt (µs), id]`, as the server's ----

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function base64url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] as number;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += B64[(n >> 18) & 63];
    out += B64[(n >> 12) & 63];
    if (b !== undefined) out += B64[(n >> 6) & 63];
    if (c !== undefined) out += B64[n & 63];
  }
  return out;
}

function fromBase64url(text: string): Uint8Array | null {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

/** A stored createdAt (milliseconds) as the server's cursor writes it (microseconds). */
const exact = (createdAt: string) =>
  /\.\d{3}Z$/.test(createdAt) ? createdAt.replace(/Z$/, "000Z") : createdAt;

function encodeCursor(t: Transaction): string {
  return base64url(
    new TextEncoder().encode(
      JSON.stringify([t.date, exact(t.createdAt), t.id]),
    ),
  );
}

type Cursor = { date: string; createdAt: string; id: string };

function decodeCursor(cursor: string): Cursor | Refusal {
  const bad = invalid(SCHEMA_MESSAGES.invalidRequest);
  const bytes = fromBase64url(cursor);
  if (!bytes) return bad;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return bad;
  }
  if (!Array.isArray(parsed) || parsed.length !== 3) return bad;
  const [date, createdAt, id] = parsed as unknown[];
  if (
    !isoDateSchema.safeParse(date).success ||
    typeof createdAt !== "string" ||
    !isoDateSchema.safeParse(createdAt.slice(0, 10)).success ||
    Number.isNaN(Date.parse(createdAt)) ||
    !idSchema.safeParse(id).success
  ) {
    return bad;
  }
  return { date: date as string, createdAt, id: id as string };
}

/** `(date, createdAt, id) < cursor`, as the server's row comparison. */
function before(t: Transaction, c: Cursor): boolean {
  if (t.date !== c.date) return t.date < c.date;
  const at = exact(t.createdAt);
  if (at !== c.createdAt) return at < c.createdAt;
  return t.id < c.id;
}

/**
 * GET transactions, over the local state (`listTransactions`). `counted`
 * keeps the rows counting for that budget month (`countedMonthOf`), as a
 * month's figures do, whatever else the query filters on; `input.month`
 * alone lists a month, and any filter searches every month.
 */
export function searchTransactions(
  state: LocalState,
  input: TransactionsListQuery,
  counted: MonthKey | null = null,
): TransactionsListResponse | Refusal {
  const found = matchingRows(state, input, counted);
  if (isRefusal(found)) return found;
  const { rows, asked } = found;
  const limit = Math.min(
    Math.max(asked ?? TRANSACTIONS_PAGE_SIZE, 1),
    MAX_LIST_LIMIT,
  );
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    transactions: page,
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
  };
}

/**
 * Every row the query finds, newest first: the pages of
 * `searchTransactions` one after the other, in one pass (Phase 7, F1: the
 * search's full list was read 500 at a time, each page scanning every row
 * again). The query's `limit` and `cursor` are left out.
 */
export function searchAllTransactions(
  state: LocalState,
  input: TransactionsListQuery,
  counted: MonthKey | null = null,
): Transaction[] | Refusal {
  const { limit: _limit, cursor: _cursor, ...rest } = input;
  const found = matchingRows(state, rest, counted);
  return isRefusal(found) ? found : found.rows;
}

function matchingRows(
  state: LocalState,
  input: TransactionsListQuery,
  counted: MonthKey | null,
): { rows: Transaction[]; asked: number | undefined } | Refusal {
  const query = check(
    transactionsListQuerySchema,
    Object.fromEntries(
      Object.entries(input).map(([k, v]) => [
        k,
        typeof v === "boolean" ? String(v) : v,
      ]),
    ),
  );
  if (isRefusal(query)) return query;
  const rules = rulesOf(state);
  const searching =
    query.q !== undefined ||
    query.lineId !== undefined ||
    query.tagId !== undefined ||
    query.accountId !== undefined ||
    query.potId !== undefined ||
    query.type !== undefined ||
    query.min !== undefined ||
    query.max !== undefined ||
    query.unplanned === true ||
    query.from !== undefined ||
    query.to !== undefined;
  if (!searching && query.month && rules.length === 0) {
    return conflict(CONFLICT_MESSAGES.setupNotStarted);
  }
  const cursor = query.cursor === undefined ? null : decodeCursor(query.cursor);
  if (cursor && isRefusal(cursor)) return cursor;

  // Names a row can be found by, folded once.
  const fold = foldOnce;
  const lines = new Map(state.all("line").map((l) => [l.id, l]));
  const groups = new Map(state.all("group").map((g) => [g.id, fold(g.name)]));
  const accounts = new Map(
    state.all("account").map((a) => [a.id, fold(a.name)]),
  );
  const pots = new Map(state.all("pot").map((p) => [p.id, fold(p.name)]));
  const terms = searchTerms(query.q ?? "").map((text) => ({
    text,
    amount: amountQuery(text),
  }));
  const matches = (t: Transaction): boolean => {
    if (!terms.length) return true;
    const line = t.lineId ? lines.get(t.lineId) : undefined;
    const month = rules.length
      ? countedMonthOf(t, calendar)
      : (t.countsFor ?? t.date.slice(0, 7));
    const fields = [
      fold(t.name ?? ""),
      fold(t.description ?? ""),
      line && fold(line.name),
      line && groups.get(line.groupId),
      ...t.tags.map(fold),
      accounts.get(t.accountId),
      t.toAccountId && accounts.get(t.toAccountId),
      ...[t.potId, t.toPotId, t.paidFromPotId].map((id) => id && pots.get(id)),
      fold(monthName(Number(month.slice(5)), "long")),
      !line && (t.type === "expense" || t.type === "refund")
        ? "hors plan"
        : null,
      t.source === "automatic" ? "automatique" : null,
      t.beforePocket ? "avant pocket" : null,
      t.type === "transfer"
        ? "virement vers"
        : t.type === "adjustment"
          ? "ajustement de solde"
          : t.type === "refund"
            ? "remboursement"
            : t.type === "income"
              ? "revenu"
              : null,
    ];
    const abs = Math.abs(t.amount);
    return terms.every(
      ({ text, amount }) =>
        text === month.slice(0, 4) ||
        (amount && abs >= amount.min && abs <= amount.max) ||
        fields.some((field) => field?.includes(text)),
    );
  };
  const tagIdsOf = new Map(
    state
      .records("transaction")
      .flatMap((r) => (r.data ? [[r.id, r.data.tags] as const] : [])),
  );
  const inList = (list: readonly string[] | undefined, v: string | null) =>
    v !== null && list?.includes(v) === true;

  const calendar = ledgerCalendar(state, rules);
  const month = counted ?? (searching ? undefined : query.month);
  const rows = transactionsOf(state).filter((t) => {
    if (!query.deleted && t.deletedAt !== null) return false;
    if (month && countedMonthOf(t, calendar) !== month) return false;
    if (!matches(t)) return false;
    if (query.lineId !== undefined || query.unplanned) {
      const byLine = inList(query.lineId, t.lineId);
      const unplanned =
        query.unplanned === true &&
        t.lineId === null &&
        (t.type === "expense" || t.type === "refund");
      if (!byLine && !unplanned) return false;
    }
    if (query.tagId !== undefined) {
      const ids = tagIdsOf.get(t.id) ?? [];
      if (!ids.some((id) => query.tagId?.includes(id as Id))) return false;
    }
    if (query.accountId !== undefined || query.potId !== undefined) {
      const byAccount =
        inList(query.accountId, t.accountId) ||
        inList(query.accountId, t.toAccountId);
      const byPot =
        inList(query.potId, t.potId) ||
        inList(query.potId, t.toPotId) ||
        inList(query.potId, t.paidFromPotId);
      if (!byAccount && !byPot) return false;
    }
    if (query.type !== undefined) {
      const types = query.type.filter((v) => v !== "beforePocket");
      const byType = (types as string[]).includes(t.type);
      const byBefore = query.type.includes("beforePocket") && t.beforePocket;
      if (!byType && !byBefore) return false;
    }
    if (query.min !== undefined && Math.abs(t.amount) < query.min) return false;
    if (query.max !== undefined && Math.abs(t.amount) > query.max) return false;
    if (query.from !== undefined && t.date < query.from) return false;
    if (query.to !== undefined && t.date > query.to) return false;
    if (cursor && !before(t, cursor)) return false;
    return true;
  });

  return { rows, asked: query.limit };
}

// Keep French thousands groups together, even inside a mixed query.
// Other words may match different fields of the same operation.
function searchTerms(query: string) {
  // Capture an optional currency symbol with the complete value. Removing
  // it first could join "2 € 400" or split a group next to a year.
  const folded = foldOnce(query.trim());
  return (
    folded.match(
      /(?:€\s*)?[-−]?(?:\d{1,3}(?:[ .\u00a0\u202f,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?:\s*€)?(?=\s|$)|\S+/gu,
    ) ?? []
  ).map((term) =>
    // Keep a neighbouring year usable as a date term too.
    term.includes("€") && amountQuery(term)
      ? term.replace("€", "").trim()
      : term,
  );
}

/** Use the same tokens as the result set, including French thousands groups. */
export function activityAmountMatches(cents: number, query: string): boolean {
  const value = Math.abs(cents);
  return searchTerms(query).some((term) => {
    const range = amountQuery(term);
    return range !== null && value >= range.min && value <= range.max;
  });
}

// Hermes installations without Segmenter still need to keep combining
// accents, emoji modifiers, flags and joined emoji together.
let segmenter: Intl.Segmenter | undefined;
function* characters(text: string) {
  if (typeof Intl.Segmenter === "function") {
    segmenter ??= new Intl.Segmenter("fr", { granularity: "grapheme" });
    yield* segmenter.segment(text);
    return;
  }
  for (const token of text.matchAll(
    /\p{Regional_Indicator}{2}|[\s\S][\p{M}\p{Emoji_Modifier}]*(?:\u200d.[\p{M}\p{Emoji_Modifier}]*)*/gu,
  )) {
    yield { segment: token[0], index: token.index };
  }
}

/** Fold for matching, but keep the exact display text (including ligatures). */
export function activityHighlights(
  text: string,
  q: string,
): { text: string; match: boolean }[] {
  const words = searchTerms(q);
  if (!words.length || !text) return [{ text, match: false }];
  const offsets: number[] = [];
  let key = "";
  for (const token of characters(text)) {
    const folded = searchKey(token.segment);
    key += folded;
    for (let i = 0; i < folded.length; i++) offsets.push(token.index);
  }
  offsets.push(text.length);
  const hits = new Set<number>();
  for (const word of words) {
    for (
      let i = key.indexOf(word);
      i >= 0;
      i = key.indexOf(word, i + word.length)
    ) {
      for (let j = i; j < i + word.length; j++) hits.add(offsets[j] as number);
    }
  }
  const parts: { text: string; match: boolean }[] = [];
  let start = 0;
  for (const end of offsets) {
    if (
      end === start ||
      (end < text.length && hits.has(start) === hits.has(end))
    )
      continue;
    parts.push({ text: text.slice(start, end), match: hits.has(start) });
    start = end;
  }
  return parts;
}
