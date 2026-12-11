// The closed-month edit log (Phase 6 plan, Task A2; Decisions: the
// closed-month edit log). Every transaction write into a closed month, through
// the services (the routes' code) and the sync (replayed), leaves one row per
// closed month it touched; an open month gets none; a reopen deletes the
// month's rows; bootstrap carries them; a transaction moved out of a closed
// month stays listed by its _Ajoutée après clôture_.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Cents,
  type ClosedMonthEditKind,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  type SyncOp,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getBootstrap } from "./bootstrap";
import { reopenMonth } from "./close";
import {
  alignSnapshot,
  DEC,
  insertWorldWithNovembre,
  NOV,
  OCT,
  today,
} from "./close.fixture";
import { validateDue } from "./due";
import { runSync } from "./sync";
import {
  deleteTransaction,
  getTransaction,
  restoreTransaction,
  transactionsMovedOutOf,
  upsertTransaction,
} from "./transactions";
import { deletePendingTransfer, restorePendingTransfer } from "./transfers";

const { closedMonthEdits } = schema;
const A = exampleIds.accounts;
const L = exampleIds.lines;
const douze = exampleIds.transactions.horsPlanApresCloture;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertWorldWithNovembre(t.db, "closed");
  await alignSnapshot(t.db, OCT);
});

/** The log as [month, kind, transaction], in the order written. */
async function log(): Promise<[MonthKey, ClosedMonthEditKind, Id | null][]> {
  const rows = await t.db
    .select()
    .from(closedMonthEdits)
    .orderBy(closedMonthEdits.createdAt, closedMonthEdits.id);
  return rows.map((r) => [r.month, r.kind, r.transactionId]);
}

function bodyOf(tx: Transaction): TransactionUpsert {
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor: tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId: tx.lineId,
    description: tx.description,
    name: tx.name,
    emoji: tx.emoji,
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
  };
}

async function edited(id: Id, patch: Partial<TransactionUpsert>) {
  const stored = await getTransaction(t.db, id);
  if (!stored) throw new Error(`no ${id}`);
  return { ...bodyOf(stored), ...patch };
}

const fiveEuros = (date = "2026-11-20"): TransactionUpsert => ({
  type: "expense",
  amount: 500 as Cents,
  date: date as IsoDate,
  countsFor: null,
  accountId: A.compteCourant,
  potId: null,
  toAccountId: null,
  toPotId: null,
  lineId: null,
  description: null,
  name: null,
  emoji: null,
  paidFromPotId: null,
  tags: [],
});

it("the fixture starts with an empty log", async () => {
  expect(await log()).toEqual([]);
});

describe("through the services (the routes)", () => {
  it("added, edited, deleted, restored in novembre: one row each", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, fiveEuros(), { today });
    await upsertTransaction(
      t.db,
      id,
      { ...fiveEuros(), amount: 700 as Cents },
      { today },
    );
    await deleteTransaction(t.db, id, { today });
    await restoreTransaction(t.db, id, { today });
    expect(await log()).toEqual([
      [NOV, "added", id],
      [NOV, "edited", id],
      [NOV, "deleted", id],
      [NOV, "restored", id],
    ]);
  });

  it("a write that changes nothing, a second delete, a second restore: no row", async () => {
    await upsertTransaction(t.db, douze, await edited(douze, {}), { today });
    await deleteTransaction(t.db, douze, { today });
    await deleteTransaction(t.db, douze, { today });
    await restoreTransaction(t.db, douze, { today });
    await restoreTransaction(t.db, douze, { today });
    expect(await log()).toEqual([
      [NOV, "deleted", douze],
      [NOV, "restored", douze],
    ]);
  });

  it("an upsert bringing back a deleted row: restored", async () => {
    await deleteTransaction(t.db, douze, { today });
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { amount: 1500 as Cents }),
      { today },
    );
    expect(await log()).toEqual([
      [NOV, "deleted", douze],
      [NOV, "restored", douze],
    ]);
  });

  it("re-dated out of novembre into décembre: movedOut for novembre only, and novembre still lists it", async () => {
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { date: "2026-12-05" as IsoDate, countsFor: null }),
      { today },
    );
    expect(await log()).toEqual([[NOV, "movedOut", douze]]);
    const listed = await transactionsMovedOutOf(t.db, NOV);
    expect(listed.map((tx) => [tx.id, tx.date])).toEqual([
      [douze, "2026-12-05"],
    ]);
    expect(await transactionsMovedOutOf(t.db, DEC)).toEqual([]);
  });

  it("counted for décembre instead (countsFor): movedOut too", async () => {
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { countsFor: DEC }),
      {
        today,
      },
    );
    expect(await log()).toEqual([[NOV, "movedOut", douze]]);
  });

  it("moved between two closed months (novembre → octobre): movedOut for one, edited for the other", async () => {
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { date: "2026-10-20" as IsoDate, countsFor: null }),
      { today },
    );
    expect(await log()).toEqual([
      [NOV, "movedOut", douze],
      [OCT, "edited", douze],
    ]);
  });

  it("a moved-out row deleted later isn't listed; brought back, it is again", async () => {
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { countsFor: DEC }),
      {
        today,
      },
    );
    await deleteTransaction(t.db, douze, { today });
    expect(await transactionsMovedOutOf(t.db, NOV)).toEqual([]);
    await restoreTransaction(t.db, douze, { today });
    expect(
      (await transactionsMovedOutOf(t.db, NOV)).map((tx) => tx.id),
    ).toEqual([douze]);
  });

  it("_Valider_ into closed novembre: added", async () => {
    const id = newId();
    await validateDue(
      t.db,
      {
        lineId: L.netflix,
        month: NOV,
        amount: 1349 as Cents,
        date: "2026-11-15" as IsoDate,
        accountId: A.compteCourant,
        transactionId: id,
      },
      { today },
    );
    expect(await log()).toEqual([[NOV, "added", id]]);
  });

  it("nothing for an open month (décembre): added, edited, deleted", async () => {
    const id = newId();
    const body = fiveEuros("2026-12-08");
    await upsertTransaction(t.db, id, body, { today });
    await upsertTransaction(
      t.db,
      id,
      { ...body, amount: 900 as Cents },
      {
        today,
      },
    );
    await deleteTransaction(t.db, id, { today });
    expect(await log()).toEqual([]);
  });

  it("re-dated from open décembre into closed novembre: edited for novembre", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, fiveEuros("2026-12-08"), { today });
    await upsertTransaction(t.db, id, fiveEuros("2026-11-28"), { today });
    expect(await log()).toEqual([[NOV, "edited", id]]);
  });

  it("a pot-paid expense's repay deleted, then restored: edited for novembre each time; none for décembre", async () => {
    const paid = (date: string) => ({
      ...fiveEuros(date),
      paidFromPotId: exampleIds.pots.voyage,
      pendingTransferId: newId(),
    });
    const nov = newId();
    const novBody = paid("2026-11-20");
    await upsertTransaction(t.db, nov, novBody, { today });
    await deletePendingTransfer(t.db, novBody.pendingTransferId, { today });
    expect((await getTransaction(t.db, nov))?.paidFromPotId).toBeNull();
    await restorePendingTransfer(t.db, novBody.pendingTransferId, { today });
    expect(await log()).toEqual([
      [NOV, "added", nov],
      [NOV, "edited", nov],
      [NOV, "edited", nov],
    ]);
    // A second delete of the same row changes nothing more.
    await deletePendingTransfer(t.db, novBody.pendingTransferId, { today });
    await deletePendingTransfer(t.db, novBody.pendingTransferId, { today });
    expect(await log()).toHaveLength(4);

    const dec = newId();
    const decBody = paid("2026-12-08");
    await upsertTransaction(t.db, dec, decBody, { today });
    await deletePendingTransfer(t.db, decBody.pendingTransferId, { today });
    await restorePendingTransfer(t.db, decBody.pendingTransferId, { today });
    expect(await log()).toHaveLength(4);
  });
});

