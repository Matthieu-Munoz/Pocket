// POST sync (phase 2 plan, Task S2 and Decisions after wave 2a): the phone's
// queue applied in order through the transactions service, each op's result
// recorded in `sync_ops` with its write, so a resent op (or the same batch
// twice at once) writes once and answers the same results.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  SCHEMA_MESSAGES,
  type SyncOp,
  type TransactionUpsert,
  transactionUpsertSchema,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { z } from "zod";
import { pgCode } from "@/server/api";
import { insertBaselineWorld } from "./baseline.fixture";
import { runSync, SYNC_LOCK_KEY } from "./sync";
import { getTransaction, upsertTransaction } from "./transactions";

// Ids whose upsert throws a plain Error (a bug, a lost connection): not a
// ServiceError, not a Postgres data or constraint error.
const failing = vi.hoisted(() => new Set<string>());
// Ids whose upsert throws this Postgres-shaped error (drizzle wraps it in `cause`).
const pgFailing = vi.hoisted(() => new Map<string, string>());
vi.mock("./transactions", async (importOriginal) => {
  const real = await importOriginal<typeof import("./transactions")>();
  return {
    ...real,
    upsertTransaction: (
      ...args: Parameters<typeof real.upsertTransaction>
    ): ReturnType<typeof real.upsertTransaction> => {
      if (failing.has(args[1])) {
        return Promise.reject(new Error("Connection terminated"));
      }
      const code = pgFailing.get(args[1]);
      if (code) {
        return Promise.reject(
          Object.assign(new Error("Failed query"), { cause: { code } }),
        );
      }
      return real.upsertTransaction(...args);
    },
  };
});

const A = exampleIds.accounts;
const L = exampleIds.lines;
const today = "2026-12-10" as IsoDate;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  failing.clear();
  pgFailing.clear();
  await insertBaselineWorld(t.db);
});

const body = (
  fields: Partial<z.input<typeof transactionUpsertSchema>> = {},
): TransactionUpsert =>
  transactionUpsertSchema.parse({
    type: "expense",
    amount: 1290,
    date: today,
    accountId: A.compteCourant,
    lineId: L.animaux,
    description: "Croquettes",
    tags: ["Chat"],
    ...fields,
  });

const upsert = (id: Id, fields?: Parameters<typeof body>[0]): SyncOp => ({
  opId: newId(),
  kind: "tx.upsert",
  id,
  body: body(fields),
});
const del = (id: Id): SyncOp => ({ opId: newId(), kind: "tx.delete", id });
const restore = (id: Id): SyncOp => ({ opId: newId(), kind: "tx.restore", id });

const sync = (ops: SyncOp[]) => runSync(t.db, ops, { today });

async function ledger(): Promise<{ opId: Id; result: unknown }[]> {
  return t.db
    .select({ opId: schema.syncOps.opId, result: schema.syncOps.result })
    .from(schema.syncOps)
    .orderBy(schema.syncOps.receivedAt, schema.syncOps.id);
}

/** Runs `statement` in a transaction kept open until `release()`. */
function hold(statement: ReturnType<typeof sql>) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let ready!: () => void;
  const isReady = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const done = t.db.transaction(async (tx) => {
    await tx.execute(statement);
    ready();
    await released;
  });
  return {
    ready: isReady,
    release: async () => {
      release();
      await done;
    },
  };
}

