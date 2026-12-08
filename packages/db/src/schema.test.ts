// The v1 data model (roadmap §2.2) against a real Postgres: constraints, type
// mapping, and the example-world seed.
import {
  type Account,
  type CarriedEntry,
  type Group,
  type Id,
  type Line,
  type LineOverride,
  type MonthClose,
  type MonthStartRuleRow,
  newId,
  type PendingTransfer,
  type Pot,
  type Settings,
  type Tag,
  type Transaction,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { and, asc, eq, isNull } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  expectTypeOf,
  it,
} from "vitest";
import { sql } from "./index";
import * as s from "./schema";
import { seedExampleWorld } from "./seed";
import { createTestDb, type TestDb } from "./testing";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t?.drop());

/** The Postgres error code of a failed query (drizzle wraps the driver error). */
async function pgErrorCode(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    return err.cause?.code ?? err.code;
  }
  return undefined;
}
const UNIQUE_VIOLATION = "23505";
// `on delete restrict` raises restrict_violation, not foreign_key_violation (23503).
const RESTRICT_VIOLATION = "23001";
const CHECK_VIOLATION = "23514";

const excluded = new Set<string>(W.baselineExcludes);
const baselineTransactions = W.transactions.filter(
  (tx) => !(tx.lineId && excluded.has(tx.lineId)),
);
const byId = <T extends { id: string }>(xs: T[]) =>
  [...xs].sort((a, b) => a.id.localeCompare(b.id));

describe("row types match the domain schemas field for field", () => {
  it("select models are the zod-inferred types", () => {
    expectTypeOf<typeof s.settings.$inferSelect>().toEqualTypeOf<Settings>();
    expectTypeOf<
      typeof s.monthStartRules.$inferSelect
    >().toEqualTypeOf<MonthStartRuleRow>();
    expectTypeOf<typeof s.accounts.$inferSelect>().toEqualTypeOf<Account>();
    expectTypeOf<typeof s.pots.$inferSelect>().toEqualTypeOf<Pot>();
    expectTypeOf<typeof s.groups.$inferSelect>().toEqualTypeOf<Group>();
    expectTypeOf<typeof s.lines.$inferSelect>().toEqualTypeOf<Line>();
    expectTypeOf<
      typeof s.lineOverrides.$inferSelect
    >().toEqualTypeOf<LineOverride>();
    // Tags live in the join table; the domain carries them as names.
    expectTypeOf<typeof s.transactions.$inferSelect>().toEqualTypeOf<
      Omit<Transaction, "tags">
    >();
    expectTypeOf<typeof s.tags.$inferSelect>().toEqualTypeOf<Tag>();
    expectTypeOf<
      typeof s.pendingTransfers.$inferSelect
    >().toEqualTypeOf<PendingTransfer>();
    expectTypeOf<
      typeof s.carriedEntries.$inferSelect
    >().toEqualTypeOf<CarriedEntry>();
    expectTypeOf<
      typeof s.monthCloses.$inferSelect
    >().toEqualTypeOf<MonthClose>();
  });
});

