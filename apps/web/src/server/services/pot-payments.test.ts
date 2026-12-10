// Paying an expense from a pot (phase 4 plan, Task A1; Decisions: what a pot
// payment writes; Review Focus 1 and 2): the transactions service writes the
// expense's `potRepay` pending transfer in the same database transaction,
// covers only what the pot has available, and keeps the two in step through
// edits, deletes and restores.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  type PendingTransfer,
  transactionUpsertSchema,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { ServiceError } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { validateDue } from "./due";
import { getMonthSummary } from "./months";
import { archivePot } from "./pots";
import {
  deleteTransaction,
  restoreTransaction,
  upsertTransaction,
} from "./transactions";
import { insertExampleWorld } from "./transactions.fixture";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const T = exampleIds.transactions;
const PT = exampleIds.pendingTransfers;
const today = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;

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

type Body = Partial<z.input<typeof transactionUpsertSchema>>;

const expense = (fields: Body = {}) =>
  transactionUpsertSchema.parse({
    type: "expense",
    amount: 25000,
    date: today,
    accountId: A.compteCourant,
    lineId: null,
    description: "Hôtel",
    name: null,
    emoji: null,
    paidFromPotId: P.voyage,
    ...fields,
  });

const put = (id: Id, fields: Body = {}) =>
  upsertTransaction(t.db, id, expense(fields), { today });

/** Every potRepay of the expense, deleted ones included. */
async function repaysOf(id: Id): Promise<PendingTransfer[]> {
  return t.db
    .select()
    .from(schema.pendingTransfers)
    .where(
      sql`${schema.pendingTransfers.sourceTransactionId} = ${id} and ${schema.pendingTransfers.kind} = 'potRepay'`,
    )
    .orderBy(schema.pendingTransfers.createdAt);
}

const live = (rows: PendingTransfer[]) =>
  rows.filter((r) => r.deletedAt === null);

async function storedPot(id: Id): Promise<Id | null> {
  const [row] = await t.db
    .select({ paidFromPotId: schema.transactions.paidFromPotId })
    .from(schema.transactions)
    .where(sql`${schema.transactions.id} = ${id}`);
  return row?.paidFromPotId ?? null;
}

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

/** Empties Provision (116,68 €) with a transfer out of it. */
const emptyProvision = () =>
  upsertTransaction(
    t.db,
    newId(),
    transactionUpsertSchema.parse({
      type: "transfer",
      amount: 11668,
      date: today,
      accountId: A.livretA,
      potId: P.provision,
      toAccountId: A.compteCourant,
      lineId: null,
    }),
    { today },
  );

