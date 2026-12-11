// Transactions: upsert, delete, restore (phase 2 plan, Task T2; Review
// Focus 1 and 5).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  type TransactionUpsert,
  transactionUpsertSchema,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { ServiceError } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { insertBaselineWorld } from "./baseline.fixture";
import { setBeforePocket } from "./before-pocket";
import { correctBalance } from "./correct";
import { validateDue } from "./due";
import { deleteLine } from "./lines";
import {
  deleteTransaction,
  getTransaction,
  listTransactions,
  putTransaction,
  restoreTransaction,
  upsertTransaction,
} from "./transactions";
import { insertExampleWorld } from "./transactions.fixture";
import { markTransferDone } from "./transfers";

const A = exampleIds.accounts;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const today = "2026-12-10" as IsoDate;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertExampleWorld(t.db);
});

const body = (
  fields: Partial<z.input<typeof transactionUpsertSchema>> = {},
): TransactionUpsert =>
  transactionUpsertSchema.parse({
    type: "expense",
    amount: 1290,
    date: "2026-12-10",
    accountId: A.compteCourant,
    lineId: L.animaux,
    description: "Croquettes",
    ...fields,
  });

const put = (id: Id, b: TransactionUpsert, clientOpId?: Id) =>
  upsertTransaction(t.db, id, b, { today, clientOpId });

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

const tagCount = async () =>
  (await t.db.select().from(schema.tags)).map((r) => r.name).sort();

describe("upsertTransaction: creating", () => {
  it("creates a manual row with the server's fields, then answers the same row for the same PUT", async () => {
    const id = newId();
    const first = await putTransaction(t.db, id, body(), { today });
    expect(first.created).toBe(true);
    expect(first.response.notes).toEqual([]);
    expect(first.response.transaction).toMatchObject({
      id,
      type: "expense",
      amount: 1290,
      date: "2026-12-10",
      countsFor: "2026-12",
      accountId: A.compteCourant,
      lineId: L.animaux,
      description: "Croquettes",
      tags: [],
      source: "manual",
      beforePocket: false,
      occurrenceMonth: null,
      deletedAt: null,
      clientOpId: null,
    });

    const second = await putTransaction(t.db, id, body(), { today });
    expect(second.created).toBe(false);
    expect(second.response).toEqual(first.response);
    const rows = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.id} = ${id}`);
    expect(rows).toHaveLength(1);
  });

  it("two identical PUTs at once give one row", async () => {
    const id = newId();
    const [a, b] = await Promise.all([put(id, body()), put(id, body())]);
    expect(a.transaction).toEqual(b.transaction);
    const rows = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.id} = ${id}`);
    expect(rows).toHaveLength(1);
  });

  it("stores the client's operation id", async () => {
    const id = newId();
    const opId = newId();
    const { transaction } = await put(id, body(), opId);
    expect(transaction.clientOpId).toBe(opId);
    const fromBody = await put(newId(), body({ clientOpId: opId }));
    expect(fromBody.transaction.clientOpId).toBe(opId);
  });

  it("refuses a date after today, accepts today", async () => {
    const error = await rejection(put(newId(), body({ date: "2026-12-11" })));
    expect(error.status).toBe(400);
    expect(error.code).toBe("invalid");
    expect(error.message).toBe(VALIDATION_MESSAGES.futureDate);
    await expect(put(newId(), body({ date: today }))).resolves.toBeDefined();
  });

  it("answers 404 for an unknown account, destination or pot", async () => {
    for (const fields of [
      { accountId: newId() },
      {
        type: "transfer" as const,
        lineId: null,
        toAccountId: newId(),
      },
      { paidFromPotId: newId() },
    ]) {
      const error = await rejection(put(newId(), body(fields)));
      expect(error.status).toBe(404);
      expect(error.code).toBe("not_found");
    }
  });
});

describe("upsertTransaction: counts for", () => {
  it("stores the month it counts for, resolved", async () => {
    const early = await put(newId(), body({ date: "2026-12-04" }));
    expect(early.transaction.countsFor).toBe("2026-11");
    const salary = await put(
      newId(),
      body({
        type: "income",
        amount: 240_000,
        date: "2026-12-04",
        lineId: L.salaire,
        countsFor: "2026-12",
      }),
    );
    expect(salary.transaction.countsFor).toBe("2026-12");
  });

  it("keeps a manual choice of the date's own month through an edit", async () => {
    const id = newId();
    const b = body({ date: "2026-12-04", countsFor: "2026-11" });
    await put(id, b);
    const edited = await put(id, { ...b, description: "Croquettes chat" });
    expect(edited.transaction.countsFor).toBe("2026-11");
    expect(edited.transaction.description).toBe("Croquettes chat");
  });
});

