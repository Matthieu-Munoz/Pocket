// Transactions: the only code that writes them (phase 2 plan, Architecture).
// `PUT transactions/:id`, `DELETE`, `restore` and `POST sync` all come here.
//
// - An upsert is idempotent by the client's id: the same body twice gives one
//   row and the same answer (a write that changes nothing is skipped, so even
//   `updatedAt` stays). An upsert on a soft-deleted row restores it with the
//   edit: the later write wins (patterns.md § Conflicts).
// - `countsFor` is stored resolved: `countsFor ?? budgetMonthOf(date)`
//   (plan, Decisions). Rows written before that (the seed) may hold null; a
//   month's transactions are those with `counts_for = m`, or null and the date
//   in the month's range.
// - A line deleted meanwhile: saved hors plan with note `lineGone`. A write
//   that touches a month with an open `month_closes` row (before or after the
//   edit) answers note `closedMonth`, and carries the closed month's late
//   change into today's month in the same database transaction
//   (`carryLateChanges`, Phase 5).
// - Tags go through `transaction_tags`; names are unique case-insensitively
//   and keep the first spelling used.
// - The writes take a handle or an open transaction (`DbOrTx`). Given a
//   transaction (POST sync), each write runs in a savepoint: a rejected one
//   rolls back alone and the caller's transaction goes on.
// - Paying from a pot (phase 4 plan, Decisions: what a pot payment writes):
//   this service is the only code that creates or moves a `potRepay`. An
//   expense with `paidFromPotId` gets one, in the same database transaction,
//   for what the pot can cover (`spendFromPot` over its available amount,
//   leaving out the expense's own repay); an empty pot covers nothing and the
//   expense is stored without the pot. So an expense has `paidFromPotId`
//   exactly when it has a live `potRepay`, done or not. Once that repay is
//   done the expense's pot can't change (409). Deleting the expense deletes
//   its undone repay with the same `deleted_at`; restoring it brings those
//   back, re-checked against what the pot has then.
// - Deleting a transfer that _C’est fait_ wrote reopens its pending transfer
//   (`doneAt` back to null); restoring it closes it again.
// - Locks, always in this order: the pots a write draws on (`for no key
//   update`, in id order), the transaction row, its pending transfers. Two
//   payments from one pot run one after the other, and no two writes wait on
//   each other in a circle.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  amountQuery,
  budgetMonthOf,
  budgetMonthRange,
  type Cents,
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  idSchema,
  isoDateSchema,
  type MonthKey,
  type MonthStartRule,
  newId,
  type PendingTransfer,
  potAvailable,
  potBalance,
  SCHEMA_MESSAGES,
  SEARCH_FOLD,
  spendFromPot,
  TRANSACTIONS_PAGE_SIZE,
  type Transaction,
  type TransactionNote,
  type TransactionResponse,
  type TransactionsListQuery,
  type TransactionsListResponse,
  type TransactionUpsert,
  transactionsListQuerySchema,
  transactionUpsertSchema,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import { z } from "zod";
import {
  conflict,
  type DbOrTx,
  invalid,
  isForeignKeyViolation,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { serverToday } from "@/server/today";
// close.ts reads transactions through months.ts; both use the other only inside functions.
import { carryLateChanges } from "./close";
import { logClosedMonthEdits, type MonthEdit } from "./closed-month-edits";
import { isUniqueViolation } from "./create-once";
import { requireRules } from "./settings";

const {
  transactions,
  transactionTags,
  tags,
  lines,
  monthCloses,
  pots,
  pendingTransfers,
  accounts,
  closedMonthEdits,
} = schema;

type Row = typeof transactions.$inferSelect;
export type PotRow = typeof pots.$inferSelect;
type SQL = ReturnType<typeof sql>;

/** `(a, b, c)` for an `in` clause. */
const list = (values: readonly unknown[]): SQL =>
  sql`(${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )})`;

/** The budget month a row counts for. */
export function countedMonth(
  row: Pick<Row, "countsFor" | "date">,
  rules: MonthStartRule[],
): MonthKey {
  return row.countsFor ?? budgetMonthOf(row.date, rules);
}

// ---- reading ----

/** Tag names per transaction, in name order. */
async function tagsOf(db: DbOrTx, ids: Id[]): Promise<Map<Id, string[]>> {
  const byId = new Map<Id, string[]>();
  if (ids.length === 0) return byId;
  const rows = await db
    .select({ id: transactionTags.transactionId, name: tags.name })
    .from(transactionTags)
    .innerJoin(tags, sql`${tags.id} = ${transactionTags.tagId}`)
    .where(sql`${transactionTags.transactionId} in ${list(ids)}`)
    .orderBy(sql`lower(${tags.name})`, tags.name);
  for (const { id, name } of rows) {
    const names = byId.get(id);
    if (names) names.push(name);
    else byId.set(id, [name]);
  }
  return byId;
}

async function withTags(db: DbOrTx, rows: Row[]): Promise<Transaction[]> {
  const names = await tagsOf(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, tags: names.get(r.id) ?? [] }));
}

/** The transaction, soft-deleted or not; null when it doesn't exist (or was purged). */
export async function getTransaction(
  db: DbOrTx,
  id: Id,
): Promise<Transaction | null> {
  const [row] = await db
    .select()
    .from(transactions)
    .where(sql`${transactions.id} = ${id}`);
  if (!row) return null;
  const [tx] = await withTags(db, [row]);
  return tx ?? null;
}