describe("an expense paid from a pot writes its potRepay", () => {
  it("25 000 from Voyage (available 162 000) on Compte courant: one repay of 25 000 with the given id", async () => {
    const id = newId();
    const pendingTransferId = newId();
    const res = await put(id, { pendingTransferId });
    expect(res.transaction.paidFromPotId).toBe(P.voyage);
    const repays = await repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]).toMatchObject({
      id: pendingTransferId,
      kind: "potRepay",
      fromAccountId: A.livretA,
      fromPotId: P.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
      amount: 25000,
      sourceTransactionId: id,
      sourceMonth: DEC,
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
    });
  });

  it("the repay's sourceMonth is the expense's counted month", async () => {
    const id = newId();
    // Dated 3 December, before the start day (5): it counts for novembre.
    await put(id, { date: "2026-12-03" });
    const [repay] = await repaysOf(id);
    expect(repay?.sourceMonth).toBe("2026-11");
  });

  it("15 000 from Provision (116,68 €) repays 11 668: the pot covers what it has", async () => {
    const id = newId();
    await put(id, { amount: 15000, paidFromPotId: P.provision });
    const repays = await repaysOf(id);
    expect(repays.map((r) => r.amount)).toEqual([11668]);
    expect(await storedPot(id)).toBe(P.provision);
  });

  it("from a pot emptied first: no repay, and the expense isn't pot-paid", async () => {
    await emptyProvision();
    const id = newId();
    const res = await put(id, { amount: 5000, paidFromPotId: P.provision });
    expect(res.transaction.paidFromPotId).toBeNull();
    expect(await repaysOf(id)).toEqual([]);
    expect(await storedPot(id)).toBeNull();
  });

  it("the same PUT twice gives one repay", async () => {
    const id = newId();
    const pendingTransferId = newId();
    await put(id, { pendingTransferId });
    const again = await put(id, { pendingTransferId });
    expect(again.transaction.paidFromPotId).toBe(P.voyage);
    const repays = await repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]?.id).toBe(pendingTransferId);
    expect(repays[0]?.amount).toBe(25000);
  });

  it("the same PUT without a pendingTransferId keeps its one repay", async () => {
    const id = newId();
    await put(id);
    await put(id);
    expect(await repaysOf(id)).toHaveLength(1);
  });

  it("editing the amount up re-checks: the repay follows, capped at available + its own", async () => {
    const id = newId();
    await put(id, { amount: 5000, paidFromPotId: P.provision });
    expect((await repaysOf(id)).map((r) => r.amount)).toEqual([5000]);
    await put(id, { amount: 15000, paidFromPotId: P.provision });
    expect((await repaysOf(id)).map((r) => r.amount)).toEqual([11668]);
    // Voyage: 162 000 available besides this expense.
    const big = newId();
    await put(big, { amount: 100000 });
    await put(big, { amount: 170000 });
    expect((await repaysOf(big)).map((r) => r.amount)).toEqual([162000]);
    // Down again: the repay follows.
    await put(big, { amount: 20000 });
    expect((await repaysOf(big)).map((r) => r.amount)).toEqual([20000]);
  });

  it("editing the seed's Billets de train (description) keeps its repay as it is", async () => {
    await upsertTransaction(
      t.db,
      T.billetsDeTrain,
      expense({
        amount: 18000,
        date: "2026-12-01",
        description: "Billets de train aller-retour",
      }),
      { today },
    );
    const repays = await repaysOf(T.billetsDeTrain);
    expect(repays).toHaveLength(1);
    expect(repays[0]).toMatchObject({
      id: PT.voyageBilletsDeTrain,
      amount: 18000,
      sourceMonth: "2026-11",
      deletedAt: null,
    });
  });

  it("switching pots moves the repay (same row, new pot and amount)", async () => {
    const id = newId();
    const pendingTransferId = newId();
    await put(id, { pendingTransferId });
    await put(id, { paidFromPotId: P.provision });
    const repays = await repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]).toMatchObject({
      id: pendingTransferId,
      fromPotId: P.provision,
      fromAccountId: A.livretA,
      amount: 11668,
      deletedAt: null,
    });
  });

  it("changing the expense's account moves the repay's destination", async () => {
    const id = newId();
    await put(id);
    await put(id, { accountId: A.especes });
    const [repay] = await repaysOf(id);
    expect(repay?.toAccountId).toBe(A.especes);
  });

  it("clearing the pot soft-deletes the repay", async () => {
    const id = newId();
    await put(id);
    const res = await put(id, { paidFromPotId: null });
    expect(res.transaction.paidFromPotId).toBeNull();
    const repays = await repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]?.deletedAt).not.toBeNull();
  });

  it("choosing a pot again after clearing it gives a live repay", async () => {
    const id = newId();
    await put(id);
    await put(id, { paidFromPotId: null });
    await put(id);
    expect(live(await repaysOf(id))).toHaveLength(1);
  });

  it("an expense paid from a pot in another account is fine; an archived pot is a 400", async () => {
    const id = newId();
    const res = await put(id, {
      accountId: A.compteCourant,
      paidFromPotId: P.voyage,
    });
    expect(res.transaction.paidFromPotId).toBe(P.voyage);
    await archivePot(t.db, P.epargneGenerale);
    const error = await rejection(
      put(newId(), { paidFromPotId: P.epargneGenerale }),
    );
    expect(error).toMatchObject({
      status: 400,
      code: "invalid",
      message: ERROR_MESSAGES.invalid,
    });
  });

  it("only an expense can be paid from a pot: a refund with paidFromPotId is a 400", async () => {
    const error = await rejection(put(newId(), { type: "refund" }));
    expect(error).toMatchObject({ status: 400, code: "invalid" });
  });

  it("two pot payments on Provision at once never cover more than it has", async () => {
    const a = newId();
    const b = newId();
    await Promise.all([
      put(a, { amount: 10000, paidFromPotId: P.provision }),
      put(b, { amount: 10000, paidFromPotId: P.provision }),
    ]);
    const amounts = [...(await repaysOf(a)), ...(await repaysOf(b))].map(
      (r) => r.amount,
    );
    expect(amounts.reduce((s, x) => s + x, 0)).toBe(11668);
    expect(amounts.sort((x, y) => x - y)).toEqual([1668, 10000]);
  });
});

