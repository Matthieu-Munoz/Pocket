// `legacy:import` (design §11.5, the rollback; plan, Task B1): an
// `export.json` (Phase 6's, or one from the local store, `exportDataFrom`)
// loaded into the legacy tables, every row with its id, in one transaction.
// What comes back out (`readExport`) is the file again.
//
// - The tables must be empty (the default settings row a first read makes
//   aside); `replace` deletes their rows first, in the same transaction, for
//   a rollback over the tables the move left read-only (after a backup).
// - Rules get new ids (the export has none: they are keyed by their month);
//   a transaction's tag names find their tags' ids; a close's
//   `lateChangesIn` has no column: the legacy server reads its late changes
//   from the `lateChange` rows, which the local store's export writes.
// - `sync_ops` is left alone: it is a ledger, not data.
//
// No `server-only` and no `@/` path: `scripts/legacy-import.ts` runs it
// outside Next.
import { type Db, schema, sql } from "@pocket/db";
import {
  type ExportJson,
  exportJsonSchema,
  legacyCarries,
} from "@pocket/shared";

const {
  accounts,
  carriedEntries,
  checkIns,
  closedMonthEdits,
  groups,
  lineOverrides,
  lines,
  monthCloses,
  monthStartRules,
  pendingTransfers,
  pots,
  settings,
  tags,
  transactionTags,
  transactions,
} = schema;

/** The legacy tables in load order (a row's references come before it). */
const TABLES = [
  ["accounts", accounts],
  ["settings", settings],
  ["month_start_rules", monthStartRules],
  ["pots", pots],
  ["groups", groups],
  ["lines", lines],
  ["line_overrides", lineOverrides],
  ["tags", tags],
  ["transactions", transactions],
  ["transaction_tags", transactionTags],
  ["pending_transfers", pendingTransfers],
  ["carried_entries", carriedEntries],
  ["month_closes", monthCloses],
  ["check_ins", checkIns],
  ["closed_month_edits", closedMonthEdits],
] as const;

export type LoadCounts = {
  rules: number;
  accounts: number;
  pots: number;
  groups: number;
  lines: number;
  overrides: number;
  tags: number;
  transactions: number;
  pendingTransfers: number;
  carried: number;
  closes: number;
  checkIns: number;
  closedMonthEdits: number;
};

export class LegacyTablesNotEmpty extends Error {
  readonly tables: string[];
  constructor(tables: string[]) {
    super(
      `The legacy tables hold rows (${tables.join(", ")}): load into empty tables, or pass --replace after a backup.`,
    );
    this.name = "LegacyTablesNotEmpty";
    this.tables = tables;
  }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Postgres takes at most 65 535 parameters a statement: inserts go in chunks. */
const CHUNK = 500;

async function insertAll<T extends Record<string, unknown>>(
  tx: Tx,
  table: (typeof TABLES)[number][1],
  rows: T[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) {
    // biome-ignore lint/suspicious/noExplicitAny: one loader for every legacy table
    await tx.insert(table as any).values(rows.slice(i, i + CHUNK) as any);
  }
}

async function nonEmpty(tx: Tx): Promise<string[]> {
  const out: string[] = [];
  for (const [name] of TABLES) {
    if (name === "settings") continue;
    const [row] = await tx.execute<{ any: boolean }>(
      sql.raw(`select exists (select 1 from ${name}) as any`),
    );
    if (row?.any) out.push(name);
  }
  return out;
}

/** Loads `input` (parsed with `exportJsonSchema`) into the legacy tables. */
export async function loadLegacyExport(
  db: Db,
  input: unknown,
  opts: { replace?: boolean } = {},
): Promise<LoadCounts> {
  const data: ExportJson = exportJsonSchema.parse(input);
  await db.transaction(async (tx) => {
    const holding = await nonEmpty(tx);
    if (holding.length > 0 && !opts.replace) {
      throw new LegacyTablesNotEmpty(holding);
    }
    for (const [name] of [...TABLES].reverse()) {
      await tx.execute(sql.raw(`delete from ${name}`));
    }

    await insertAll(tx, accounts, data.accounts);
    await insertAll(tx, settings, [data.settings]);
    await insertAll(
      tx,
      monthStartRules,
      data.rules.map((r) => ({ fromMonth: r.fromMonth, startDay: r.startDay })),
    );
    await insertAll(tx, pots, data.pots);
    await insertAll(tx, groups, data.groups);
    await insertAll(tx, lines, data.lines);
    await insertAll(tx, lineOverrides, data.overrides);
    await insertAll(tx, tags, data.tags);
    await insertAll(
      tx,
      transactions,
      data.transactions.map(({ tags: _names, ...row }) => row),
    );
    const tagIds = new Map(data.tags.map((t) => [t.name.toLowerCase(), t.id]));
    await insertAll(
      tx,
      transactionTags,
      data.transactions.flatMap((t) =>
        t.tags.flatMap((name) => {
          const tagId = tagIds.get(name.toLowerCase());
          return tagId ? [{ transactionId: t.id, tagId }] : [];
        }),
      ),
    );
    await insertAll(tx, pendingTransfers, data.pendingTransfers);
    await insertAll(tx, carriedEntries, legacyCarries(data));
    await insertAll(
      tx,
      monthCloses,
      data.closes.map(({ lateChangesIn: _frozen, ...row }) => row),
    );
    await insertAll(tx, checkIns, data.checkIns);
    await insertAll(tx, closedMonthEdits, data.closedMonthEdits);
  });
  return {
    rules: data.rules.length,
    accounts: data.accounts.length,
    pots: data.pots.length,
    groups: data.groups.length,
    lines: data.lines.length,
    overrides: data.overrides.length,
    tags: data.tags.length,
    transactions: data.transactions.length,
    pendingTransfers: data.pendingTransfers.length,
    carried: data.carried.length,
    closes: data.closes.length,
    checkIns: data.checkIns.length,
    closedMonthEdits: data.closedMonthEdits.length,
  };
}