describe("upsertTransaction: lines", () => {
  it("saves hors plan with note lineGone when its line was deleted", async () => {
    const gone = newId();
    const { transaction, notes } = await put(newId(), body({ lineId: gone }));
    expect(transaction.lineId).toBeNull();
    expect(notes).toEqual(["lineGone"]);
  });

  it("accepts an archived line", async () => {
    await t.db
      .update(schema.lines)
      .set({ archivedAt: "2026-12-09T10:00:00.000Z" })
      .where(sql`${schema.lines.id} = ${L.animaux}`);
    const { transaction, notes } = await put(newId(), body());
    expect(transaction.lineId).toBe(L.animaux);
    expect(notes).toEqual([]);
  });
});

describe("upsertTransaction: tags", () => {
  it("creates tags once, case-insensitively, keeping the first spelling", async () => {
    const first = await put(
      newId(),
      body({ tags: ["Bretagne", "bretagne", "Vacances"] }),
    );
    expect(first.transaction.tags).toEqual(["Bretagne", "Vacances"]);
    const second = await put(
      newId(),
      body({ tags: ["VACANCES", "anniversaire léa"] }),
    );
    expect(second.transaction.tags).toEqual(["Anniversaire Léa", "Vacances"]);
    expect(await tagCount()).toEqual([
      "Anniversaire Léa",
      "Bretagne",
      "Vacances",
    ]);
  });

  it("an edit replaces the tags", async () => {
    const id = newId();
    await put(id, body({ tags: ["Bretagne", "Vacances"] }));
    const edited = await put(id, body({ tags: ["Vacances", "Noël"] }));
    expect(edited.transaction.tags).toEqual(["Noël", "Vacances"]);
    expect((await getTransaction(t.db, id))?.tags).toEqual([
      "Noël",
      "Vacances",
    ]);
  });
});