/** Rows counting for `m`: `counts_for = m`, or null and the date in its range. */
function inMonths(months: MonthKey[], rules: MonthStartRule[]): SQL {
  if (months.length === 0) return sql`false`;
  const ranges = months.map((m) => {
    const { start, end } = budgetMonthRange(m, rules);
    return sql`(${transactions.date} between ${start} and ${end})`;
  });
  return sql`(${transactions.countsFor} in ${list(months)} or (${transactions.countsFor} is null and (${sql.join(ranges, sql` or `)})))`;
}

/** Every transaction counting for one of `months`, soft-deleted ones included, newest first. */
export async function transactionsForMonths(
  db: DbOrTx,
  months: MonthKey[],
  rules: MonthStartRule[],
): Promise<Transaction[]> {
  if (months.length === 0) return [];
  const rows = await db
    .select()
    .from(transactions)
    .where(inMonths(months, rules))
    .orderBy(...NEWEST_FIRST);
  return withTags(db, rows);
}

/**
 * Every transaction dated `from` or later, soft-deleted ones included, newest
 * first: Add's suggestions look 180 days back (quick add § Ranking).
 */
export async function transactionsDatedSince(
  db: DbOrTx,
  from: IsoDate,
): Promise<Transaction[]> {
  const rows = await db
    .select()
    .from(transactions)
    .where(sql`${transactions.date} >= ${from}`)
    .orderBy(...NEWEST_FIRST);
  return withTags(db, rows);
}

/**
 * _Ajoutée après clôture_'s other half (Phase 6): the live transactions the
 * closed-month log says left `month` (`movedOut`), wherever they count now,
 * newest first.
 */
export async function transactionsMovedOutOf(
  db: DbOrTx,
  month: MonthKey,
): Promise<Transaction[]> {
  const rows = await db
    .select()
    .from(transactions)
    .where(
      sql`${transactions.deletedAt} is null and ${transactions.id} in (select ${closedMonthEdits.transactionId} from ${closedMonthEdits} where ${closedMonthEdits.month} = ${month} and ${closedMonthEdits.kind} = 'movedOut')`,
    )
    .orderBy(...NEWEST_FIRST);
  return withTags(db, rows);
}

/**
 * Every transaction dated from `from` to `to`, soft-deleted ones included,
 * newest first: the check-in's week and the next (Phase 6), whatever month
 * they count for.
 */
export async function transactionsDatedBetween(
  db: DbOrTx,
  from: IsoDate,
  to: IsoDate,
): Promise<Transaction[]> {
  const rows = await db
    .select()
    .from(transactions)
    .where(sql`${transactions.date} between ${from} and ${to}`)
    .orderBy(...NEWEST_FIRST);
  return withTags(db, rows);
}

/**
 * Every live row on a line with `instalment_count` set, from any month, newest
 * first: `instalmentProgress` counts the line's payments from its first month,
 * which may be older than the phone's 13 cached months (Outcome of wave 4a).
 */
export async function transactionsOnInstalmentLines(
  db: DbOrTx,
): Promise<Transaction[]> {
  const rows = await db
    .select()
    .from(transactions)
    .where(
      sql`${transactions.deletedAt} is null and ${transactions.lineId} in (select ${lines.id} from ${lines} where ${lines.instalmentCount} is not null)`,
    )
    .orderBy(...NEWEST_FIRST);
  return withTags(db, rows);
}

/**
 * Every transaction counting for a month after `month`, soft-deleted ones
 * included, newest first. Dates are never in the future, so these are a few
 * days old at most: a salary counting for next month (hardening plan,
 * Decisions: bootstrap carries next month).
 */
export async function transactionsCountingAfter(
  db: DbOrTx,
  month: MonthKey,
): Promise<Transaction[]> {
  const rows = await db
    .select()
    .from(transactions)
    .where(sql`${transactions.countsFor} > ${month}`)
    .orderBy(...NEWEST_FIRST);
  return withTags(db, rows);
}

// ---- listing and search ----

const NEWEST_FIRST = [
  sql`${transactions.date} desc`,
  sql`${transactions.createdAt} desc`,
  sql`${transactions.id} desc`,
];

/** The query once parsed (booleans, numbers), as the route hands it over. */
export type ParsedListQuery = z.output<typeof transactionsListQuerySchema>;

export const DEFAULT_LIST_LIMIT = TRANSACTIONS_PAGE_SIZE;
export const MAX_LIST_LIMIT = 500;

/** Clients pass back the cursor they were given: only a broken one sends another (R35). */
const BAD_CURSOR = SCHEMA_MESSAGES.invalidRequest;

type Cursor = { date: IsoDate; createdAt: string; id: Id };

function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify([c.date, c.createdAt, c.id])).toString(
    "base64url",
  );
}

/** `[date, createdAt, id]`, each part checked: a crafted cursor is a 400, not a database error. */
const cursorSchema = z.tuple([
  isoDateSchema,
  z.iso
    .datetime()
    .refine((s) => isoDateSchema.safeParse(s.slice(0, 10)).success),
  idSchema,
]);

function decodeCursor(cursor: string): Cursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalid(BAD_CURSOR);
  }
  const parts = cursorSchema.safeParse(parsed);
  if (!parts.success) throw invalid(BAD_CURSOR);
  const [date, createdAt, id] = parts.data;
  return { date, createdAt, id };
}