/** `promise`, or a rejection after `ms`: a test that would hang fails instead. */
function within<T>(ms: number, promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Still waiting after ${ms} ms`)), ms),
    ),
  ]);
}

async function rowsWithId(id: Id) {
  return t.db
    .select()
    .from(schema.transactions)
    .where(sql`${schema.transactions.id} = ${id}`);
}

describe("runSync: applying the queue", () => {
  it("applies the ops in order through the transactions service", async () => {
    const id = newId();
    const ops = [
      upsert(id),
      upsert(id, { amount: 1490 }),
      del(id),
      restore(id),
    ];
    const { results } = await sync(ops);
    expect(results).toEqual(ops.map((o) => ({ opId: o.opId, status: "ok" })));
    const tx = await getTransaction(t.db, id);
    expect(tx).toMatchObject({
      amount: 1490,
      deletedAt: null,
      tags: ["Chat"],
      // The last op that changed it.
      clientOpId: ops[3]?.opId,
    });
  });

  it("tx.upsert stores the op's id as the row's clientOpId", async () => {
    const id = newId();
    const op = upsert(id, { clientOpId: newId() });
    await sync([op]);
    expect((await getTransaction(t.db, id))?.clientOpId).toBe(op.opId);
  });

  it("records each op's id and result in sync_ops", async () => {
    const id = newId();
    const ops = [upsert(id), del(newId())];
    const { results } = await sync(ops);
    expect(await ledger()).toEqual(
      results.map((r) => ({ opId: r.opId, result: r })),
    );
  });

  it("an empty batch answers no results", async () => {
    expect(await sync([])).toEqual({ results: [] });
  });
});

describe("runSync: the same op twice", () => {
  it("a resent op answers its stored result without writing again", async () => {
    const id = newId();
    const ops = [upsert(id), upsert(newId(), { date: "2999-01-01" })];
    const first = await sync(ops);
    // Changed on the web meanwhile: the replay must not write over it.
    await upsertTransaction(t.db, id, body({ amount: 2000 }), { today });
    const before = await getTransaction(t.db, id);

    const second = await sync(ops);
    expect(second).toEqual(first);
    expect(await getTransaction(t.db, id)).toEqual(before);
    expect(await ledger()).toHaveLength(2);
  });

  it("a resent delete doesn't delete the row restored meanwhile", async () => {
    const id = newId();
    await sync([upsert(id)]);
    const deletion = del(id);
    await sync([deletion]);
    await sync([restore(id)]);
    const { results } = await sync([deletion]);
    expect(results).toEqual([{ opId: deletion.opId, status: "ok" }]);
    expect((await getTransaction(t.db, id))?.deletedAt).toBeNull();
  });

  it("two identical batches at once: one row each, the same results both times", async () => {
    const ids = [newId(), newId(), newId()];
    const ops = ids.map((id, i) => upsert(id, { amount: 1000 + i }));
    ops.push(del(ids[1] as Id));
    const [a, b] = await Promise.all([sync(ops), sync(ops)]);
    expect(a).toEqual(b);
    expect(a.results.every((r) => r.status === "ok")).toBe(true);
    for (const id of ids) expect(await rowsWithId(id)).toHaveLength(1);
    expect(
      (await getTransaction(t.db, ids[1] as Id))?.deletedAt,
    ).not.toBeNull();
    expect(await ledger()).toHaveLength(ops.length);
  });
});

describe("runSync: rejected ops", () => {
  it("a rejected op answers its code and French reason; the next ops still run", async () => {
    const later = newId();
    const ops = [
      upsert(newId(), { date: "2999-01-01" }),
      upsert(newId(), { accountId: newId() }),
      upsert(later),
    ];
    const { results } = await sync(ops);
    expect(results).toEqual([
      {
        opId: ops[0]?.opId,
        status: "rejected",
        code: "invalid",
        reason: VALIDATION_MESSAGES.futureDate,
      },
      {
        opId: ops[1]?.opId,
        status: "rejected",
        code: "not_found",
        reason: ERROR_MESSAGES.not_found,
      },
      { opId: ops[2]?.opId, status: "ok" },
    ]);
    expect(await getTransaction(t.db, later)).not.toBeNull();
  });

  it("tx.delete or tx.restore of an id the server doesn't have: not_found", async () => {
    const ops = [del(newId()), restore(newId())];
    const { results } = await sync(ops);
    for (const [i, op] of ops.entries()) {
      expect(results[i]).toEqual({
        opId: op.opId,
        status: "rejected",
        code: "not_found",
        reason: ERROR_MESSAGES.not_found,
      });
    }
  });

  // due.validate and due.skip are applied since phase 3 (due.test.ts),
  // transfer.done since phase 4 (transfers.test.ts).
  it("transfer.done is applied and recorded", async () => {
    const ops: SyncOp[] = [
      {
        opId: newId(),
        kind: "transfer.done",
        id: exampleIds.pendingTransfers.voyageBilletsDeTrain,
        body: { date: today },
      },
    ];
    const { results } = await sync(ops);
    expect(results).toEqual(ops.map((o) => ({ opId: o.opId, status: "ok" })));
    expect(await ledger()).toHaveLength(1);
  });

  it("kinds the server doesn't know answer invalid, unsupported, and aren't recorded", async () => {
    const ops = [
      {
        opId: newId(),
        kind: "transfer.teleport",
        id: exampleIds.pendingTransfers.voyageBilletsDeTrain,
        body: { date: today },
      },
    ];
    const { results } = await runSync(t.db, ops, { today });
    expect(results).toEqual(
      ops.map((o) => ({
        opId: o.opId,
        status: "rejected",
        code: "invalid",
        reason: "unsupported",
      })),
    );
    expect(await ledger()).toEqual([]);
  });

  it("an op its schema refuses is rejected alone, with the schema's message", async () => {
    const id = newId();
    const bad = {
      opId: newId(),
      kind: "tx.upsert",
      id: newId(),
      body: { ...body(), amount: 0 },
    };
    const unknownKind = { opId: newId(), kind: "tx.teleport", id: newId() };
    const ok = upsert(id);
    const { results } = await runSync(t.db, [bad, unknownKind, ok], { today });
    expect(results).toEqual([
      {
        opId: bad.opId,
        status: "rejected",
        code: "invalid",
        reason: SCHEMA_MESSAGES.amountNotPositive,
      },
      {
        opId: unknownKind.opId,
        status: "rejected",
        code: "invalid",
        reason: "unsupported",
      },
      { opId: ok.opId, status: "ok" },
    ]);
    expect(await getTransaction(t.db, id)).not.toBeNull();
  });
});

describe("runSync: an expense's name and emoji (owner round, Task A2)", () => {
  const named = { lineId: null, name: "Pharmacie", emoji: "💊" };

  it("tx.upsert with both stores both; an op without either key (an old phone) stores null", async () => {
    const id = newId();
    const first = upsert(id, named);
    const { results } = await sync([first]);
    expect(results).toEqual([{ opId: first.opId, status: "ok" }]);
    expect(await getTransaction(t.db, id)).toMatchObject({
      lineId: null,
      name: "Pharmacie",
      emoji: "💊",
    });

    // Queued before the update: its body has neither key.
    const { name: _n, emoji: _e, ...oldBody } = body(named);
    const old = { opId: newId(), kind: "tx.upsert", id, body: oldBody };
    const second = await runSync(t.db, [old], { today });
    expect(second.results).toEqual([{ opId: old.opId, status: "ok" }]);
    expect(await getTransaction(t.db, id)).toMatchObject({
      name: null,
      emoji: null,
    });
  });

  it("an emoji outside the list, or a name on a transfer, is rejected alone", async () => {
    const unknownEmoji = {
      opId: newId(),
      kind: "tx.upsert",
      id: newId(),
      body: { ...body(named), emoji: "🦄" },
    };
    const namedTransfer = {
      opId: newId(),
      kind: "tx.upsert",
      id: newId(),
      body: {
        ...body({ lineId: null, description: null }),
        type: "transfer",
        toAccountId: A.livretA,
        name: "Épargne",
      },
    };
    // The same transfer with no name goes through.
    const { name: _n, ...plain } = namedTransfer.body;
    const transfer = {
      ...namedTransfer,
      opId: newId(),
      id: newId(),
      body: plain,
    };
    const ok = upsert(newId(), named);
    const { results } = await runSync(
      t.db,
      [unknownEmoji, namedTransfer, transfer, ok],
      { today },
    );
    expect(results.map((r) => [r.opId, r.status])).toEqual([
      [unknownEmoji.opId, "rejected"],
      [namedTransfer.opId, "rejected"],
      [transfer.opId, "ok"],
      [ok.opId, "ok"],
    ]);
    expect(await getTransaction(t.db, unknownEmoji.id)).toBeNull();
    expect(await getTransaction(t.db, namedTransfer.id)).toBeNull();
  });
});

/** Two automatic entries for one line and month, the first soft-deleted. */
async function automaticPair(): Promise<{ deleted: Id; live: Id }> {
  const deleted = newId();
  const live = newId();
  const entry = {
    type: "expense" as const,
    amount: 6800,
    date: "2026-12-05" as IsoDate,
    countsFor: "2026-12" as MonthKey,
    accountId: A.compteCourant,
    lineId: L.electricite,
    source: "automatic" as const,
    occurrenceMonth: "2026-12" as MonthKey,
  };
  await t.db
    .insert(schema.transactions)
    .values({ ...entry, id: deleted, deletedAt: "2026-12-06T08:00:00.000Z" });
  await t.db.insert(schema.transactions).values({ ...entry, id: live });
  return { deleted, live };
}

describe("runSync: one bad op never fails the batch", () => {
  it("a second live automatic entry is rejected as a conflict, recorded, and the batch goes on", async () => {
    const { deleted } = await automaticPair();
    const first = newId();
    const third = newId();
    const ops = [upsert(first), restore(deleted), upsert(third)];
    const { results } = await sync(ops);
    expect(results).toEqual([
      { opId: ops[0]?.opId, status: "ok" },
      {
        opId: ops[1]?.opId,
        status: "rejected",
        code: "conflict",
        reason: CONFLICT_MESSAGES.automaticEntryExists,
      },
      { opId: ops[2]?.opId, status: "ok" },
    ]);
    expect(await getTransaction(t.db, first)).not.toBeNull();
    expect(await getTransaction(t.db, third)).not.toBeNull();
    expect((await getTransaction(t.db, deleted))?.deletedAt).not.toBeNull();
    expect((await ledger()).map((r) => r.opId)).toEqual(ops.map((o) => o.opId));
  });

  it("an upsert of a deleted automatic entry while another is live: rejected conflict, nothing written", async () => {
    const { deleted } = await automaticPair();
    const before = await getTransaction(t.db, deleted);
    const op = upsert(deleted, { amount: 7000, lineId: L.electricite });
    const { results } = await sync([op]);
    expect(results).toEqual([
      {
        opId: op.opId,
        status: "rejected",
        code: "conflict",
        reason: CONFLICT_MESSAGES.automaticEntryExists,
      },
    ]);
    expect(await getTransaction(t.db, deleted)).toEqual(before);
  });

  it("other Postgres data and constraint errors are rejected and recorded: conflict for 23505 and 23503, invalid for the rest", async () => {
    const cases = [
      ["23505", "conflict"],
      ["23503", "conflict"],
      ["23514", "invalid"],
      ["22P02", "invalid"],
    ] as const;
    const ops = cases.map(([code]) => {
      const id = newId();
      pgFailing.set(id, code);
      return upsert(id);
    });
    const { results } = await sync(ops);
    expect(results).toEqual(
      ops.map((op, i) => ({
        opId: op.opId,
        status: "rejected",
        code: cases[i]?.[1],
        reason: ERROR_MESSAGES.invalid,
      })),
    );
    expect(await ledger()).toHaveLength(ops.length);
  });

  it("an op that throws anything else is rejected without a ledger row; a resend applies it", async () => {
    const broken = newId();
    const next = newId();
    const ops = [upsert(broken), upsert(next)];
    failing.add(broken);
    const { results } = await sync(ops);
    expect(results).toEqual([
      {
        opId: ops[0]?.opId,
        status: "rejected",
        code: "invalid",
        reason: ERROR_MESSAGES.invalid,
      },
      { opId: ops[1]?.opId, status: "ok" },
    ]);
    expect(await getTransaction(t.db, broken)).toBeNull();
    expect(await getTransaction(t.db, next)).not.toBeNull();
    expect((await ledger()).map((r) => r.opId)).toEqual([ops[1]?.opId]);

    failing.clear();
    const again = await sync(ops);
    expect(again.results).toEqual(
      ops.map((o) => ({ opId: o.opId, status: "ok" })),
    );
    expect(await getTransaction(t.db, broken)).toMatchObject({ amount: 1290 });
    expect(await ledger()).toHaveLength(2);
  });

  it("a batch waits while another batch holds the sync lock", async () => {
    const id = newId();
    let finished = false;
    await t.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${SYNC_LOCK_KEY})`);
      const pending = sync([upsert(id)]).then((r) => {
        finished = true;
        return r;
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(finished).toBe(false);
      // Released when this transaction ends.
      void pending;
    });
    await vi.waitFor(() => expect(finished).toBe(true), {
      timeout: 15_000,
    });
    expect(await getTransaction(t.db, id)).not.toBeNull();
  });

  it("a batch that waits for the lock longer than its bound fails (a 5xx: the phone backs off) and writes nothing", async () => {
    const id = newId();
    const held = hold(sql`select pg_advisory_xact_lock(${SYNC_LOCK_KEY})`);
    await held.ready;
    try {
      const error = await within(
        2000,
        runSync(t.db, [upsert(id)], { today, lockTimeoutMs: 200 }),
      ).then(
        () => null,
        (e: unknown) => e,
      );
      expect(pgCode(error)).toBe("55P03");
    } finally {
      await held.release();
    }
    expect(await getTransaction(t.db, id)).toBeNull();
    expect(await ledger()).toEqual([]);
  });

  it("the lock's bound doesn't apply to the ops' own row locks", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, body(), { today });
    // The web holds the row for longer than the bound; the op waits for it.
    const held = hold(
      sql`select 1 from ${schema.transactions} where id = ${id} for update`,
    );
    await held.ready;
    const sent = within(
      5000,
      runSync(t.db, [upsert(id, { amount: 1490 })], {
        today,
        lockTimeoutMs: 200,
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    await held.release();
    const { results } = await sent;
    expect(results[0]?.status).toBe("ok");
    expect(await getTransaction(t.db, id)).toMatchObject({ amount: 1490 });
  });

  it("two batches at once with a conflicting op: the same results, one ledger row per op", async () => {
    const { deleted } = await automaticPair();
    const id = newId();
    const ops = [
      upsert(id),
      restore(deleted),
      upsert(id, { amount: 2000 }),
      del(newId()),
    ];
    const [a, b] = await Promise.all([sync(ops), sync(ops)]);
    expect(a).toEqual(b);
    expect(a.results.map((r) => r.status)).toEqual([
      "ok",
      "rejected",
      "ok",
      "rejected",
    ]);
    expect(await rowsWithId(id)).toHaveLength(1);
    expect(await getTransaction(t.db, id)).toMatchObject({ amount: 2000 });
    expect(await ledger()).toHaveLength(ops.length);
  });
});