describe("through the sync, each op replayed", () => {
  it("tx.upsert, tx.delete, tx.restore in novembre: one row each", async () => {
    const id = newId();
    const add: SyncOp = {
      opId: newId(),
      kind: "tx.upsert",
      id,
      body: fiveEuros(),
    };
    const del: SyncOp = { opId: newId(), kind: "tx.delete", id };
    const back: SyncOp = { opId: newId(), kind: "tx.restore", id };
    await runSync(t.db, [add, add], { today });
    await runSync(t.db, [add, del, del], { today });
    await runSync(t.db, [back, back], { today });
    expect(await log()).toEqual([
      [NOV, "added", id],
      [NOV, "deleted", id],
      [NOV, "restored", id],
    ]);
  });

  it("an edit re-dating out of novembre: movedOut, listed by novembre after it synced", async () => {
    const move: SyncOp = {
      opId: newId(),
      kind: "tx.upsert",
      id: douze,
      body: await edited(douze, {
        date: "2026-12-06" as IsoDate,
        countsFor: null,
      }),
    };
    const { results } = await runSync(t.db, [move, move], { today });
    expect(results.map((r) => r.status)).toEqual(["ok", "ok"]);
    expect(await log()).toEqual([[NOV, "movedOut", douze]]);
    expect(
      (await transactionsMovedOutOf(t.db, NOV)).map((tx) => tx.id),
    ).toEqual([douze]);
  });
});

describe("reopen and bootstrap", () => {
  it("a reopen deletes the month's rows, not the other months'", async () => {
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { date: "2026-10-20" as IsoDate, countsFor: null }),
      { today },
    );
    await reopenMonth(t.db, NOV, today);
    expect(await log()).toEqual([[OCT, "edited", douze]]);
    // Novembre open again: a write into it leaves no row.
    await upsertTransaction(t.db, newId(), fiveEuros(), { today });
    expect(await log()).toEqual([[OCT, "edited", douze]]);
  });

  it("bootstrap carries the rows of its 13 months", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, fiveEuros(), { today });
    // A row for a month older than the 13 cached ones stays on the server.
    await t.db.insert(closedMonthEdits).values({
      id: newId(),
      month: "2025-10" as MonthKey,
      transactionId: null,
      kind: "edited",
    });
    const bundle = await getBootstrap(t.db, {
      today,
      now: new Date("2026-12-10T18:00:00.000Z"),
    });
    expect(
      bundle.closedMonthEdits.map((e) => [e.month, e.kind, e.transactionId]),
    ).toEqual([[NOV, "added", id]]);
  });

  it("a purged transaction keeps its rows, with no transaction", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, fiveEuros(), { today });
    await t.db
      .delete(schema.transactions)
      .where(sql`${schema.transactions.id} = ${id}`);
    expect(await log()).toEqual([[NOV, "added", null]]);
  });
});
