// Test helper: the example world's baseline (like `pnpm db:seed`): every
// table it fills, overrides and carried entries included, without the lines in
// `baselineExcludes` (Ordinateur) and what points at them, so the stored world
// gives the golden figures (Task L1's balances). Not a test file itself; the
// balances, sync, bootstrap and correct-balance tests use it.
import { type Db, schema } from "@pocket/db";
import { newId } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { clearWorld } from "./transactions.fixture";

const w = exampleWorld;

export async function insertBaselineWorld(db: Db): Promise<void> {
  const excludedLines = new Set<string>(w.baselineExcludes);
  const keepsLine = (lineId: string | null) =>
    lineId === null || !excludedLines.has(lineId);
  const transactions = w.transactions.filter((t) => keepsLine(t.lineId));
  const keptTx = new Set<string>(transactions.map((t) => t.id));
  const keepsTx = (id: string | null) => id === null || keptTx.has(id);

  await clearWorld(db);
  await db.insert(schema.accounts).values(w.accounts);
  await db.insert(schema.settings).values(w.settings);
  await db
    .insert(schema.monthStartRules)
    .values(w.rules.map((r) => ({ id: newId(), ...r })));
  await db.insert(schema.pots).values(w.pots);
  await db.insert(schema.groups).values(w.groups);
  await db.insert(schema.lines).values(w.lines.filter((l) => keepsLine(l.id)));
  const overrides = w.overrides.filter((o) => keepsLine(o.lineId));
  if (overrides.length > 0) {
    await db.insert(schema.lineOverrides).values(overrides);
  }
  await db.insert(schema.tags).values(w.tags);
  await db
    .insert(schema.transactions)
    .values(transactions.map(({ tags: _tags, ...t }) => t));
  const tagIds = new Map(w.tags.map((t) => [t.name.toLowerCase(), t.id]));
  const links = transactions.flatMap((t) =>
    t.tags.map((name) => {
      const tagId = tagIds.get(name.toLowerCase());
      if (!tagId) throw new Error(`Unknown tag ${name}`);
      return { transactionId: t.id, tagId, createdAt: t.createdAt };
    }),
  );
  if (links.length > 0) await db.insert(schema.transactionTags).values(links);
  const pending = w.pendingTransfers.filter(
    (p) => keepsTx(p.sourceTransactionId) && keepsTx(p.transferTransactionId),
  );
  if (pending.length > 0) {
    await db.insert(schema.pendingTransfers).values(pending);
  }
  const carried = w.carried.filter((c) => keepsLine(c.lineId));
  if (carried.length > 0)
    await db.insert(schema.carriedEntries).values(carried);
  await db.insert(schema.monthCloses).values(w.closes);
}