describe("a pot-paid expense deleted and restored", () => {
  it("delete: its undone repay is deleted with the same deleted_at; restore: back, same id", async () => {
    const id = newId();
    const pendingTransferId = newId();
    await put(id, { pendingTransferId });
    const deleted = await deleteTransaction(t.db, id);
    const [gone] = await repaysOf(id);
    expect(gone?.deletedAt).not.toBeNull();
    expect(gone?.deletedAt).toBe(deleted.transaction.deletedAt);

    const restored = await restoreTransaction(t.db, id);
    expect(restored.transaction.paidFromPotId).toBe(P.voyage);
    const repays = await repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]).toMatchObject({
      id: pendingTransferId,
      amount: 25000,
      deletedAt: null,
    });
  });

  it("a repay deleted on its own before the expense stays deleted when the expense comes back", async () => {
    const id = newId();
    await put(id);
    await put(id, { paidFromPotId: null });
    await deleteTransaction(t.db, id);
    await restoreTransaction(t.db, id);
    expect(live(await repaysOf(id))).toEqual([]);
  });

  it("restoring re-checks the repay against what the pot has now", async () => {
    const first = newId();
    await put(first, { amount: 11668, paidFromPotId: P.provision });
    await deleteTransaction(t.db, first);
    // Meanwhile 100 € is paid from Provision.
    await put(newId(), { amount: 10000, paidFromPotId: P.provision });
    await restoreTransaction(t.db, first);
    expect(live(await repaysOf(first)).map((r) => r.amount)).toEqual([1668]);
  });

  it("restoring when the pot has nothing left: no repay, and the expense isn't pot-paid", async () => {
    const first = newId();
    await put(first, { amount: 5000, paidFromPotId: P.provision });
    await deleteTransaction(t.db, first);
    await emptyProvision();
    const restored = await restoreTransaction(t.db, first);
    expect(restored.transaction.paidFromPotId).toBeNull();
    expect(live(await repaysOf(first))).toEqual([]);
    expect(await storedPot(first)).toBeNull();
  });

  it("an upsert on the deleted expense (a replay) brings back the same repay", async () => {
    const id = newId();
    const pendingTransferId = newId();
    await put(id, { pendingTransferId });
    await deleteTransaction(t.db, id);
    await put(id, { pendingTransferId });
    const repays = await repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]).toMatchObject({ id: pendingTransferId, deletedAt: null });
  });

  it("a done repay survives the expense's delete", async () => {
    const id = newId();
    await put(id);
    await t.db
      .update(schema.pendingTransfers)
      .set({ doneAt: "2026-12-10T10:00:00.000Z" })
      .where(sql`${schema.pendingTransfers.sourceTransactionId} = ${id}`);
    await deleteTransaction(t.db, id);
    const [repay] = await repaysOf(id);
    expect(repay?.deletedAt).toBeNull();
    expect(repay?.doneAt).not.toBeNull();
  });
});