describe("upsertTransaction: tags never deadlock", () => {
  it("two writes at once with the same new tags in opposite orders both succeed (20 runs)", async () => {
    for (let run = 0; run < 20; run++) {
      const a = `Alpha ${run}`;
      const b = `Bravo ${run}`;
      const results = await Promise.allSettled([
        put(newId(), body({ tags: [a, b] })),
        put(newId(), body({ tags: [b, a] })),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
      const names = (await tagCount()).filter((n) => n.endsWith(` ${run}`));
      expect(names).toEqual([a, b]);
    }
  });
});

describe("upsertTransaction: editing", () => {
  it("keeps source, before-Pocket and occurrence month on an automatic row", async () => {
    const loyer = await getTransaction(t.db, T.loyer);
    if (!loyer) throw new Error("Loyer missing");
    const { transaction } = await put(T.loyer, {
      ...body({
        amount: 79_000,
        date: loyer.date,
        lineId: L.loyer,
        description: null,
      }),
    });
    expect(transaction).toMatchObject({
      amount: 79_000,
      source: "automatic",
      beforePocket: false,
      occurrenceMonth: "2026-12",
      createdAt: loyer.createdAt,
    });
  });

  it("an upsert on a soft-deleted row restores it with the edit", async () => {
    const id = newId();
    await put(id, body());
    await deleteTransaction(t.db, id);
    const { transaction } = await put(id, body({ amount: 1490 }));
    expect(transaction.deletedAt).toBeNull();
    expect(transaction.amount).toBe(1490);
  });
});

describe("deleteTransaction and restoreTransaction", () => {
  it("delete is soft and repeatable; restore gives back the identical row, tags included", async () => {
    const id = newId();
    const created = await put(id, body({ tags: ["Vacances"] }));

    const deleted = await deleteTransaction(t.db, id);
    expect(deleted.transaction.deletedAt).not.toBeNull();
    expect(deleted.transaction.tags).toEqual(["Vacances"]);
    expect((await getTransaction(t.db, id))?.deletedAt).toBe(
      deleted.transaction.deletedAt,
    );
    const again = await deleteTransaction(t.db, id);
    expect(again.transaction.deletedAt).toBe(deleted.transaction.deletedAt);

    const restored = await restoreTransaction(t.db, id);
    const { updatedAt: _a, ...before } = created.transaction;
    const { updatedAt: _b, ...after } = restored.transaction;
    expect(after).toEqual(before);
    expect(restored.notes).toEqual([]);
  });

  it("stores the operation id of a delete and a restore", async () => {
    const id = newId();
    await put(id, body());
    const del = newId();
    expect(
      (await deleteTransaction(t.db, id, { clientOpId: del })).transaction
        .clientOpId,
    ).toBe(del);
    const res = newId();
    expect(
      (await restoreTransaction(t.db, id, { clientOpId: res })).transaction
        .clientOpId,
    ).toBe(res);
  });

  it("a delete then a restore without op ids keep the row's clientOpId: a synced row comes back identical", async () => {
    const id = newId();
    const opId = newId();
    const synced = await put(id, body({ tags: ["Vacances"] }), opId);
    expect(synced.transaction.clientOpId).toBe(opId);
    const deleted = await deleteTransaction(t.db, id);
    expect(deleted.transaction.clientOpId).toBe(opId);
    const restored = await restoreTransaction(t.db, id);
    const { updatedAt: _a, ...before } = synced.transaction;
    const { updatedAt: _b, ...after } = restored.transaction;
    expect(after).toEqual(before);
  });

  it("answers 404 for an unknown id", async () => {
    expect((await rejection(deleteTransaction(t.db, newId()))).status).toBe(
      404,
    );
    expect((await rejection(restoreTransaction(t.db, newId()))).status).toBe(
      404,
    );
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

describe("automatic entries: one live per line and occurrence", () => {
  it("restoring a deleted automatic entry while another is live is a 409, nothing written", async () => {
    const { deleted } = await automaticPair();
    const before = await getTransaction(t.db, deleted);
    const error = await rejection(restoreTransaction(t.db, deleted));
    expect(error).toMatchObject({
      status: 409,
      code: "conflict",
      message: CONFLICT_MESSAGES.automaticEntryExists,
    });
    expect(await getTransaction(t.db, deleted)).toEqual(before);
  });

  it("an upsert of that deleted entry is a 409 too, nothing written", async () => {
    const { deleted } = await automaticPair();
    const before = await getTransaction(t.db, deleted);
    const error = await rejection(
      put(
        deleted,
        body({ amount: 7000, date: "2026-12-05", lineId: L.electricite }),
      ),
    );
    expect(error).toMatchObject({
      status: 409,
      code: "conflict",
      message: CONFLICT_MESSAGES.automaticEntryExists,
    });
    expect(await getTransaction(t.db, deleted)).toEqual(before);
  });
});

describe("note closedMonth", () => {
  it("when the month counted before or after the write is closed", async () => {
    // Novembre (5 Nov → 4 Dec) is closed in the example world.
    const id = newId();
    const late = await put(id, body({ date: "2026-11-20" }));
    expect(late.notes).toEqual(["closedMonth"]);
    const moved = await put(id, body({ date: "2026-12-06" }));
    expect(moved.transaction.countsFor).toBe("2026-12");
    expect(moved.notes).toEqual(["closedMonth"]);
    const open = await put(id, body({ date: "2026-12-07" }));
    expect(open.notes).toEqual([]);
    expect(
      (await deleteTransaction(t.db, T.horsPlanApresCloture)).notes,
    ).toEqual(["closedMonth"]);
  });

  it("not when the month was reopened", async () => {
    await t.db
      .update(schema.monthCloses)
      .set({ reopenedAt: "2026-12-09T10:00:00.000Z" })
      .where(sql`${schema.monthCloses.month} = '2026-11'`);
    const { notes } = await put(newId(), body({ date: "2026-11-20" }));
    expect(notes).toEqual([]);
  });

  it("with lineGone first", async () => {
    const { notes } = await put(
      newId(),
      body({ date: "2026-11-20", lineId: newId() }),
    );
    expect(notes).toEqual(["lineGone", "closedMonth"]);
  });
});

describe("inside a caller's transaction (sync, Task S2)", () => {
  it("takes the open transaction; a rejected write rolls back alone and the batch goes on", async () => {
    const kept = newId();
    const refused = newId();
    const removed = newId();
    await put(removed, body());

    const statuses = await t.db.transaction(async (tx) => {
      const out: number[] = [];
      await upsertTransaction(tx, kept, body(), { today });
      out.push(200);
      // An unknown account: the insert fails inside its savepoint.
      const error = await upsertTransaction(
        tx,
        refused,
        body({ accountId: newId() }),
        { today },
      ).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(ServiceError);
      out.push((error as ServiceError).status);
      await deleteTransaction(tx, removed);
      await restoreTransaction(tx, removed);
      await deleteTransaction(tx, removed);
      out.push(200);
      return out;
    });

    expect(statuses).toEqual([200, 404, 200]);
    expect(await getTransaction(t.db, kept)).not.toBeNull();
    expect(await getTransaction(t.db, refused)).toBeNull();
    expect((await getTransaction(t.db, removed))?.deletedAt).not.toBeNull();
  });
});

describe("an expense's name and emoji (owner round, Task A2)", () => {
  const pharmacie = (
    fields: Partial<z.input<typeof transactionUpsertSchema>> = {},
  ) =>
    body({
      amount: 1850,
      lineId: null,
      description: null,
      name: "Pharmacie",
      emoji: "💊",
      ...fields,
    });

  const stored = async (id: Id) => {
    const [row] = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.id} = ${id}`);
    if (!row) throw new Error(`No row ${id}`);
    return row;
  };

  it("an upsert with a name and an emoji and no line stores both", async () => {
    const id = newId();
    const { response, created } = await putTransaction(t.db, id, pharmacie(), {
      today,
    });
    expect(created).toBe(true);
    expect(response.transaction).toMatchObject({
      lineId: null,
      description: null,
      name: "Pharmacie",
      emoji: "💊",
    });
    expect(await stored(id)).toMatchObject({ name: "Pharmacie", emoji: "💊" });
    expect(await getTransaction(t.db, id)).toMatchObject({
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("the same upsert again changes nothing; another name or emoji updates it", async () => {
    const id = newId();
    const first = await put(id, pharmacie());
    const again = await putTransaction(t.db, id, pharmacie(), { today });
    expect(again.created).toBe(false);
    expect(again.response.transaction.updatedAt).toBe(
      first.transaction.updatedAt,
    );
    expect(again.response).toEqual(first);

    const renamed = await put(id, pharmacie({ name: "Pharmacie de garde" }));
    expect(renamed.transaction).toMatchObject({
      name: "Pharmacie de garde",
      emoji: "💊",
    });
    expect(renamed.transaction.updatedAt).not.toBe(first.transaction.updatedAt);
    expect((await stored(id)).name).toBe("Pharmacie de garde");

    const otherEmoji = await put(
      id,
      pharmacie({ name: "Pharmacie de garde", emoji: "🩺" }),
    );
    expect(otherEmoji.transaction.emoji).toBe("🩺");
    expect(otherEmoji.transaction.updatedAt).not.toBe(
      renamed.transaction.updatedAt,
    );
    const cleared = await put(id, pharmacie({ name: null, emoji: null }));
    expect(cleared.transaction).toMatchObject({ name: null, emoji: null });
  });

  it("a name only, an emoji only, a refund: each stored as given", async () => {
    const nameOnly = await put(newId(), pharmacie({ emoji: null }));
    expect(nameOnly.transaction).toMatchObject({
      name: "Pharmacie",
      emoji: null,
    });
    const emojiOnly = await put(newId(), pharmacie({ name: null }));
    expect(emojiOnly.transaction).toMatchObject({ name: null, emoji: "💊" });
    const refund = await put(
      newId(),
      pharmacie({ type: "refund", name: "Mutuelle" }),
    );
    expect(refund.transaction).toMatchObject({
      type: "refund",
      name: "Mutuelle",
      emoji: "💊",
    });
  });

  it("an expense on a line and an income carry a name too (quick add)", async () => {
    const onLine = await put(
      newId(),
      body({
        lineId: L.courses,
        description: null,
        name: "Carrefour",
        emoji: "🛒",
      }),
    );
    expect(onLine.transaction).toMatchObject({
      lineId: L.courses,
      name: "Carrefour",
      emoji: "🛒",
    });
    const income = await put(
      newId(),
      body({
        type: "income",
        amount: 2500,
        lineId: null,
        description: null,
        name: "Vinted",
        emoji: "👕",
      }),
    );
    expect(income.transaction).toMatchObject({
      type: "income",
      name: "Vinted",
      emoji: "👕",
    });
  });

  it("an upsert that omits both keys (a phone from before the round) stores null", async () => {
    const id = newId();
    await put(id, pharmacie());
    const { name: _n, emoji: _e, ...old } = pharmacie();
    const { transaction } = await put(id, transactionUpsertSchema.parse(old));
    expect(transaction).toMatchObject({ name: null, emoji: null });
    expect(await stored(id)).toMatchObject({ name: null, emoji: null });
  });

  it("giving it a line keeps both; deleting that line leaves it hors plan with both", async () => {
    const id = newId();
    await put(id, pharmacie());
    const lined = await put(id, pharmacie({ lineId: L.animaux }));
    expect(lined.transaction).toMatchObject({
      lineId: L.animaux,
      name: "Pharmacie",
      emoji: "💊",
    });

    await deleteLine(t.db, L.animaux);
    expect(await getTransaction(t.db, id)).toMatchObject({
      lineId: null,
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("GET transactions carries both; the example world's rows have neither", async () => {
    const id = newId();
    await put(id, pharmacie());
    const { transactions } = await listTransactions(
      t.db,
      { month: "2026-12" as MonthKey },
      exampleWorld.rules,
    );
    expect(transactions.find((r) => r.id === id)).toMatchObject({
      name: "Pharmacie",
      emoji: "💊",
    });
    for (const r of transactions.filter((r) => r.id !== id)) {
      expect(r).toMatchObject({ name: null, emoji: null });
    }
  });

  it("search finds it by its name, folded as for descriptions", async () => {
    const id = newId();
    await put(id, pharmacie());
    const nfd = newId();
    await put(
      nfd,
      pharmacie({ name: "Ostéopathe".normalize("NFD"), emoji: null }),
    );
    const ids = async (q: string) =>
      (
        await listTransactions(t.db, { q }, exampleWorld.rules)
      ).transactions.map((r) => r.id);

    // The example world's own Pharmacie is found by its description.
    expect(new Set(await ids("pharm"))).toEqual(new Set([id, T.pharmacie]));
    expect(new Set(await ids("PHARMACIE"))).toEqual(new Set([id, T.pharmacie]));
    expect(await ids("osteo")).toEqual([nfd]);
    expect(await ids("OSTÉO")).toEqual([nfd]);
    expect(await ids("ostéo".normalize("NFD"))).toEqual([nfd]);
  });
});

describe("rows the server writes itself have no name or emoji (owner round, Task A2)", () => {
  beforeEach(async () => {
    await insertBaselineWorld(t.db);
  });

  it("validate, automatic, before-Pocket, correct-balance and C’est fait", async () => {
    const validated = await validateDue(
      t.db,
      {
        lineId: L.electricite,
        month: "2026-12" as MonthKey,
        amount: 7120,
        accountId: A.compteCourant,
        date: today,
      },
      { today },
    );
    expect(validated.transaction).toMatchObject({ name: null, emoji: null });

    expect(await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate)).toBe(1);
    const automatic = await t.db
      .select()
      .from(schema.transactions)
      .where(
        sql`${schema.transactions.lineId} = ${L.telephone} and ${schema.transactions.occurrenceMonth} = '2026-12'`,
      );
    expect(automatic).toHaveLength(1);
    expect(automatic[0]).toMatchObject({ name: null, emoji: null });

    const before = await setBeforePocket(
      t.db,
      {
        lines: [{ lineId: L.loyer, amount: 78_000 }],
        spent: [{ lineId: null, amount: 27_670 }],
      },
      { today },
    );
    expect(before.transactions).toHaveLength(2);
    for (const r of before.transactions) {
      expect(r).toMatchObject({ name: null, emoji: null });
    }

    const corrected = await correctBalance(
      t.db,
      A.compteCourant,
      { balance: 146995 },
      { today },
    );
    expect(corrected.transaction).toMatchObject({ name: null, emoji: null });

    const done = await markTransferDone(
      t.db,
      exampleIds.pendingTransfers.voyageBilletsDeTrain,
      { date: today },
      { today },
    );
    expect(done.transaction).toMatchObject({ name: null, emoji: null });
  });
});
