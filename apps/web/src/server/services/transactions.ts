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
//   edit) answers note `closedMonth` (Phase 5 carries the difference).
// - Tags go through `transaction_tags`; names are unique case-insensitively
//   and keep the first spelling used.
// - The writes take a handle or an open transaction (`DbOrTx`). Given a
//   transaction (POST sync), each write runs in a savepoint: a rejected one
//   rolls back alone and the caller's transaction goes on.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  amountQuery,
  budgetMonthOf,
  budgetMonthRange,
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  idSchema,
  isoDateSchema,
  type MonthKey,
  type MonthStartRule,
  SCHEMA_MESSAGES,
  SEARCH_FOLD,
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
import { isUniqueViolation } from "./create-once";
import { requireRules } from "./settings";

const { transactions, transactionTags, tags, lines, monthCloses, pots } =
  schema;

type Row = typeof transactions.$inferSelect;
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
 * Each pot sits in its account (hardening plan, Decisions): `potId` and
 * `paidFromPotId` in `accountId`, `toPotId` in `toAccountId`. 400 when one
 * doesn't; an unknown pot is a 404.
 */
async function checkPots(
  db: DbOrTx,
  body: Pick<
    TransactionUpsert,
    "accountId" | "potId" | "paidFromPotId" | "toAccountId" | "toPotId"
  >,
): Promise<void> {
  const wanted = (
    [
      [body.potId, body.accountId],
      [body.paidFromPotId, body.accountId],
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
        }
      }

      let row = stored;
      const months = [countedMonth(values, rules)];
      if (!created) {
        months.push(countedMonth(stored, rules));
        const changed =
          stored.deletedAt !== null ||
          (Object.keys(values) as (keyof typeof values)[]).some(
            (k) => values[k] !== stored[k],
          ) ||
          !sameSet(await tagIdsOf(tx, id), tagIds);
        if (changed) {
          const [updated] = await tx
            .update(transactions)
            .set({ ...values, deletedAt: null })
            .where(sql`${transactions.id} = ${id}`)
            .returning();
          if (!updated) throw new Error(`Transaction ${id} vanished`);
          row = updated;
          await setTags(tx, id, tagIds);
        }
      }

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
  clientOpId: Id | undefined,
): Promise<TransactionResponse> {
  return mapWriteErrors(() => setDeletedIn(db, id, deleted, clientOpId));
}

async function setDeletedIn(
  db: DbOrTx,
  id: Id,
  deleted: boolean,
  clientOpId: Id | undefined,
): Promise<TransactionResponse> {
  return db.transaction(async (tx) => {
    // Before the start day first: a delete answered not_found would count as
    // done on the phone, while setupNotStarted is retried after setup.
    const rules = await requireRules(tx);
    const stored = await lockRow(tx, id);
    if (!stored) throw notFound();
    let row = stored;
    if ((stored.deletedAt !== null) !== deleted) {
      const [updated] = await tx
        .update(transactions)
        .set({
          deletedAt: deleted ? nowIso() : null,
          // A delete or restore from the web keeps the op id that wrote the row.
          ...(clientOpId !== undefined ? { clientOpId } : {}),
        })
        .where(sql`${transactions.id} = ${id}`)
        .returning();
      if (!updated) throw notFound();
      row = updated;
    }
    const notes = await closedNote(tx, [countedMonth(row, rules)]);
    const [transaction] = await withTags(tx, [row]);
    if (!transaction) throw notFound();
    return { transaction, notes };
  });
}

/** DELETE transactions/:id: soft (`deletedAt`), purged after 30 days. Tags stay for a restore. */
export function deleteTransaction(
  db: DbOrTx,
  id: Id,
  opts: { clientOpId?: Id } = {},
): Promise<TransactionResponse> {
  return setDeleted(db, id, true, opts.clientOpId);
}

/** POST transactions/:id/restore: the row as it was, tags included. */
export function restoreTransaction(
  db: DbOrTx,
  id: Id,
  opts: { clientOpId?: Id } = {},
): Promise<TransactionResponse> {
  return setDeleted(db, id, false, opts.clientOpId);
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
