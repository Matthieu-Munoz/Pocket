// `pnpm db:seed`: loads the example world (@pocket/shared fixture) into the
// database at DATABASE_URL. Idempotent: it empties the domain tables first.
//
// The lines in `exampleWorld.baselineExcludes` (Ordinateur) and everything that
// points at them are left out, so the dev database reproduces the golden
// figures (left to spend 785,65 € on 2026-12-10). Novembre's rows are added
// to the world's (`exampleNovembreTransactions`), so a write that recomputes
// novembre carries its late change (−12 €), not the whole month. Dev only:
// production is never seeded, and the script takes only a database on this
// machine.
import { fileURLToPath } from "node:url";
import { type Id, newId } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { createDb, type Db, sql } from "./index";
import { isLocalDatabase } from "./local-url";
import * as s from "./schema";

/** Every domain table, emptied before a seed. */
const DOMAIN_TABLES = [
  "settings",
  "month_start_rules",
  "accounts",
  "pots",
  "groups",
  "lines",
  "line_overrides",
  "transactions",
  "tags",
  "transaction_tags",
  "pending_transfers",
  "carried_entries",
  "month_closes",
  "closed_month_edits",
  "check_ins",
  // Op ids replayed against a reseeded world must not be skipped as done.
  "sync_ops",
];

/** The world without its baseline excludes, in insert order. */
export function baselineWorld(world: ExampleWorld) {
  const excludedLines = new Set<string>(world.baselineExcludes);
  const transactions = world.transactions.filter(
    (t) => !(t.lineId && excludedLines.has(t.lineId)),
  );
  const keptTx = new Set<string>(transactions.map((t) => t.id));
  const keepsTx = (txId: Id | null) => txId === null || keptTx.has(txId);
  const keepsLine = (lineId: Id | null) =>
    lineId === null || !excludedLines.has(lineId);

  const tagIdByName = new Map(
    world.tags.map((t) => [t.name.toLowerCase(), t.id]),
  );
  const transactionTags = transactions.flatMap((t) =>
    t.tags.map((name) => {
      const tagId = tagIdByName.get(name.toLowerCase());
      if (!tagId) throw new Error(`Transaction ${t.id}: unknown tag ${name}`);
      return {
        transactionId: t.id,
        tagId,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      };
    }),
  );

  return {
    accounts: world.accounts,
    settings: [world.settings],
    monthStartRules: world.rules.map((r) => ({ id: newId(), ...r })),
    pots: world.pots,
    groups: world.groups,
    lines: world.lines.filter((l) => keepsLine(l.id)),
    lineOverrides: world.overrides.filter((o) => keepsLine(o.lineId)),
    tags: world.tags,
    transactions: transactions.map(({ tags: _names, ...t }) => t),
    transactionTags,
    pendingTransfers: world.pendingTransfers.filter(
      (p) => keepsTx(p.sourceTransactionId) && keepsTx(p.transferTransactionId),
    ),
    carriedEntries: world.carried.filter((c) => keepsLine(c.lineId)),
    monthCloses: world.closes,
  };
}

/** The example world as `pnpm db:seed` stores it: with novembre's rows. */
export const devWorld: ExampleWorld = {
  ...exampleWorld,
  transactions: [...exampleWorld.transactions, ...exampleNovembreTransactions],
};

export async function seedExampleWorld(
  db: Db,
  world: ExampleWorld = devWorld,
): Promise<void> {
  const w = baselineWorld(world);
  await db.transaction(async (tx) => {
    await tx.execute(
      sql.raw(
        `truncate table ${DOMAIN_TABLES.map((t) => `"${t}"`).join(", ")}`,
      ),
    );
    const insert = async <T extends Parameters<typeof tx.insert>[0]>(
      table: T,
      rows: T["$inferInsert"][],
    ) => {
      if (rows.length > 0) await tx.insert(table).values(rows);
    };
    await insert(s.accounts, w.accounts);
    await insert(s.settings, w.settings);
    await insert(s.monthStartRules, w.monthStartRules);
    await insert(s.pots, w.pots);
    await insert(s.groups, w.groups);
    await insert(s.lines, w.lines);
    await insert(s.lineOverrides, w.lineOverrides);
    await insert(s.tags, w.tags);
    await insert(s.transactions, w.transactions);
    await insert(s.transactionTags, w.transactionTags);
    await insert(s.pendingTransfers, w.pendingTransfers);
    await insert(s.carriedEntries, w.carriedEntries);
    await insert(s.monthCloses, w.monthCloses);
  });
}

// Run as a script: `pnpm db:seed`.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set");
    process.exit(1);
  }
  if (!isLocalDatabase(url)) {
    console.error(
      `The seed empties the domain tables: it only takes a local database, not ${URL.parse(url)?.host || "this DATABASE_URL"}`,
    );
    process.exit(1);
  }
  const db = createDb(url);
  await seedExampleWorld(db);
  console.log("Example world seeded");
  await db.$client.end();
}