/** `normalize(…, NFC)`, then `translate` and `lower` with SEARCH_FOLD, like `searchKey` on the phone. */
function folded(expr: SQL): SQL {
  const single = SEARCH_FOLD.filter(([from]) => from.length === 1).filter(
    ([, to]) => to.length === 1,
  );
  const ligatures = SEARCH_FOLD.filter(([, to]) => to.length > 1);
  // Composed first (NFC), like searchKey: e + U+0301 folds like é.
  let out = sql`normalize(${expr}, NFC)`;
  for (const [from, to] of ligatures) {
    out = sql`replace(replace(${out}, ${from}, ${to}), ${from.toUpperCase()}, ${to})`;
  }
  const from = single.map(([f]) => f + f.toUpperCase()).join("");
  const to = single.map(([, t]) => t + t).join("");
  return sql`lower(translate(${out}, ${from}, ${to}))`;
}

/** `%…%` for `like`, with the pattern characters escaped. */
const containing = (key: string) =>
  `%${key.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function matchesQuery(q: string): SQL {
  // Folded in SQL too, so the query and the stored text go through the same map.
  const pattern = sql`${containing(q)}`;
  const like = (expr: SQL) => sql`${folded(expr)} like ${folded(pattern)}`;
  const t = transactions;
  const ors: SQL[] = [
    like(sql`coalesce(${t.description}, '')`),
    // An expense's own name (owner round), searched like the description.
    like(sql`coalesce(${t.name}, '')`),
    sql`exists (select 1 from ${lines} l left join ${schema.groups} g on g.id = l.group_id where l.id = ${t.lineId} and (${like(sql`l.name`)} or ${like(sql`g.name`)}))`,
    sql`exists (select 1 from ${transactionTags} tt join ${tags} tg on tg.id = tt.tag_id where tt.transaction_id = ${t.id} and ${like(sql`tg.name`)})`,
    sql`exists (select 1 from ${schema.accounts} a where a.id in (${t.accountId}, ${t.toAccountId}) and ${like(sql`a.name`)})`,
    sql`exists (select 1 from ${schema.pots} p where p.id in (${t.potId}, ${t.toPotId}, ${t.paidFromPotId}) and ${like(sql`p.name`)})`,
  ];
  const amount = amountQuery(q);
  if (amount) {
    ors.push(sql`abs(${t.amount}) between ${amount.min} and ${amount.max}`);
  }
  return sql`(${sql.join(ors, sql` or `)})`;
}

/**
 * GET transactions. `month` alone: the rows counting for that budget month.
 * Any of `q`, `lineId`, `tagId`, `accountId`, `potId`, `type`, `min`, `max`,
 * `unplanned`, `from`, `to` switches to search: every month, bounded by
 * `from`/`to` when given. Filters AND across chips and OR within one
 * (patterns § Filters): `lineId` with `unplanned`, `accountId` with `potId`.
 * Newest first by (date, createdAt, id); `cursor` + `limit` (default 50,
 * max 500) page through. Soft-deleted rows only with `deleted=true`.
 */
export async function listTransactions(
  db: DbOrTx,
  input: TransactionsListQuery | ParsedListQuery,
  rules: MonthStartRule[],
): Promise<TransactionsListResponse> {
  // Typed callers and the route (already parsed) may pass booleans; the
  // schema reads the query string's "true" / "false".
  const query = validate(
    transactionsListQuerySchema,
    Object.fromEntries(
      Object.entries(input).map(([k, v]) => [
        k,
        typeof v === "boolean" ? String(v) : v,
      ]),
    ),
  );
  const t = transactions;
  const where: SQL[] = [];
  if (!query.deleted) where.push(sql`${t.deletedAt} is null`);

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
  if (!searching && query.month) {
    if (rules.length === 0) throw conflict(CONFLICT_MESSAGES.setupNotStarted);
    where.push(inMonths([query.month], rules));
  }

  if (query.q !== undefined) where.push(matchesQuery(query.q));
  // Each chip is one condition (AND across chips), its values OR'd.
  const anyOf = (conds: SQL[]) => {
    if (conds.length > 0) where.push(sql`(${sql.join(conds, sql` or `)})`);
  };
  anyOf([
    ...(query.lineId ? [sql`${t.lineId} in ${list(query.lineId)}`] : []),
    ...(query.unplanned
      ? [sql`(${t.lineId} is null and ${t.type} in ('expense', 'refund'))`]
      : []),
  ]);
  if (query.tagId !== undefined) {
    where.push(
      sql`exists (select 1 from ${transactionTags} tt where tt.transaction_id = ${t.id} and tt.tag_id in ${list(query.tagId)})`,
    );
  }
  anyOf([
    ...(query.accountId
      ? [
          sql`${t.accountId} in ${list(query.accountId)}`,
          sql`${t.toAccountId} in ${list(query.accountId)}`,
        ]
      : []),
    ...(query.potId
      ? [
          sql`${t.potId} in ${list(query.potId)}`,
          sql`${t.toPotId} in ${list(query.potId)}`,
          sql`${t.paidFromPotId} in ${list(query.potId)}`,
        ]
      : []),
  ]);
  if (query.type !== undefined) {
    const types = query.type.filter((v) => v !== "beforePocket");
    anyOf([
      ...(types.length > 0 ? [sql`${t.type} in ${list(types)}`] : []),
      ...(query.type.includes("beforePocket")
        ? [sql`${t.beforePocket} = true`]
        : []),
    ]);
  }
  if (query.min !== undefined)
    where.push(sql`abs(${t.amount}) >= ${query.min}`);
  if (query.max !== undefined)
    where.push(sql`abs(${t.amount}) <= ${query.max}`);
  if (query.from !== undefined) where.push(sql`${t.date} >= ${query.from}`);
  if (query.to !== undefined) where.push(sql`${t.date} <= ${query.to}`);

  if (query.cursor !== undefined) {
    const c = decodeCursor(query.cursor);
    where.push(
      sql`(${t.date}, ${t.createdAt}, ${t.id}) < (${c.date}::date, ${c.createdAt}::timestamptz, ${c.id}::uuid)`,
    );
  }

  const limit = Math.min(
    Math.max(query.limit ?? DEFAULT_LIST_LIMIT, 1),
    MAX_LIST_LIMIT,
  );
  const rows = await db
    .select({
      row: t,
      // Full precision (microseconds): the row's createdAt string is cut to milliseconds.
      createdAtExact: sql<string>`to_char(${t.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(t)
    .where(where.length > 0 ? sql.join(where, sql` and `) : undefined)
    .orderBy(...NEWEST_FIRST)
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last
      ? encodeCursor({
          date: last.row.date,
          createdAt: last.createdAtExact,
          id: last.row.id,
        })
      : null;
  return {
    transactions: await withTags(
      db,
      page.map((r) => r.row),
    ),
    nextCursor,
  };
}

// ---- writing ----

async function lockRow(db: DbOrTx, id: Id): Promise<Row | undefined> {
  const [row] = await db
    .select()
    .from(transactions)
    .where(sql`${transactions.id} = ${id}`)
    .for("update");
  return row;
}

/** `closedMonth` when one of `months` has a close that wasn't reopened. */
async function closedNote(
  db: DbOrTx,
  months: MonthKey[],
): Promise<TransactionNote[]> {
  const [closed] = await db
    .select({ id: monthCloses.id })
    .from(monthCloses)
    .where(
      sql`${monthCloses.month} in ${list([...new Set(months)])} and ${monthCloses.reopenedAt} is null`,
    )
    .limit(1);
  return closed ? ["closedMonth"] : [];
}

/**
 * The tag ids for `names`, creating the missing ones. Names equal but for
 * case are one tag, spelled as first stored (or first given). The missing
 * ones go in one insert, in folded-name order: two writes creating the same
 * tags lock them in the same order and can't deadlock.
 */
async function resolveTags(db: DbOrTx, names: string[]): Promise<Id[]> {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const key = name.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, name);
  }
  if (byKey.size === 0) return [];
  const sorted = [...byKey.entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  // Residual risk: a sync batch holds the tags its earlier ops created until
  // the batch commits, so a web PUT creating the same tags in the other order
  // across two of them can still deadlock with it. Postgres breaks the
  // deadlock (40P01): the PUT answers a 500, or the sync op is rejected
  // without a ledger row and its resend applies it.
  await db
    .insert(tags)
    .values(sorted.map(([, name]) => ({ name })))
    .onConflictDoNothing();
  // Matched with Postgres' own lower(), like the unique index.
  const given = sorted.map(([, name]) => name);
  const rows = await db.execute<{ given: string; id: Id }>(
    sql`select n.given, t.id from unnest(array[${sql.join(
      given.map((name) => sql`${name}`),
      sql`, `,
    )}]::text[]) as n(given) join ${tags} t on lower(t.name) = lower(n.given)`,
  );
  const ids = new Map(rows.map((r) => [r.given, r.id]));
  return [...byKey.values()].map((name) => {
    const id = ids.get(name);
    if (!id) throw new Error(`Tag ${name} missing after insert`);
    return id;
  });
}

