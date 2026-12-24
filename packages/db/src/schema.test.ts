// The v1 data model (roadmap §2.2) against a real Postgres: constraints, type
// mapping, and the example-world seed.
import {
  type Account,
  type CarriedEntry,
  type CheckIn,
  type ClosedMonthEdit,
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
import { and, asc, eq, isNull, isTable } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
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
import { devWorld, seedExampleWorld } from "./seed";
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
// The seed stores the world with novembre's rows (`devWorld`).
const baselineTransactions = devWorld.transactions.filter(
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
    // `monthStart` (an account's own month) and `starred` (Home's account
    // pages) have no column: they live in the sealed records only.
    expectTypeOf<typeof s.accounts.$inferSelect>().toEqualTypeOf<
      Omit<Account, "monthStart" | "starred">
    >();
    expectTypeOf<typeof s.pots.$inferSelect>().toEqualTypeOf<Pot>();
    expectTypeOf<typeof s.groups.$inferSelect>().toEqualTypeOf<Group>();
    // Subscription reminders, price history and pause information are sealed
    // only, as are D14's own icon and surprises flag. Custom payment
    // positions exist only in the sealed store. The legacy database
    // follows the budget calendar, with no account-specific changes.
    expectTypeOf<typeof s.lines.$inferSelect>().toEqualTypeOf<
      Omit<
        Line,
        | "instalmentOverrideIds"
        | "renewalReminder"
        | "previousPrice"
        | "priceChangedOn"
        | "stoppedDebit"
        | "icon"
        | "catchesUnplanned"
        | "undated"
      >
    >();
    expectTypeOf<typeof s.lineOverrides.$inferSelect>().toEqualTypeOf<
      Omit<LineOverride, "instalmentIndex" | "instalmentEdited">
    >();
    // A manual edit and its rank live only in a sealed record. Responses
    // without either field must still validate on the legacy route.
    expectTypeOf<
      Pick<LineOverride, "instalmentEdited" | "instalmentIndex">
    >().toEqualTypeOf<{
      instalmentEdited?: true | undefined;
      instalmentIndex?: number | undefined;
    }>();
    expectTypeOf<typeof s.lines.$inferSelect>().toExtend<Line>();
    expectTypeOf<
      typeof s.lineOverrides.$inferSelect
    >().toExtend<LineOverride>();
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
    // `lateChangesIn` has no column: the legacy store never froze late
    // changes (local-first's import rebuilds them). Nor has D14's
    // `leftoverSplit` (derived by `leftoverSplitOf` when absent).
    expectTypeOf<typeof s.monthCloses.$inferSelect>().toEqualTypeOf<
      Omit<MonthClose, "lateChangesIn" | "leftoverSplit">
    >();
    expectTypeOf<typeof s.checkIns.$inferSelect>().toEqualTypeOf<CheckIn>();
    expectTypeOf<
      typeof s.closedMonthEdits.$inferSelect
    >().toEqualTypeOf<ClosedMonthEdit>();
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
    // Ordinateur and its two payments are left out; novembre's 23 rows are in.
    expect(W.lines.length - excluded.size).toBe(19);
    expect(baselineTransactions.length).toBe(19 + 23);
  });

  it("reads back exactly the fixture objects", async () => {
    const db = t.db;
    expect(await db.select().from(s.settings)).toEqual([W.settings]);
    expect(
      (await db.select().from(s.monthStartRules)).map(
        ({ fromMonth, startDay }) => ({ fromMonth, startDay }),
      ),
    ).toEqual(W.rules);
    // No `monthStart` column: the web's legacy services read it as `[]`.
    const accountRows = await db.select().from(s.accounts);
    expect(
      byId(accountRows.map((a) => ({ ...a, monthStart: [], starred: false }))),
    ).toEqual(byId(W.accounts));
    expect(byId(await db.select().from(s.pots))).toEqual(byId(W.pots));
    expect(byId(await db.select().from(s.groups))).toEqual(byId(W.groups));
    // No `icon` column on lines: a line's own icon lives in the local-first
    // store only, the legacy table keeps its group's (AUDIT/decisions.md D16.24).
    expect(byId(await db.select().from(s.lines))).toEqual(
      byId(
        W.lines
          .filter((l) => !excluded.has(l.id))
          .map(({ icon: _icon, ...l }) => l),
      ),
    );
    expect(byId(await db.select().from(s.tags))).toEqual(byId(W.tags));
    expect(byId(await db.select().from(s.pendingTransfers))).toEqual(
      byId(W.pendingTransfers),
    );
    expect(byId(await db.select().from(s.carriedEntries))).toEqual(
      byId(W.carried),
    );
    // No `lateChangesIn` column: the web's legacy services read it as `{}`.
    const closeRows = await db.select().from(s.monthCloses);
    expect(byId(closeRows.map((c) => ({ ...c, lateChangesIn: {} })))).toEqual(
      byId(W.closes),
    );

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

  it("is idempotent", async () => {
    await seedExampleWorld(t.db);
    expect(await t.db.$count(s.transactions)).toBe(baselineTransactions.length);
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
    name: null,
    emoji: null,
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

// ---- local-first (plan, Task K1 Step 1; design §5.4, §9) ----

const tables = (Object.values(s) as unknown[]).filter((v): v is PgTable =>
  isTable(v),
);
const config = (name: string) => {
  const table = tables.find((x) => getTableConfig(x).name === name);
  if (!table) throw new Error(`no table ${name}`);
  return getTableConfig(table);
};
const columnNames = (cols: { name: string }[]) => cols.map((c) => c.name);
function primaryKeyOf(name: string): string[] {
  const c = config(name);
  const composite = c.primaryKeys[0];
  if (composite) return columnNames(composite.columns);
  return columnNames(c.columns.filter((col) => col.primary));
}

/** The 16 tables of v1 (roadmap §2.2) and Phase 6: read-only now, dropped by cleanup-docs. */
const LEGACY_TABLES = [
  "accounts",
  "settings",
  "month_start_rules",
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
  "sync_ops",
];
const SERVER_TABLES = [
  "users",
  "identities",
  "sessions",
  "auth_attempts",
  "pockets",
  "pocket_members",
  "devices",
  "sync_records",
  "sync_parts",
  "key_envelopes",
  "pairings",
  "deletion_journal",
  "revoked_sessions",
];

describe("local-first tables: keys and foreign keys", () => {
  it("the schema is the legacy tables plus the server's, nothing else", () => {
    expect(tables.map((x) => getTableConfig(x).name).sort()).toEqual(
      [...LEGACY_TABLES, ...SERVER_TABLES].sort(),
    );
  });

  it("no legacy domain table gains pocket_id", () => {
    for (const name of LEGACY_TABLES) {
      expect(columnNames(config(name).columns), name).not.toContain(
        "pocket_id",
      );
    }
  });

  it("each new table has its primary key", () => {
    expect(
      Object.fromEntries(SERVER_TABLES.map((n) => [n, primaryKeyOf(n)])),
    ).toEqual({
      users: ["id"],
      identities: ["id"],
      sessions: ["id"],
      auth_attempts: ["id"],
      pockets: ["id"],
      pocket_members: ["pocket_id", "user_id"],
      devices: ["id"],
      sync_parts: ["device_id", "part"],
      sync_records: ["pocket_id", "slot"],
      key_envelopes: ["pocket_id", "kind", "epoch"],
      pairings: ["id"],
      deletion_journal: ["user_id"],
      revoked_sessions: ["token_hash"],
    });
  });

  it("each foreign key points where it should, with its delete rule", () => {
    const fks = SERVER_TABLES.flatMap((name) =>
      config(name).foreignKeys.map((fk) => {
        const ref = fk.reference();
        return [
          `${name}.${columnNames(ref.columns).join(",")}`,
          `${getTableConfig(ref.foreignTable).name}.${columnNames(ref.foreignColumns).join(",")}`,
          fk.onDelete,
        ];
      }),
    );
    expect(fks.sort()).toEqual(
      [
        ["identities.user_id", "users.id", "cascade"],
        ["sessions.user_id", "users.id", "cascade"],
        ["sessions.device_id", "devices.id", "cascade"],
        ["pockets.home_device_id", "devices.id", "set null"],
        ["pockets.pending_key_device_id", "devices.id", "set null"],
        ["pocket_members.pocket_id", "pockets.id", "cascade"],
        ["pocket_members.user_id", "users.id", "cascade"],
        ["devices.pocket_id", "pockets.id", "cascade"],
        ["devices.user_id", "users.id", "cascade"],
        ["sync_records.pocket_id", "pockets.id", "cascade"],
        ["sync_parts.device_id", "devices.id", "cascade"],
        ["sync_parts.pocket_id", "pockets.id", "cascade"],
        ["sync_records.device_id", "devices.id", "set null"],
        ["key_envelopes.pocket_id", "pockets.id", "cascade"],
        ["key_envelopes.written_by", "devices.id", "set null"],
        ["pairings.pocket_id", "pockets.id", "cascade"],
        ["pairings.created_by_device", "devices.id", "cascade"],
        ["revoked_sessions.device_id", "devices.id", "cascade"],
      ].sort(),
    );
  });

  it("the relay pages by (pocket_id, seq); an identity is unique per provider and subject", () => {
    const seqIndex = config("sync_records").indexes.find(
      (i) => i.config.name === "sync_records_pocket_seq_idx",
    );
    expect(
      seqIndex?.config.columns.map((c) => (c as { name: string }).name),
    ).toEqual(["pocket_id", "seq"]);
    const identityKey = config("identities").indexes.find(
      (i) => i.config.name === "identities_provider_subject_key",
    );
    expect(identityKey?.config.unique).toBe(true);
  });
});

describe("local-first tables against Postgres", () => {
  const bytes = (...xs: number[]) => new Uint8Array(xs);
  const slot = (n: number) => new Uint8Array(16).fill(n);

  /** A user with a Pocket, its membership and one Android device. */
  async function world(email = "owner@example.fr") {
    const [user] = await t.db
      .insert(s.users)
      .values({ email, name: "Owner", pictureUrl: null })
      .returning();
    const [pocket] = await t.db.insert(s.pockets).values({}).returning();
    if (!user || !pocket) throw new Error("insert failed");
    await t.db
      .insert(s.pocketMembers)
      .values({ pocketId: pocket.id, userId: user.id });
    const [device] = await t.db
      .insert(s.devices)
      .values({
        pocketId: pocket.id,
        userId: user.id,
        platform: "android",
        label: "Pixel 8",
        publicKey: new Uint8Array(32).fill(7),
      })
      .returning();
    if (!device) throw new Error("insert failed");
    return { user, pocket, device };
  }

  it("a new Pocket syncs to the cloud, epoch 1, cursor 0, no home", async () => {
    const { pocket } = await world();
    expect(pocket).toMatchObject({
      syncMode: "cloud",
      homeDeviceId: null,
      keyEpoch: 1,
      pendingKeyEpoch: null,
      lastSeq: 0,
    });
  });

  it("one identity per provider and subject", async () => {
    const { user } = await world();
    const identity = {
      userId: user.id,
      provider: "google" as const,
      subject: "sub-123",
      emailAtLink: "owner@example.fr",
    };
    await t.db.insert(s.identities).values(identity);
    expect(await pgErrorCode(t.db.insert(s.identities).values(identity))).toBe(
      UNIQUE_VIOLATION,
    );
    await t.db.insert(s.identities).values({ ...identity, provider: "dev" });
  });

  it("one membership per Pocket and user; one session per token hash", async () => {
    const { user, pocket } = await world();
    expect(
      await pgErrorCode(
        t.db
          .insert(s.pocketMembers)
          .values({ pocketId: pocket.id, userId: user.id }),
      ),
    ).toBe(UNIQUE_VIOLATION);
    const session = {
      userId: user.id,
      tokenHash: "a".repeat(64),
      client: "web" as const,
      expiresAt: new Date("2027-01-11T10:00:00Z"),
    };
    await t.db.insert(s.sessions).values(session);
    expect(await pgErrorCode(t.db.insert(s.sessions).values(session))).toBe(
      UNIQUE_VIOLATION,
    );
  });

  it("sync_records: one row per Pocket and slot, bytes kept as they are, size checked", async () => {
    const a = await world();
    const b = await world("other@example.fr");
    const row = {
      pocketId: a.pocket.id,
      slot: slot(1),
      epoch: 1,
      hlc: `1797000000000-0001-${a.device.id}`,
      deviceId: a.device.id,
      seq: 1,
      blob: bytes(0, 1, 2, 254, 255),
      size: 5,
    };
    await t.db.insert(s.syncRecords).values(row);
    expect(await pgErrorCode(t.db.insert(s.syncRecords).values(row))).toBe(
      UNIQUE_VIOLATION,
    );
    // The same slot in another Pocket is another row.
    await t.db
      .insert(s.syncRecords)
      .values({ ...row, pocketId: b.pocket.id, deviceId: b.device.id });
    const [stored] = await t.db
      .select()
      .from(s.syncRecords)
      .where(
        and(
          eq(s.syncRecords.pocketId, a.pocket.id),
          eq(s.syncRecords.slot, slot(1)),
        ),
      );
    expect(stored?.blob).toEqual(bytes(0, 1, 2, 254, 255));
    expect(stored?.slot).toEqual(slot(1));
    expect(stored?.seq).toBe(1);
    expect(
      await pgErrorCode(
        t.db.insert(s.syncRecords).values({ ...row, slot: slot(2), size: 4 }),
      ),
    ).toBe(CHECK_VIOLATION);
  });

  it("key_envelopes: one per Pocket, kind and epoch", async () => {
    const { pocket } = await world();
    const env = { pocketId: pocket.id, kind: "recovery" as const, epoch: 1 };
    await t.db.insert(s.keyEnvelopes).values({ ...env, blob: bytes(1) });
    expect(
      await pgErrorCode(
        t.db.insert(s.keyEnvelopes).values({ ...env, blob: bytes(2) }),
      ),
    ).toBe(UNIQUE_VIOLATION);
    await t.db
      .insert(s.keyEnvelopes)
      .values({ ...env, epoch: 2, blob: bytes(3) });
  });

  it("a device belongs to an existing Pocket", async () => {
    const { user } = await world();
    expect(
      await pgErrorCode(
        t.db.insert(s.devices).values({
          pocketId: newId(),
          userId: user.id,
          platform: "web",
          label: "Firefox sur Mac",
          publicKey: new Uint8Array(32),
        }),
      ),
    ).toBe("23503");
  });

  it("deleting a user removes identities, sessions, memberships and devices; the Pocket and the journal stay", async () => {
    const { user, pocket, device } = await world();
    await t.db.insert(s.identities).values({
      userId: user.id,
      provider: "google",
      subject: `sub-${user.id}`,
      emailAtLink: user.email,
    });
    await t.db.insert(s.sessions).values({
      userId: user.id,
      deviceId: device.id,
      tokenHash: `h-${user.id}`,
      client: "mobile",
      expiresAt: new Date("2027-12-12T10:00:00Z"),
    });
    await t.db
      .insert(s.deletionJournal)
      .values({ userId: user.id, purgedAt: new Date() });
    await t.db.delete(s.users).where(eq(s.users.id, user.id));

    const count = async (table: PgTable, where: ReturnType<typeof eq>) =>
      (await t.db.select().from(table).where(where)).length;
    expect(await count(s.identities, eq(s.identities.userId, user.id))).toBe(0);
    expect(await count(s.sessions, eq(s.sessions.userId, user.id))).toBe(0);
    expect(
      await count(s.pocketMembers, eq(s.pocketMembers.userId, user.id)),
    ).toBe(0);
    expect(await count(s.devices, eq(s.devices.userId, user.id))).toBe(0);
    // Cascades run parent to child only: the purge deletes the Pocket itself.
    expect(await count(s.pockets, eq(s.pockets.id, pocket.id))).toBe(1);
    expect(
      await count(s.deletionJournal, eq(s.deletionJournal.userId, user.id)),
    ).toBe(1);
  });

  it("deleting a Pocket removes its devices, records, envelopes, pairings, members and their devices' sessions", async () => {
    const { user, pocket, device } = await world();
    await t.db
      .update(s.pockets)
      .set({ syncMode: "local", homeDeviceId: device.id })
      .where(eq(s.pockets.id, pocket.id));
    await t.db.insert(s.syncRecords).values({
      pocketId: pocket.id,
      slot: slot(9),
      epoch: 1,
      hlc: `1797000000000-0001-${device.id}`,
      deviceId: device.id,
      seq: 1,
      blob: bytes(1, 2),
      size: 2,
    });
    await t.db.insert(s.keyEnvelopes).values({
      pocketId: pocket.id,
      kind: "recovery",
      epoch: 1,
      blob: bytes(1),
    });
    await t.db.insert(s.pairings).values({
      pocketId: pocket.id,
      createdByDevice: device.id,
      expiresAt: new Date("2026-12-12T10:05:00Z"),
    });
    await t.db.insert(s.sessions).values({
      userId: user.id,
      deviceId: device.id,
      tokenHash: `p-${pocket.id}`,
      client: "web",
      expiresAt: new Date("2027-01-11T10:00:00Z"),
    });

    await t.db.delete(s.pockets).where(eq(s.pockets.id, pocket.id));

    const left = async (table: PgTable, where: ReturnType<typeof eq>) =>
      (await t.db.select().from(table).where(where)).length;
    expect(await left(s.devices, eq(s.devices.pocketId, pocket.id))).toBe(0);
    expect(
      await left(s.syncRecords, eq(s.syncRecords.pocketId, pocket.id)),
    ).toBe(0);
    expect(
      await left(s.keyEnvelopes, eq(s.keyEnvelopes.pocketId, pocket.id)),
    ).toBe(0);
    expect(await left(s.pairings, eq(s.pairings.pocketId, pocket.id))).toBe(0);
    expect(
      await left(s.pocketMembers, eq(s.pocketMembers.pocketId, pocket.id)),
    ).toBe(0);
    expect(await left(s.sessions, eq(s.sessions.deviceId, device.id))).toBe(0);
    expect(await left(s.users, eq(s.users.id, user.id))).toBe(1);
  });

  it("deleting a device row unsets the home device and the records' last writer", async () => {
    const { pocket, device } = await world();
    await t.db
      .update(s.pockets)
      .set({ syncMode: "local", homeDeviceId: device.id })
      .where(eq(s.pockets.id, pocket.id));
    await t.db.insert(s.syncRecords).values({
      pocketId: pocket.id,
      slot: slot(3),
      epoch: 1,
      hlc: `1797000000000-0001-${device.id}`,
      deviceId: device.id,
      seq: 1,
      blob: bytes(1),
      size: 1,
    });
    await t.db.delete(s.devices).where(eq(s.devices.id, device.id));
    const [p] = await t.db
      .select()
      .from(s.pockets)
      .where(eq(s.pockets.id, pocket.id));
    expect(p?.homeDeviceId).toBeNull();
    const [r] = await t.db
      .select()
      .from(s.syncRecords)
      .where(eq(s.syncRecords.pocketId, pocket.id));
    expect(r?.deviceId).toBeNull();
  });
});