describe("once its repay is done, an expense keeps its pot", () => {
  async function doneExpense(): Promise<Id> {
    const id = newId();
    await put(id);
    await t.db
      .update(schema.pendingTransfers)
      .set({ doneAt: "2026-12-10T10:00:00.000Z" })
      .where(sql`${schema.pendingTransfers.sourceTransactionId} = ${id}`);
    return id;
  }

  it("changing its pot is a 409", async () => {
    const id = await doneExpense();
    const error = await rejection(put(id, { paidFromPotId: P.provision }));
    expect(error).toMatchObject({
      status: 409,
      code: "conflict",
      message: ERROR_MESSAGES.invalid,
    });
  });

  it("clearing its pot is a 409", async () => {
    const id = await doneExpense();
    const error = await rejection(put(id, { paidFromPotId: null }));
    expect(error).toMatchObject({ status: 409, code: "conflict" });
  });

  it("its amount can still change; the done repay stays as it is", async () => {
    const id = await doneExpense();
    const res = await put(id, { amount: 20000 });
    expect(res.transaction.amount).toBe(20000);
    expect(res.transaction.paidFromPotId).toBe(P.voyage);
    const repays = await repaysOf(id);
    expect(repays.map((r) => [r.amount, r.deletedAt])).toEqual([[25000, null]]);
  });
});

describe("the month counts only what the pot didn't cover", () => {
  it("GET months/2026-12/summary: unplanned counts only the uncovered part", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    // Fully covered by Voyage: nothing in hors plan.
    await put(newId(), { amount: 25000 });
    const covered = await getMonthSummary(t.db, DEC, today);
    expect(covered.unplanned).toEqual(before.unplanned);
    // 150 € from Provision (116,68 €): 33,32 € counts, as one more expense.
    await put(newId(), { amount: 15000, paidFromPotId: P.provision });
    const short = await getMonthSummary(t.db, DEC, today);
    expect(short.unplanned).toEqual({
      amount: before.unplanned.amount + 3332,
      count: before.unplanned.count + 1,
    });
  });

  it("deleting the repay's pot payment makes the whole expense count in unplanned", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    const id = newId();
    await put(id, { amount: 25000 });
    await put(id, { amount: 25000, paidFromPotId: null });
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.unplanned).toEqual({
      amount: before.unplanned.amount + 25000,
      count: before.unplanned.count + 1,
    });
  });

  it("an expense of 250 € from Voyage adds 0 to spent and leaves left to spend as it was", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    await put(newId());
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures.spent).toBe(before.figures.spent);
    expect(after.figures.leftToSpend).toBe(before.figures.leftToSpend);
  });

  it("250 € from Provision (116,68 €) adds 133,32 € to spent", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    await put(newId(), { paidFromPotId: P.provision });
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures.spent).toBe(before.figures.spent + 13332);
  });
});

