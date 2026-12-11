// Late changes (Phase 5 plan, Task A2; Decisions: late changes; Review
// Focus 1 and 2): every write into a closed month, through the services and
// the sync (replayed), keeps one `lateChange` carry per closed month into
// décembre at the month's net, moves décembre's left to spend by it, never
// touches the stored snapshot, and still answers note `closedMonth`.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthSnapshot,
  newId,
  type SyncOp,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  alignSnapshot,
  DEC,
  insertWorldWithNovembre,
  NOV,
  OCT,
  today,
} from "./close.fixture";
import { validateDue } from "./due";
import { getMonthSummary } from "./months";
import { runSync } from "./sync";
import {
  deleteTransaction,
  getTransaction,
  restoreTransaction,
  upsertTransaction,
} from "./transactions";
import {
  deletePendingTransfer,
  markTransferDone,
  restorePendingTransfer,
} from "./transfers";

const { carriedEntries, monthCloses } = schema;
const A = exampleIds.accounts;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const PT = exampleIds.pendingTransfers;
const douze = T.horsPlanApresCloture;

let t: TestDb;
let snapshots: Map<MonthKey, MonthSnapshot>;
let decBefore: number;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertWorldWithNovembre(t.db, "closed");
  await alignSnapshot(t.db, OCT);
  snapshots = await storedSnapshots();
  decBefore = await decembreLeftToSpend();
});

async function storedSnapshots(): Promise<Map<MonthKey, MonthSnapshot>> {
  const rows = await t.db.select().from(monthCloses);
  return new Map(rows.map((r) => [r.month, r.snapshot]));
}

/** The late-change carries as [from, into, amount]. */
async function lateCarries(): Promise<[MonthKey, MonthKey, number][]> {
  const rows = await t.db
    .select()
    .from(carriedEntries)
    .where(sql`${carriedEntries.reason} = 'lateChange'`)
    .orderBy(carriedEntries.fromMonth);
  return rows.map((r) => [r.fromMonth, r.intoMonth, r.amount]);
}

async function decembreLeftToSpend(): Promise<number> {
  return (await getMonthSummary(t.db, DEC, today)).figures.leftToSpend;
}

