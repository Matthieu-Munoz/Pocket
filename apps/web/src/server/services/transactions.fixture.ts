// Test helper: loads the example world (@pocket/shared fixture) into a test
// database, like `pnpm db:seed` but with every line (Ordinateur included).
// Not a test file itself; the transactions, tags and before-Pocket tests use it.
import { type Db, schema, sql } from "@pocket/db";
import { newId } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";

const w = exampleWorld;

/** Empties the domain tables the world fills. */
export async function clearWorld(db: Db): Promise<void> {
  await db.execute(
    sql`truncate table ${schema.transactionTags}, ${schema.tags}, ${schema.pendingTransfers}, ${schema.carriedEntries}, ${schema.monthCloses}, ${schema.closedMonthEdits}, ${schema.checkIns}, ${schema.transactions}, ${schema.lineOverrides}, ${schema.lines}, ${schema.groups}, ${schema.pots}, ${schema.settings}, ${schema.monthStartRules}, ${schema.accounts}, ${schema.syncOps}`,
  );
}

/**
 * The example world: accounts, settings, rules (start day 5), pots, groups,
 * lines, closes (juillet to novembre), and with `transactions` its
 * transactions, tags and pending transfers.
 */
export async function insertExampleWorld(
  db: Db,
  { transactions = true }: { transactions?: boolean } = {},
): Promise<void> {
  await clearWorld(db);
  await db.insert(schema.accounts).values(w.accounts);
  await db.insert(schema.settings).values(w.settings);
  await db
    .insert(schema.monthStartRules)
    .values(w.rules.map((r) => ({ id: newId(), ...r })));
  await db.insert(schema.pots).values(w.pots);
  await db.insert(schema.groups).values(w.groups);
  await db.insert(schema.lines).values(w.lines);
  await db.insert(schema.monthCloses).values(w.closes);
  if (!transactions) return;
  await db.insert(schema.tags).values(w.tags);
  await db
    .insert(schema.transactions)
    .values(w.transactions.map(({ tags: _tags, ...t }) => t));
  const tagIds = new Map(w.tags.map((t) => [t.name.toLowerCase(), t.id]));
  const links = w.transactions.flatMap((t) =>
    t.tags.map((name) => {
      const tagId = tagIds.get(name.toLowerCase());
      if (!tagId) throw new Error(`Unknown tag ${name}`);
      return { transactionId: t.id, tagId, createdAt: t.createdAt };
    }),
  );
  if (links.length > 0) await db.insert(schema.transactionTags).values(links);
  await db.insert(schema.pendingTransfers).values(w.pendingTransfers);
}