async function tagIdsOf(db: DbOrTx, id: Id): Promise<Set<Id>> {
  const rows = await db
    .select({ tagId: transactionTags.tagId })
    .from(transactionTags)
    .where(sql`${transactionTags.transactionId} = ${id}`);
  return new Set(rows.map((r) => r.tagId));
}

/** Links exactly `tagIds` to the transaction; links kept keep their date (tags' last use). */
async function setTags(db: DbOrTx, id: Id, tagIds: Id[]): Promise<void> {
  await db
    .delete(transactionTags)
    .where(
      tagIds.length > 0
        ? sql`${transactionTags.transactionId} = ${id} and ${transactionTags.tagId} not in ${list(tagIds)}`
        : sql`${transactionTags.transactionId} = ${id}`,
    );
  if (tagIds.length > 0) {
    await db
      .insert(transactionTags)
      .values(tagIds.map((tagId) => ({ transactionId: id, tagId })))
      .onConflictDoNothing();
  }
}

const sameSet = (a: Set<Id>, b: Id[]) =>
  a.size === b.length && b.every((id) => a.has(id));

/**
 * A write's constraint errors as service errors: a foreign key pointing at an
 * account or pot that doesn't exist is a 404; a second live automatic entry
 * for the same line and occurrence (restoring or editing a deleted one while
 * another is live) is a 409.
 */
async function mapWriteErrors<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw notFound();
    if (isUniqueViolation(error, "transactions_automatic_occurrence_key")) {
      throw conflict(CONFLICT_MESSAGES.automaticEntryExists);
    }
    throw error;
  }
}

/**
 * Each pot sits in its account (hardening plan, Decisions): `potId` in
 * `accountId`, `toPotId` in `toAccountId`. 400 when one doesn't; an unknown
 * pot is a 404. `paidFromPotId` can be in any account (phase 4, settled with
 * the owner: a savings account can't pay a card); `planPotPayment` checks it.
 */
async function checkPots(
  db: DbOrTx,
  body: Pick<
    TransactionUpsert,
    "accountId" | "potId" | "toAccountId" | "toPotId"
  >,
): Promise<void> {
  const wanted = (
    [
      [body.potId, body.accountId],
      [body.toPotId, body.toAccountId],
    ] as const
  ).filter((pair): pair is readonly [Id, Id | null] => pair[0] !== null);
  if (wanted.length === 0) return;
  const rows = await db
    .select({ id: pots.id, accountId: pots.accountId })
    .from(pots)
    .where(sql`${pots.id} in ${list(wanted.map(([potId]) => potId))}`)
    .for("key share");
  const accountOf = new Map(rows.map((r) => [r.id, r.accountId]));
  for (const [potId, accountId] of wanted) {
    const owner = accountOf.get(potId);
    if (owner === undefined) throw notFound();
    if (owner !== accountId) throw invalid(ERROR_MESSAGES.invalid);
  }
}