/** The checks every case ends with: snapshots unchanged, the carries, décembre moved by their change. */
async function expectCarried(carries: [MonthKey, MonthKey, number][]) {
  expect(await storedSnapshots()).toEqual(snapshots);
  expect(await lateCarries()).toEqual(carries);
  const total = carries.reduce((s, [, , a]) => s + a, 0);
  return { decembreMoved: (await decembreLeftToSpend()) - decBefore, total };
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

async function edit(id: Id, patch: Partial<TransactionUpsert>) {
  const stored = await getTransaction(t.db, id);
  if (!stored) throw new Error(`no ${id}`);
  return upsertTransaction(
    t.db,
    id,
    { ...bodyOf(stored), ...patch },
    { today },
  );
}

const fiveEuros = (): TransactionUpsert => ({
  type: "expense",
  amount: 500 as Cents,
  date: "2026-11-20" as IsoDate,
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

it("the fixture: novembre's 12 € after close is its −12 € carry", async () => {
  expect(await lateCarries()).toEqual([[NOV, DEC, -1200]]);
});

describe("a new expense in novembre", () => {
  it("added: the carry is the net, −17 €, décembre moves by −5 €", async () => {
    const { notes } = await upsertTransaction(t.db, newId(), fiveEuros(), {
      today,
    });
    expect(notes).toContain("closedMonth");
    const { decembreMoved } = await expectCarried([[NOV, DEC, -1700]]);
    expect(decembreMoved).toBe(-500);
  });

  it("through the sync, the op replayed twice: one row, one carry", async () => {
    const op: SyncOp = {
      opId: newId(),
      kind: "tx.upsert",
      id: newId(),
      body: fiveEuros(),
    };
    await runSync(t.db, [op], { today });
    await runSync(t.db, [op], { today });
    const { decembreMoved } = await expectCarried([[NOV, DEC, -1700]]);
    expect(decembreMoved).toBe(-500);
  });
});

describe("the 12 € added after close", () => {
  it("edited to 20 €: −20 €", async () => {
    await edit(douze, { amount: 2000 as Cents });
    expect((await expectCarried([[NOV, DEC, -2000]])).decembreMoved).toBe(-800);
  });

  it("edited back to 12 €: −12 € again", async () => {
    await edit(douze, { amount: 2000 as Cents });
    await edit(douze, { amount: 1200 as Cents });
    expect((await expectCarried([[NOV, DEC, -1200]])).decembreMoved).toBe(0);
  });

  it("deleted: no carry; restored: −12 €", async () => {
    const { notes } = await deleteTransaction(t.db, douze);
    expect(notes).toContain("closedMonth");
    expect((await expectCarried([])).decembreMoved).toBe(1200);
    await restoreTransaction(t.db, douze);
    expect((await expectCarried([[NOV, DEC, -1200]])).decembreMoved).toBe(0);
  });

  it("deleted and restored through the sync, each replayed", async () => {
    const del: SyncOp = { opId: newId(), kind: "tx.delete", id: douze };
    await runSync(t.db, [del, del], { today });
    await runSync(t.db, [del], { today });
    expect((await expectCarried([])).decembreMoved).toBe(1200);
    const back: SyncOp = { opId: newId(), kind: "tx.restore", id: douze };
    await runSync(t.db, [back, back], { today });
    expect((await expectCarried([[NOV, DEC, -1200]])).decembreMoved).toBe(0);
  });

  it("re-dated into décembre: no carry, décembre counts it itself", async () => {
    await edit(douze, { date: "2026-12-05" as IsoDate, countsFor: null });
    expect((await expectCarried([])).decembreMoved).toBe(0);
  });

  it("re-dated from novembre to octobre: each closed month its own carry", async () => {
    const { notes } = await edit(douze, {
      date: "2026-10-20" as IsoDate,
      countsFor: null,
    });
    expect(notes).toContain("closedMonth");
    expect((await expectCarried([[OCT, DEC, -1200]])).decembreMoved).toBe(0);
  });

  it("counts for décembre: no carry", async () => {
    await edit(douze, { countsFor: DEC });
    expect((await expectCarried([])).decembreMoved).toBe(0);
  });
});

describe("due items and transfers in novembre", () => {
  const netflix = (transactionId: Id) => ({
    lineId: L.netflix,
    month: NOV,
    amount: 1349 as Cents,
    date: "2026-11-15" as IsoDate,
    accountId: A.compteCourant,
    transactionId,
  });

  it("_Valider_ into closed novembre is taken: its amount carried", async () => {
    await validateDue(t.db, netflix(newId()), { today });
    expect((await expectCarried([[NOV, DEC, -2549]])).decembreMoved).toBe(
      -1349,
    );
  });

  it("_Valider_ through the sync, replayed: one row, one carry", async () => {
    const op: SyncOp = {
      opId: newId(),
      kind: "due.validate",
      body: netflix(newId()),
    };
    const { results } = await runSync(t.db, [op, op], { today });
    expect(results.map((r) => r.status)).toEqual(["ok", "ok"]);
    expect((await expectCarried([[NOV, DEC, -2549]])).decembreMoved).toBe(
      -1349,
    );
  });

  it("_C’est fait_ dated in novembre: the carry stays the net", async () => {
    await markTransferDone(
      t.db,
      PT.voyageBilletsDeTrain,
      { date: "2026-12-01" as IsoDate, transactionId: newId() },
      { today },
    );
    expect(await storedSnapshots()).toEqual(snapshots);
    expect(await lateCarries()).toEqual([[NOV, DEC, -1200]]);
  });

  it("the Billets de train repay deleted: the expense counts whole in novembre; restored: as before", async () => {
    await deletePendingTransfer(t.db, PT.voyageBilletsDeTrain);
    expect((await expectCarried([[NOV, DEC, -19200]])).decembreMoved).toBe(
      -18000,
    );
    await restorePendingTransfer(t.db, PT.voyageBilletsDeTrain);
    expect((await expectCarried([[NOV, DEC, -1200]])).decembreMoved).toBe(0);
  });
});