describe("seedExampleWorld", () => {
  beforeAll(async () => {
    await seedExampleWorld(t.db);
  });

  it("loads every fixture row except the baseline excludes", async () => {
    const count = async (table: Parameters<typeof t.db.$count>[0]) =>
      t.db.$count(table);
    expect(await count(s.settings)).toBe(1);
    expect(await count(s.monthStartRules)).toBe(W.rules.length);
    expect(await count(s.accounts)).toBe(W.accounts.length);
    expect(await count(s.pots)).toBe(W.pots.length);
    expect(await count(s.groups)).toBe(W.groups.length);
    expect(await count(s.lines)).toBe(W.lines.length - excluded.size);
    expect(await count(s.lineOverrides)).toBe(W.overrides.length);
    expect(await count(s.transactions)).toBe(baselineTransactions.length);
    expect(await count(s.tags)).toBe(W.tags.length);
    expect(await count(s.transactionTags)).toBe(
      baselineTransactions.reduce((n, tx) => n + tx.tags.length, 0),
    );
    expect(await count(s.pendingTransfers)).toBe(W.pendingTransfers.length);
    expect(await count(s.carriedEntries)).toBe(W.carried.length);
    expect(await count(s.monthCloses)).toBe(W.closes.length);
    // Ordinateur and its two payments are left out.
    expect(W.lines.length - excluded.size).toBe(19);
    expect(baselineTransactions.length).toBe(19);
  });

  it("reads back exactly the fixture objects", async () => {
    const db = t.db;
    expect(await db.select().from(s.settings)).toEqual([W.settings]);
    expect(
      (await db.select().from(s.monthStartRules)).map(
        ({ fromMonth, startDay }) => ({ fromMonth, startDay }),
      ),
    ).toEqual(W.rules);
    expect(byId(await db.select().from(s.accounts))).toEqual(byId(W.accounts));
    expect(byId(await db.select().from(s.pots))).toEqual(byId(W.pots));
    expect(byId(await db.select().from(s.groups))).toEqual(byId(W.groups));
    expect(byId(await db.select().from(s.lines))).toEqual(
      byId(W.lines.filter((l) => !excluded.has(l.id))),
    );
    expect(byId(await db.select().from(s.tags))).toEqual(byId(W.tags));
    expect(byId(await db.select().from(s.pendingTransfers))).toEqual(
      byId(W.pendingTransfers),
    );
    expect(byId(await db.select().from(s.carriedEntries))).toEqual(
      byId(W.carried),
    );
    expect(byId(await db.select().from(s.monthCloses))).toEqual(byId(W.closes));

    const tagRows = await db
      .select({
        transactionId: s.transactionTags.transactionId,
        name: s.tags.name,
      })
      .from(s.transactionTags)
      .innerJoin(s.tags, eq(s.tags.id, s.transactionTags.tagId));
    const txs = (await db.select().from(s.transactions)).map((tx) => ({
      ...tx,
      tags: tagRows.filter((r) => r.transactionId === tx.id).map((r) => r.name),
    }));
    expect(byId(txs)).toEqual(byId(baselineTransactions));
  });

  it("reproduces the golden spent figure of December 2026 (294,70 €)", async () => {
    const rows = await t.db.execute<{ spent: number }>(sql`
      select coalesce(sum(t.amount), 0)::int as spent
      from transactions t left join lines l on l.id = t.line_id
      where t.type = 'expense' and t.deleted_at is null
        and t.paid_from_pot_id is null
        and t.date between '2026-12-05' and '2027-01-04'
        and t.counts_for is null
        and (t.line_id is null or l.kind = 'spending')`);
    expect(rows[0]?.spent).toBe(29470);
  });

  it("is idempotent and leaves sessions alone", async () => {
    const [session] = await t.db
      .insert(s.sessions)
      .values({
        tokenHash: "a".repeat(64),
        client: "web",
        expiresAt: new Date("2027-01-09T00:00:00Z"),
        lastSeenAt: new Date("2026-12-10T08:00:00Z"),
      })
      .returning();
    await seedExampleWorld(t.db);
    expect(await t.db.$count(s.transactions)).toBe(baselineTransactions.length);
    expect(await t.db.$count(s.sessions)).toBe(1);
    expect(session?.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("constraints", () => {
  const loyer = W.lines.find((l) => l.name === "Loyer") as Line;
  const loyerTx = (id: Id, deletedAt: string | null = null) => ({
    id,
    type: "expense" as const,
    amount: 78000,
    date: "2027-01-05" as Transaction["date"],
    countsFor: null,
    accountId: loyer.defaultAccountId as Id,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: loyer.id,
    description: null,
    paidFromPotId: null,
    beforePocket: false,
    source: "automatic" as const,
    occurrenceMonth: "2027-01" as Transaction["occurrenceMonth"],
    deletedAt,
    clientOpId: null,
  });

  beforeAll(async () => {
    await seedExampleWorld(t.db);
  });

  it("allows one live automatic entry per line and occurrence month", async () => {
    await t.db.insert(s.transactions).values(loyerTx(newId()));
    expect(
      await pgErrorCode(t.db.insert(s.transactions).values(loyerTx(newId()))),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("lets a deleted automatic entry be replaced", async () => {
    const live = await t.db
      .select({ id: s.transactions.id })
      .from(s.transactions)
      .where(
        and(
          eq(s.transactions.lineId, loyer.id),
          eq(s.transactions.occurrenceMonth, "2027-01" as never),
          isNull(s.transactions.deletedAt),
        ),
      );
    expect(live).toHaveLength(1);
    await t.db
      .update(s.transactions)
      .set({ deletedAt: "2027-01-06T10:00:00.000Z" })
      .where(eq(s.transactions.id, live[0]?.id as Id));
    await t.db.insert(s.transactions).values(loyerTx(newId()));
    expect(
      await t.db.$count(
        s.transactions,
        and(
          eq(s.transactions.lineId, loyer.id),
          eq(s.transactions.occurrenceMonth, "2027-01" as never),
        ),
      ),
    ).toBe(2);
  });

  it("allows several manual entries on the same line and month", async () => {
    const manual = { ...loyerTx(newId()), source: "manual" as const };
    await t.db.insert(s.transactions).values(manual);
    await t.db.insert(s.transactions).values({ ...manual, id: newId() });
  });

  it("rejects a second override for the same line and month", async () => {
    const o = { lineId: loyer.id, month: "2027-02" as never, amount: 0 };
    await t.db.insert(s.lineOverrides).values({ id: newId(), ...o });
    expect(
      await pgErrorCode(
        t.db.insert(s.lineOverrides).values({ id: newId(), ...o }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("round-trips a bigint amount as a JS number", async () => {
    const big = 9_007_199_254_740_991; // Number.MAX_SAFE_INTEGER cents
    const id = newId();
    await t.db.insert(s.lineOverrides).values({
      id,
      lineId: loyer.id,
      month: "2027-03" as never,
      amount: big,
    });
    const [row] = await t.db
      .select({ amount: s.lineOverrides.amount })
      .from(s.lineOverrides)
      .where(eq(s.lineOverrides.id, id));
    expect(row?.amount).toBe(big);
    expect(typeof row?.amount).toBe("number");
    const pgType = await t.db.execute<{ type: string }>(
      sql`select pg_typeof(amount)::text as type from line_overrides limit 1`,
    );
    expect(pgType[0]?.type).toBe("bigint");
  });

  it("keeps tag names unique regardless of case", async () => {
    expect(
      await pgErrorCode(
        t.db.insert(s.tags).values({ id: newId(), name: "anniversaire léa" }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("keeps settings a single row", async () => {
    expect(
      await pgErrorCode(
        t.db.insert(s.settings).values({
          ...W.settings,
          id: newId(),
        }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("keeps one start rule per month and one close per month", async () => {
    expect(
      await pgErrorCode(
        t.db
          .insert(s.monthStartRules)
          .values({ id: newId(), ...(W.rules[0] as (typeof W.rules)[number]) }),
      ),
    ).toBe(UNIQUE_VIOLATION);
    const nov = W.closes.at(-1) as MonthClose;
    expect(
      await pgErrorCode(
        t.db.insert(s.monthCloses).values({ ...nov, id: newId() }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("refuses to delete an account still referenced", async () => {
    expect(
      await pgErrorCode(
        t.db
          .delete(s.accounts)
          .where(eq(s.accounts.id, loyer.defaultAccountId as Id)),
      ),
    ).toBe(RESTRICT_VIOLATION);
  });

  it("unlinks transactions when their line is deleted", async () => {
    const line = W.lines.find((l) => l.name === "Coiffeur") as Line;
    const id = newId();
    await t.db.insert(s.transactions).values({
      ...loyerTx(id),
      source: "manual",
      occurrenceMonth: null,
      lineId: line.id,
      amount: 2500,
    });
    await t.db.delete(s.lines).where(eq(s.lines.id, line.id));
    const [row] = await t.db
      .select({ lineId: s.transactions.lineId })
      .from(s.transactions)
      .where(eq(s.transactions.id, id));
    expect(row?.lineId).toBeNull();
  });

  // plan.md: « Supprimer « Courses » ? Ses opérations passeront hors plan ».
  // A line with history must stay deletable.
  it("drops a line's overrides with it", async () => {
    const line = W.lines.find((l) => l.name === "Animaux") as Line;
    // « Pas ce mois-ci »: a skip is an override of 0.
    const id = newId();
    await t.db
      .insert(s.lineOverrides)
      .values({ id, lineId: line.id, month: "2027-01" as never, amount: 0 });
    await t.db.delete(s.lines).where(eq(s.lines.id, line.id));
    expect(await t.db.$count(s.lineOverrides, eq(s.lineOverrides.id, id))).toBe(
      0,
    );
  });

  it("keeps a carried entry, unlinked, when its line is deleted", async () => {
    // The seeded +30 € Cadeaux rollover into décembre stays in the budget.
    const cadeaux = W.lines.find((l) => l.name === "Cadeaux") as Line;
    const rollover = W.carried.find(
      (c) => c.lineId === cadeaux.id,
    ) as CarriedEntry;
    expect(rollover).toBeDefined();
    await t.db.delete(s.lines).where(eq(s.lines.id, cadeaux.id));
    const [row] = await t.db
      .select({
        lineId: s.carriedEntries.lineId,
        amount: s.carriedEntries.amount,
      })
      .from(s.carriedEntries)
      .where(eq(s.carriedEntries.id, rollover.id));
    expect(row).toEqual({ lineId: null, amount: 3000 });
  });

  it("drops a transaction's tag links with it", async () => {
    const [link] = await t.db
      .select()
      .from(s.transactionTags)
      .orderBy(asc(s.transactionTags.transactionId));
    expect(link).toBeDefined();
    const txId = link?.transactionId as Id;
    await t.db
      .delete(s.pendingTransfers)
      .where(eq(s.pendingTransfers.sourceTransactionId, txId));
    await t.db.delete(s.transactions).where(eq(s.transactions.id, txId));
    expect(
      await t.db.$count(
        s.transactionTags,
        eq(s.transactionTags.transactionId, txId),
      ),
    ).toBe(0);
  });

  it("rejects a non-positive amount except on adjustments", async () => {
    const base = {
      ...loyerTx(newId()),
      source: "manual" as const,
      occurrenceMonth: null,
    };
    expect(
      await pgErrorCode(
        t.db.insert(s.transactions).values({ ...base, amount: -500 }),
      ),
    ).toBe(CHECK_VIOLATION);
    await t.db.insert(s.transactions).values({
      ...base,
      id: newId(),
      type: "adjustment",
      lineId: null,
      amount: -500,
    });
  });
});

// patterns.md, Confirmations: a pot can be deleted once it is empty and
// nothing is à reprendre. Its money history stays on the accounts; only the
// link to the pot goes. Lines that feed or draw on it are plan settings and
// must be moved or archived first.
describe("deleting a pot", () => {
  const voyage = W.pots.find((p) => p.name === "Voyage") as Pot;

  beforeAll(async () => {
    await seedExampleWorld(t.db);
  });

  it("is refused while a line still feeds it", async () => {
    expect(
      await pgErrorCode(t.db.delete(s.pots).where(eq(s.pots.id, voyage.id))),
    ).toBe(RESTRICT_VIOLATION);
  });

  it("keeps its transactions and pending transfers, unlinked", async () => {
    const mentions = (rows: { id: Id }[]) => rows.map((r) => r.id).sort();
    const txIds = mentions(
      W.transactions.filter(
        (x) =>
          x.potId === voyage.id ||
          x.toPotId === voyage.id ||
          x.paidFromPotId === voyage.id,
      ),
    );
    const ptIds = mentions(
      W.pendingTransfers.filter(
        (p) => p.fromPotId === voyage.id || p.toPotId === voyage.id,
      ),
    );
    expect(txIds.length).toBeGreaterThan(0);
    expect(ptIds.length).toBeGreaterThan(0);

    await t.db.delete(s.lines).where(eq(s.lines.potId, voyage.id));
    await t.db.delete(s.lines).where(eq(s.lines.paidFromPotId, voyage.id));
    await t.db.delete(s.pots).where(eq(s.pots.id, voyage.id));

    const txs = await t.db.select().from(s.transactions);
    for (const id of txIds) {
      const row = txs.find((x) => x.id === id);
      expect(row).toBeDefined();
      expect([row?.potId, row?.toPotId, row?.paidFromPotId]).toEqual([
        null,
        null,
        null,
      ]);
    }
    const pts = await t.db.select().from(s.pendingTransfers);
    for (const id of ptIds) {
      const row = pts.find((p) => p.id === id);
      expect(row).toBeDefined();
      expect([row?.fromPotId, row?.toPotId]).toEqual([null, null]);
    }
  });
});

// roadmap §2.2: soft-deleted transactions are purged after 30 days. A pending
// transfer pointing at one must not block the purge.
describe("purging a transaction", () => {
  beforeAll(async () => {
    await seedExampleWorld(t.db);
  });

  it("unlinks the pending transfer that points at it", async () => {
    const pt = W.pendingTransfers.find(
      (p) => p.sourceTransactionId !== null,
    ) as PendingTransfer;
    expect(pt).toBeDefined();
    await t.db
      .delete(s.transactions)
      .where(eq(s.transactions.id, pt.sourceTransactionId as Id));
    const [row] = await t.db
      .select({ source: s.pendingTransfers.sourceTransactionId })
      .from(s.pendingTransfers)
      .where(eq(s.pendingTransfers.id, pt.id));
    expect(row).toEqual({ source: null });
  });
});