// ---- pots: what they can cover, and the potRepay of a pot-paid expense ----

/**
 * Locks the pots a write draws on, `for no key update` in id order (first of
 * the write's locks: see the header), and answers them by id. Unknown ids are
 * left out. `no key update` serializes the writes that draw on a pot without
 * blocking the foreign-key checks of writes that only name it.
 */
export async function lockPots(
  db: DbOrTx,
  ids: readonly (Id | null | undefined)[],
): Promise<Map<Id, PotRow>> {
  const wanted = [
    ...new Set(ids.filter((id): id is Id => typeof id === "string")),
  ].sort();
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select()
    .from(pots)
    .where(sql`${pots.id} in ${list(wanted)}`)
    .orderBy(pots.id)
    .for("no key update");
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * What the pot can still cover (`potAvailable`: balance − owed back) as
 * stored now, leaving out the pending transfers `excluding` names (the
 * write's own repay). Read under the pot's lock (`lockPots`).
 */
export async function availableIn(
  db: DbOrTx,
  pot: PotRow,
  excluding: readonly Id[] = [],
): Promise<Cents> {
  const moved = await db
    .select()
    .from(transactions)
    .where(
      sql`${transactions.deletedAt} is null and not ${transactions.beforePocket} and (${transactions.potId} = ${pot.id} or ${transactions.toPotId} = ${pot.id})`,
    );
  const owed = await db
    .select()
    .from(pendingTransfers)
    .where(
      sql`${pendingTransfers.fromPotId} = ${pot.id} and ${pendingTransfers.doneAt} is null and ${pendingTransfers.deletedAt} is null`,
    );
  const [account] = await db
    .select({ startingDate: accounts.startingDate })
    .from(accounts)
    .where(sql`${accounts.id} = ${pot.accountId}`);
  if (!account) throw new Error(`Pot ${pot.id}: no account ${pot.accountId}`);
  const balance = potBalance(
    pot,
    // Tags don't move money.
    moved.map((r) => ({ ...r, tags: [] })),
    owed.filter((p) => !excluding.includes(p.id)),
    account.startingDate,
  );
  return potAvailable({ ...pot, ...balance });
}

/** The expense's potRepay rows, deleted ones included, locked (after its own row). */
function repaysOf(db: DbOrTx, id: Id): Promise<PendingTransfer[]> {
  return db
    .select()
    .from(pendingTransfers)
    .where(
      sql`${pendingTransfers.sourceTransactionId} = ${id} and ${pendingTransfers.kind} = 'potRepay'`,
    )
    .orderBy(pendingTransfers.createdAt, pendingTransfers.id)
    .for("update");
}

/** Soft-deletes the pending transfers, all with the same `deletedAt`. */
async function softDeletePending(
  db: DbOrTx,
  ids: readonly Id[],
  deletedAt: string,
): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(pendingTransfers)
    .set({ deletedAt })
    .where(sql`${pendingTransfers.id} in ${list(ids)}`);
}

/**
 * The expense's pot payment, decided before its row is written: the
 * `paidFromPotId` to store, and the potRepay change to apply once the row
 * exists (the repay points at it).
 */
export type PotPayment = {
  paidFromPotId: Id | null;
  apply: () => Promise<void>;
};

const nothing = async () => {};

async function planPotPayment(
  tx: DbOrTx,
  id: Id,
  body: Pick<
    TransactionUpsert,
    "type" | "amount" | "accountId" | "paidFromPotId" | "pendingTransferId"
  >,
  stored: Row | undefined,
  sourceMonth: MonthKey,
  lockedPots: Map<Id, PotRow>,
): Promise<PotPayment> {
  const wanted = body.paidFromPotId;
  if (wanted !== null && body.type !== "expense") {
    // Only an expense is paid from a pot.
    throw invalid(ERROR_MESSAGES.invalid);
  }
  const repays = stored ? await repaysOf(tx, id) : [];
  // The invariant keeps at most one live repay per expense.
  const current = repays.find((r) => r.deletedAt === null);

  // Done: the money has moved; the pot stays (its amount may still change,
  // the budget sees min(amount, repay)).
  if (current && current.doneAt !== null) {
    if (wanted !== current.fromPotId) throw conflict(ERROR_MESSAGES.invalid);
    return { paidFromPotId: wanted, apply: nothing };
  }
  const dropCurrent = async () => {
    if (current) await softDeletePending(tx, [current.id], nowIso());
  };
  if (wanted === null) return { paidFromPotId: null, apply: dropCurrent };

  const pot = lockedPots.get(wanted);
  if (!pot) throw notFound();
  // An archived pot can't be chosen; an expense already on it stays editable.
  if (pot.archivedAt !== null && stored?.paidFromPotId !== wanted) {
    throw invalid(ERROR_MESSAGES.invalid);
  }
  const own = current && current.fromPotId === wanted ? [current.id] : [];
  const available = await availableIn(tx, pot, own);
  const covered = spendFromPot(available, body.amount).fromPot;
  // An empty pot covers nothing: no repay, and the expense isn't pot-paid.
  if (covered <= 0) return { paidFromPotId: null, apply: dropCurrent };

  const fields = {
    fromAccountId: pot.accountId,
    fromPotId: pot.id,
    toAccountId: body.accountId,
    toPotId: null,
    amount: covered,
    sourceMonth,
  };
  // The live repay moves; else the one the client named, or the one deleted
  // with the expense (a replay of its upsert), comes back.
  const target =
    current ??
    repays.find((r) => r.id === body.pendingTransferId && r.doneAt === null) ??
    (stored?.deletedAt
      ? repays.find((r) => r.deletedAt === stored.deletedAt && !r.doneAt)
      : undefined);
  return {
    paidFromPotId: pot.id,
    apply: async () => {
      if (target) {
        const same =
          target.deletedAt === null &&
          (Object.keys(fields) as (keyof typeof fields)[]).every(
            (k) => fields[k] === target[k],
          );
        if (!same) {
          await tx
            .update(pendingTransfers)
            .set({ ...fields, deletedAt: null })
            .where(sql`${pendingTransfers.id} = ${target.id}`);
        }
        return;
      }
      const row = {
        kind: "potRepay" as const,
        ...fields,
        sourceTransactionId: id,
        doneAt: null,
        transferTransactionId: null,
        deletedAt: null,
      };
      const inserted = await tx
        .insert(pendingTransfers)
        .values({ id: body.pendingTransferId ?? newId(), ...row })
        .onConflictDoNothing({ target: pendingTransfers.id })
        .returning({ id: pendingTransfers.id });
      // The client's id names another row: this one gets a new id.
      if (inserted.length === 0) {
        await tx.insert(pendingTransfers).values({ id: newId(), ...row });
      }
    },
  };
}

/**
 * A new bill row another service inserts itself, keeping its own `source` and
 * occurrence month (an automatic entry, a validated due item), paid from its
 * line's pot: its potRepay decided as an upsert's is. Lock the pot first
 * (`lockPots`, before the write's other locks); store the answered
 * `paidFromPotId` with the row, then call `apply()` only if this write
 * inserted it. A pot gone or archived covers nothing, like an empty one: the
 * bill is stored without it, so logging a due bill never fails on its pot.
 */
export async function planBillFromPot(
  tx: DbOrTx,
  id: Id,
  bill: {
    amount: Cents;
    accountId: Id;
    paidFromPotId: Id | null;
    month: MonthKey;
    pendingTransferId?: Id;
  },
  lockedPots: Map<Id, PotRow>,
): Promise<PotPayment> {
  const potId = bill.paidFromPotId;
  if (potId === null) return { paidFromPotId: null, apply: nothing };
  const pot = lockedPots.get(potId) ?? (await lockPots(tx, [potId])).get(potId);
  if (!pot || pot.archivedAt !== null) {
    return { paidFromPotId: null, apply: nothing };
  }
  return planPotPayment(
    tx,
    id,
    {
      type: "expense",
      amount: bill.amount,
      accountId: bill.accountId,
      paidFromPotId: potId,
      pendingTransferId: bill.pendingTransferId,
    },
    undefined,
    bill.month,
    new Map([[pot.id, pot]]),
  );
}

/** The pending transfers _C’est fait_ closed with transfer `id`: reopened when it is deleted. */
async function reopenDoneBy(db: DbOrTx, id: Id): Promise<void> {
  await db
    .update(pendingTransfers)
    .set({ doneAt: null })
    .where(
      sql`${pendingTransfers.transferTransactionId} = ${id} and ${pendingTransfers.doneAt} is not null and ${pendingTransfers.deletedAt} is null`,
    );
}

/** ...and closed again when it comes back. */
async function closeAgainBy(db: DbOrTx, id: Id): Promise<void> {
  await db
    .update(pendingTransfers)
    .set({ doneAt: nowIso() })
    .where(
      sql`${pendingTransfers.transferTransactionId} = ${id} and ${pendingTransfers.doneAt} is null and ${pendingTransfers.deletedAt} is null`,
    );
}

/**
 * A restored expense's repays deleted with it come back, each re-checked
 * against what its pot has now (never more than the expense); one the pot
 * can no longer cover stays deleted. Answers the `paidFromPotId` to store.
 */
async function restoreRepays(
  tx: DbOrTx,
  row: Row,
  deletedAt: string,
  lockedPots: Map<Id, PotRow>,
): Promise<Id | null> {
  const deletedWith = (await repaysOf(tx, row.id)).filter(
    (r) => r.deletedAt === deletedAt && r.doneAt === null,
  );
  if (deletedWith.length === 0) return row.paidFromPotId;
  let paidFrom: Id | null = null;
  for (const repay of deletedWith) {
    const pot =
      repay.fromPotId === null
        ? undefined
        : (lockedPots.get(repay.fromPotId) ??
          (await lockPots(tx, [repay.fromPotId])).get(repay.fromPotId));
    if (!pot || paidFrom !== null) continue;
    const available = await availableIn(tx, pot);
    const amount = spendFromPot(
      available,
      Math.min(repay.amount, row.amount) as Cents,
    ).fromPot;
    if (amount <= 0) continue;
    await tx
      .update(pendingTransfers)
      .set({ deletedAt: null, amount })
      .where(sql`${pendingTransfers.id} = ${repay.id}`);
    paidFrom = pot.id;
  }
  return paidFrom;
}

/**
 * What an edit of an existing row writes in the closed-month log (Phase 6):
 * brought back with the edit, `restored` where it counts now; else `edited`
 * there, and `movedOut` of the month it counted for before.
 */
function editsOf(
  edited: boolean,
  wasDeleted: boolean,
  from: MonthKey,
  into: MonthKey,
): MonthEdit[] {
  if (!edited) return [];
  if (wasDeleted) return [{ month: into, kind: "restored" }];
  if (from === into) return [{ month: into, kind: "edited" }];
  return [
    { month: from, kind: "movedOut" },
    { month: into, kind: "edited" },
  ];
}

export type UpsertOptions = {
  /** Today in Europe/Paris, read once by the caller. */
  today: IsoDate;
  /** The sync operation's id (wins over the body's). */
  clientOpId?: Id;
};

/**
 * PUT transactions/:id. `created` says whether this write made the row (201)
 * or found it (200). New rows are `source: "manual"`, not before-Pocket, with
 * no occurrence month; edits keep those three as stored.
 */
export async function putTransaction(
  db: DbOrTx,
  id: Id,
  input: TransactionUpsert,
  opts: UpsertOptions,
): Promise<{ response: TransactionResponse; created: boolean }> {
  const body = validate(transactionUpsertSchema, input);

  return mapWriteErrors(() =>
    db.transaction(async (tx) => {
      const rules = await requireRules(tx);
      // The pot it is paid from first: two payments from one pot run in turn.
      // A transfer's source pot too: bringing back a deleted transfer that
      // _C’est fait_ wrote closes its pending row again (see setDeletedIn),
      // and that row draws on the stored transfer's pot, whatever pot the
      // body names.
      const [peek] = await tx
        .select({ type: transactions.type, potId: transactions.potId })
        .from(transactions)
        .where(sql`${transactions.id} = ${id}`);
      const lockedPots = await lockPots(tx, [
        body.paidFromPotId,
        body.type === "transfer" ? body.potId : null,
        peek?.type === "transfer" ? peek.potId : null,
      ]);
      await checkPots(tx, body);
      const notes: TransactionNote[] = [];

      let lineId = body.lineId;
      if (lineId !== null) {
        // Key share: the line can't be deleted until this write commits.
        const [line] = await tx
          .select({ id: lines.id })
          .from(lines)
          .where(sql`${lines.id} = ${lineId}`)
          .for("key share");
        if (!line) {
          lineId = null;
          notes.push("lineGone");
        }
      }

      const values = {
        type: body.type,
        amount: body.amount,
        date: body.date,
        countsFor: body.countsFor ?? budgetMonthOf(body.date, rules),
        accountId: body.accountId,
        potId: body.potId,
        toAccountId: body.toAccountId,
        toPotId: body.toPotId,
        lineId,
        description: body.description,
        name: body.name,
        emoji: body.emoji,
        paidFromPotId: body.paidFromPotId,
        clientOpId: opts.clientOpId ?? body.clientOpId ?? null,
      } satisfies Partial<Row>;
      const tagIds = await resolveTags(tx, body.tags);

      let stored = await lockRow(tx, id);
      // No future dates, except the one a row already has: a correct-balance
      // adjustment dated on an account's later starting date stays editable.
      if (body.date > opts.today && stored?.date !== body.date) {
        throw invalid(VALIDATION_MESSAGES.futureDate);
      }
      const plan = (found: Row | undefined) =>
        planPotPayment(
          tx,
          id,
          body,
          found,
          countedMonth(values, rules),
          lockedPots,
        );
      let payment = await plan(stored);
      values.paidFromPotId = payment.paidFromPotId;
      // A deleted transfer brought back by this write closes again what it closed.
      const revivesTransfer =
        stored?.deletedAt != null && body.type === "transfer";
      let created = false;
      if (!stored) {
        const [row] = await tx
          .insert(transactions)
          .values({
            id,
            ...values,
            source: "manual",
            beforePocket: false,
            occurrenceMonth: null,
          })
          .onConflictDoNothing({ target: transactions.id })
          .returning();
        if (row) {
          created = true;
          stored = row;
          await setTags(tx, id, tagIds);
        } else {
          // Created by a concurrent identical request: edit that row instead.
          stored = await lockRow(tx, id);
          if (!stored) throw new Error(`Transaction ${id} vanished`);
          // It may have its repay already.
          payment = await plan(stored);
          values.paidFromPotId = payment.paidFromPotId;
        }
      }

      let row = stored;
      const into = countedMonth(values, rules);
      const months = [into];
      // What the closed-month log records (Phase 6), if the months are closed.
      const edits: MonthEdit[] = created
        ? [{ month: into, kind: "added" }]
        : [];
      if (!created) {
        const from = countedMonth(stored, rules);
        months.push(from);
        const differs = (Object.keys(values) as (keyof typeof values)[]).filter(
          (k) => values[k] !== stored[k],
        );
        // What the closed-month log calls an edit: not the op id alone, nor
        // a null `countsFor` stored resolved (the counted month is compared).
        const edited =
          stored.deletedAt !== null ||
          from !== into ||
          differs.some((k) => k !== "clientOpId" && k !== "countsFor") ||
          !sameSet(await tagIdsOf(tx, id), tagIds);
        const changed = edited || differs.length > 0;
        if (changed) {
          const [updated] = await tx
            .update(transactions)
            .set({ ...values, deletedAt: null })
            .where(sql`${transactions.id} = ${id}`)
            .returning();
          if (!updated) throw new Error(`Transaction ${id} vanished`);
          row = updated;
          await setTags(tx, id, tagIds);
          edits.push(...editsOf(edited, stored.deletedAt !== null, from, into));
        }
      }
      await payment.apply();
      if (revivesTransfer) await closeAgainBy(tx, id);

      await carryLateChanges(tx, months, opts.today);
      await logClosedMonthEdits(tx, id, edits);
      notes.push(...(await closedNote(tx, months)));
      const [transaction] = await withTags(tx, [row]);
      if (!transaction) throw new Error("No transaction");
      return { response: { transaction, notes }, created };
    }),
  );
}

/** PUT transactions/:id without the created flag (sync, other services). */
export async function upsertTransaction(
  db: DbOrTx,
  id: Id,
  body: TransactionUpsert,
  opts: UpsertOptions,
): Promise<TransactionResponse> {
  return (await putTransaction(db, id, body, opts)).response;
}

/** Sets or clears `deletedAt`; a repeat changes nothing. 404 when the row doesn't exist. */
async function setDeleted(
  db: DbOrTx,
  id: Id,
  deleted: boolean,
  opts: DeleteOptions,
): Promise<TransactionResponse> {
  return mapWriteErrors(() => setDeletedIn(db, id, deleted, opts));
}

async function setDeletedIn(
  db: DbOrTx,
  id: Id,
  deleted: boolean,
  { clientOpId, today = serverToday() }: DeleteOptions,
): Promise<TransactionResponse> {
  return db.transaction(async (tx) => {
    // Before the start day first: a delete answered not_found would count as
    // done on the phone, while setupNotStarted is retried after setup.
    const rules = await requireRules(tx);
    // A restore may re-check a repay against its pot, and deleting or
    // restoring a transfer out of a pot reopens or closes the pending row
    // _C’est fait_ closed with it (the pot's balance and owed back move
    // together): those pots are locked first, like every write drawing on a
    // pot (see the header).
    const [peek] = await tx
      .select({
        type: transactions.type,
        potId: transactions.potId,
        paidFromPotId: transactions.paidFromPotId,
      })
      .from(transactions)
      .where(sql`${transactions.id} = ${id}`);
    const lockedPots = await lockPots(tx, [
      deleted ? null : peek?.paidFromPotId,
      peek?.type === "transfer" ? peek.potId : null,
    ]);
    const stored = await lockRow(tx, id);
    if (!stored) throw notFound();
    let row = stored;
    const changed = (stored.deletedAt !== null) !== deleted;
    if (changed) {
      const deletedAt = deleted ? nowIso() : null;
      // Restored: its repays deleted with it come back, if the pot still can.
      const paidFromPotId =
        stored.deletedAt === null
          ? stored.paidFromPotId
          : await restoreRepays(tx, stored, stored.deletedAt, lockedPots);
      const [updated] = await tx
        .update(transactions)
        .set({
          deletedAt,
          paidFromPotId,
          // A delete or restore from the web keeps the op id that wrote the row.
          ...(clientOpId !== undefined ? { clientOpId } : {}),
        })
        .where(sql`${transactions.id} = ${id}`)
        .returning();
      if (!updated) throw notFound();
      row = updated;
      if (deletedAt !== null) {
        // Its undone repay goes with it, at the same time; a done one stays.
        const undone = (await repaysOf(tx, id)).filter(
          (r) => r.deletedAt === null && r.doneAt === null,
        );
        await softDeletePending(
          tx,
          undone.map((r) => r.id),
          deletedAt,
        );
        await reopenDoneBy(tx, id);
      } else {
        await closeAgainBy(tx, id);
      }
    }
    const month = countedMonth(row, rules);
    await carryLateChanges(tx, [month], today);
    if (changed) {
      await logClosedMonthEdits(tx, id, [
        { month, kind: deleted ? "deleted" : "restored" },
      ]);
    }
    const notes = await closedNote(tx, [month]);
    const [transaction] = await withTags(tx, [row]);
    if (!transaction) throw notFound();
    return { transaction, notes };
  });
}

/** The sync's op id; today (for late changes) when the caller read it already. */
export type DeleteOptions = { clientOpId?: Id; today?: IsoDate };

/** DELETE transactions/:id: soft (`deletedAt`), purged after 30 days. Tags stay for a restore. */
export function deleteTransaction(
  db: DbOrTx,
  id: Id,
  opts: DeleteOptions = {},
): Promise<TransactionResponse> {
  return setDeleted(db, id, true, opts);
}

/** POST transactions/:id/restore: the row as it was, tags included. */
export function restoreTransaction(
  db: DbOrTx,
  id: Id,
  opts: DeleteOptions = {},
): Promise<TransactionResponse> {
  return setDeleted(db, id, false, opts);
}

/**
 * Deletes for good the rows soft-deleted before `cutoff`; answers how many.
 * `keepLineRowsFrom` (the automatic entries' reach, phase 3) spares the rows
 * on a dated line (bill, income, savings: any of them can be automatic) that
 * count for that budget month or a later one: the engine reads them as "this
 * occurrence was handled", so a deleted automatic entry isn't logged again
 * once its row is gone. Spending lines never log themselves: their rows go.
 * A row's month is its `countsFor`, else the budget month of its date, which
 * is that month or later exactly when the date is on or after its first day.
 */
export async function purgeDeletedBefore(
  db: DbOrTx,
  cutoff: Date,
  opts: { keepLineRowsFrom?: { month: MonthKey; start: IsoDate } | null } = {},
): Promise<number> {
  const keep = opts.keepLineRowsFrom;
  const spared = keep
    ? sql` and not (coalesce(${transactions.countsFor} >= ${keep.month}, ${transactions.date} >= ${keep.start}::date) and exists (select 1 from ${lines} where ${lines.id} = ${transactions.lineId} and ${lines.kind} <> 'spending'))`
    : sql``;
  const rows = await db
    .delete(transactions)
    .where(
      sql`${transactions.deletedAt} < ${cutoff.toISOString()}::timestamptz${spared}`,
    )
    .returning({ id: transactions.id });
  return rows.length;
}