// A bill line with `paidFromPotId` (a set-aside: Assurance auto from
// Provision) is paid from its pot when it lands, whether the server logs it
// (automatic) or the user validates it: the same potRepay as an upsert, so
// the month it lands in isn't hit (02-concepts § Set-aside; Review Focus 3).
describe("a pot-paid bill logged automatically or validated writes its potRepay", () => {
  const L = exampleIds.lines;
  const dec11 = "2026-12-11" as IsoDate;

  /** Assurance auto falls due on 11 December instead of 30 July. */
  const dueInDecember = () =>
    t.db
      .update(schema.lines)
      .set({ anchorMonth: DEC, dueDay: 11 })
      .where(sql`${schema.lines.id} = ${L.assuranceAuto}`);

  const assuranceRows = () =>
    t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.lineId} = ${L.assuranceAuto}`);

  const validate = (transactionId: Id) =>
    validateDue(
      t.db,
      {
        lineId: L.assuranceAuto,
        month: DEC,
        amount: 35000,
        accountId: A.compteCourant,
        date: today,
        transactionId,
      },
      { today },
    );

  it("logged on its day: 350 € from Provision (116,68 €) repays 11 668, once", async () => {
    await dueInDecember();
    await ensureAutomaticLogged(t.db, dec11);
    await ensureAutomaticLogged(t.db, dec11);
    const [row, ...others] = await assuranceRows();
    expect(others).toEqual([]);
    if (!row) throw new Error("Not logged");
    expect(row).toMatchObject({
      source: "automatic",
      amount: 35000,
      paidFromPotId: P.provision,
    });
    expect(live(await repaysOf(row.id))).toEqual([
      expect.objectContaining({
        fromAccountId: A.livretA,
        fromPotId: P.provision,
        toAccountId: A.compteCourant,
        toPotId: null,
        amount: 11668,
        sourceMonth: DEC,
        doneAt: null,
      }),
    ]);
  });

  it("two calls at once: one row, one repay", async () => {
    await dueInDecember();
    await Promise.all([
      ensureAutomaticLogged(t.db, dec11),
      ensureAutomaticLogged(t.db, dec11),
    ]);
    expect(await assuranceRows()).toHaveLength(1);
    const repays = await t.db
      .select()
      .from(schema.pendingTransfers)
      .where(sql`${schema.pendingTransfers.fromPotId} = ${P.provision}`);
    expect(live(repays).map((r) => r.amount)).toEqual([11668]);
  });

  it("from an emptied pot: logged as a plain bill, no repay", async () => {
    await dueInDecember();
    await emptyProvision();
    await ensureAutomaticLogged(t.db, dec11);
    const [row] = await assuranceRows();
    if (!row) throw new Error("Not logged");
    expect(row.paidFromPotId).toBeNull();
    expect(await repaysOf(row.id)).toEqual([]);
  });

  it("from an archived pot: logged as a plain bill, and the summary still answers", async () => {
    await dueInDecember();
    await archivePot(t.db, P.provision);
    await getMonthSummary(t.db, DEC, dec11);
    const [row] = await assuranceRows();
    if (!row) throw new Error("Not logged");
    expect(row.paidFromPotId).toBeNull();
  });

  it("validated: the expense is paid from Provision, once per transactionId", async () => {
    const id = newId();
    const first = await validate(id);
    await validate(id);
    expect(first.transaction).toMatchObject({
      source: "due",
      paidFromPotId: P.provision,
    });
    expect(await storedPot(id)).toBe(P.provision);
    expect(live(await repaysOf(id))).toEqual([
      expect.objectContaining({ amount: 11668, sourceMonth: DEC }),
    ]);
  });

  it("validated with a pendingTransferId: the repay takes that id, as the phone's optimistic copy does", async () => {
    const id = newId();
    const repayId = newId();
    await validateDue(
      t.db,
      {
        lineId: L.assuranceAuto,
        month: DEC,
        amount: 35000,
        accountId: A.compteCourant,
        date: today,
        transactionId: id,
        pendingTransferId: repayId,
      },
      { today },
    );
    expect(live(await repaysOf(id)).map((r) => r.id)).toEqual([repayId]);
  });

  it("validated from an archived pot: a plain bill", async () => {
    await archivePot(t.db, P.provision);
    const id = newId();
    const res = await validate(id);
    expect(res.transaction.paidFromPotId).toBeNull();
    expect(await repaysOf(id)).toEqual([]);
  });

  it("a set-aside bill paid in full by its pot adds 0 to committed", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    await dueInDecember();
    await validateDue(
      t.db,
      {
        lineId: L.assuranceAuto,
        month: DEC,
        amount: 10000,
        accountId: A.compteCourant,
        date: today,
        transactionId: newId(),
      },
      { today },
    );
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures.committed).toBe(before.figures.committed);
  });

  it("Assurance auto validated from Provision (116,68 €) adds only 233,32 € to committed", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    await dueInDecember();
    // Not paid yet: what Provision can't cover counts already.
    const due = await getMonthSummary(t.db, DEC, today);
    expect(due.figures.committed).toBe(before.figures.committed + 23332);
    await validate(newId());
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures.committed).toBe(before.figures.committed + 23332);
  });
});
