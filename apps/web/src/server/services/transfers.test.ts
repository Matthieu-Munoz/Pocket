// A pending transfer's life (phase 4 plan, Task A2; Decisions: C’est fait,
// undoing it, editing and deleting; Review Focus 2): listed while undone,
// _C’est fait_ writes its transfer once, deleting that transfer reopens it,
// and an undone one can be edited (within what its pot has), deleted and
// restored with its expense.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  ERROR_MESSAGES,
  formatMoney,
  type Id,
  type IsoDate,
  ignoredCloseTransferText,
  NBSP,
  newId,
  potCovered,
  type SyncOp,
  transactionUpsertSchema,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { listAccounts } from "./accounts";
import { insertBaselineWorld } from "./baseline.fixture";
import { getBootstrap } from "./bootstrap";
import { listPots } from "./pots";
import { runSync } from "./sync";
import {
  deleteTransaction,
  getTransaction,
  lockPots,
  restoreTransaction,
  upsertTransaction,
} from "./transactions";
import {
  allPendingTransfers,
  deletePendingTransfer,
  listPendingTransfers,
  markTransferDone,
  restorePendingTransfer,
  updatePendingTransfer,
} from "./transfers";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const T = exampleIds.transactions;
const PT = exampleIds.pendingTransfers;
const today = "2026-12-10" as IsoDate;
const billets = PT.voyageBilletsDeTrain;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

async function pendingRow(id: Id) {
  const [row] = await t.db
    .select()
    .from(schema.pendingTransfers)
    .where(sql`${schema.pendingTransfers.id} = ${id}`);
  if (!row) throw new Error(`No pending transfer ${id}`);
  return row;
}

async function voyage() {
  const pot = (await listPots(t.db, {})).find((p) => p.id === P.voyage);
  if (!pot) throw new Error("No Voyage");
  return pot;
}

async function balanceOf(accountId: Id) {
  const account = (await listAccounts(t.db, {})).find(
    (a) => a.id === accountId,
  );
  if (!account) throw new Error(`No account ${accountId}`);
  return account.balance;
}

const done = (id: Id, transactionId?: Id, date = today) =>
  markTransferDone(t.db, id, { date, transactionId }, { today });

/** _La poche Voyage contient 1 620,00 €._ */
const potSentence = (name: string, cents: number) =>
  `La poche ${name} contient ${formatMoney(cents, { centsMode: "always" })}.`;

describe("GET transfers/pending", () => {
  it("on the seed: only Billets de train's repay (the leftover one is done)", async () => {
    const { transfers } = await listPendingTransfers(t.db);
    expect(transfers.map((p) => p.id)).toEqual([billets]);
    expect(transfers[0]).toMatchObject({
      kind: "potRepay",
      amount: 18000,
      doneAt: null,
      deletedAt: null,
    });
  });

  it("leaves out a deleted one, and lists oldest first", async () => {
    const id = newId();
    await upsertTransaction(
      t.db,
      id,
      transactionUpsertSchema.parse({
        type: "expense",
        amount: 5000,
        date: today,
        accountId: A.compteCourant,
        lineId: null,
        paidFromPotId: P.provision,
      }),
      { today },
    );
    const both = await listPendingTransfers(t.db);
    expect(both.transfers.map((p) => p.sourceTransactionId)).toEqual([
      T.billetsDeTrain,
      id,
    ]);
    await deletePendingTransfer(t.db, billets);
    const one = await listPendingTransfers(t.db);
    expect(one.transfers.map((p) => p.sourceTransactionId)).toEqual([id]);
  });
});

describe("C’est fait", () => {
  it("writes the transfer Livret A/Voyage → Compte courant and closes the row", async () => {
    const before = await balanceOf(A.compteCourant);
    const transactionId = newId();
    const res = await done(billets, transactionId);
    expect(res.transaction).toMatchObject({
      id: transactionId,
      type: "transfer",
      amount: 18000,
      date: today,
      accountId: A.livretA,
      potId: P.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
      source: "manual",
      deletedAt: null,
    });
    expect(res.pendingTransfer.doneAt).not.toBeNull();
    expect(res.pendingTransfer.transferTransactionId).toBe(transactionId);
    const pot = await voyage();
    expect(pot.balance).toBe(162000);
    expect(pot.owedBack).toBe(0);
    expect(await balanceOf(A.compteCourant)).toBe(before + 18000);
    expect((await listPendingTransfers(t.db)).transfers).toEqual([]);
  });

  it("without a transactionId: the server chooses one", async () => {
    const res = await done(billets);
    expect(res.pendingTransfer.transferTransactionId).toBe(res.transaction.id);
  });

  it("again answers the stored pair, even with another transactionId", async () => {
    const first = await done(billets, newId());
    const again = await done(billets, first.transaction.id);
    expect(again).toEqual(first);
    const other = await done(billets, newId());
    expect(other).toEqual(first);
    const transfers = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.type} = 'transfer'`);
    expect(
      transfers.filter((r) => r.toAccountId === A.compteCourant && r.potId),
    ).toHaveLength(1);
  });

  it("a future date is a 400 futureDate", async () => {
    const error = await rejection(
      done(billets, newId(), "2026-12-11" as IsoDate),
    );
    expect(error).toMatchObject({
      status: 400,
      code: "invalid",
      message: VALIDATION_MESSAGES.futureDate,
    });
    expect((await pendingRow(billets)).doneAt).toBeNull();
  });

  it("a deleted or unknown pending transfer is a 404", async () => {
    await deletePendingTransfer(t.db, billets);
    expect((await rejection(done(billets))).status).toBe(404);
    expect((await rejection(done(newId()))).status).toBe(404);
  });

  it("deleting its transfer reopens the row; restoring the transfer closes it again", async () => {
    const res = await done(billets, newId());
    await deleteTransaction(t.db, res.transaction.id);
    const reopened = await pendingRow(billets);
    expect(reopened.doneAt).toBeNull();
    expect(reopened.transferTransactionId).toBe(res.transaction.id);
    const pot = await voyage();
    expect([pot.balance, pot.owedBack]).toEqual([180000, 18000]);
    expect((await listPendingTransfers(t.db)).transfers).toHaveLength(1);

    await restoreTransaction(t.db, res.transaction.id);
    const closed = await pendingRow(billets);
    expect(closed.doneAt).not.toBeNull();
    expect(closed.transferTransactionId).toBe(res.transaction.id);
  });

  it("a reopened row marked done again with a new transactionId names the new transfer", async () => {
    const first = await done(billets, newId());
    await deleteTransaction(t.db, first.transaction.id);
    const second = await done(billets, newId());
    expect(second.transaction.id).not.toBe(first.transaction.id);
    expect(second.pendingTransfer.transferTransactionId).toBe(
      second.transaction.id,
    );
    // The old transfer, restored later, doesn't close anything.
    await restoreTransaction(t.db, first.transaction.id);
    expect((await pendingRow(billets)).transferTransactionId).toBe(
      second.transaction.id,
    );
  });
});

describe("editing a pending transfer", () => {
  it("PATCH 15 000: the amount changes and the expense counts 30 €", async () => {
    const res = await updatePendingTransfer(t.db, billets, { amount: 15000 });
    expect(res.pendingTransfer.amount).toBe(15000);
    const expense = await getTransaction(t.db, T.billetsDeTrain);
    if (!expense) throw new Error("No Billets de train");
    const all = await t.db.select().from(schema.pendingTransfers);
    expect(expense.amount - potCovered(expense, all)).toBe(3000);
    const pot = await voyage();
    expect(pot.owedBack).toBe(15000);
  });

  it("above the expense is a 400 with the pot sentence", async () => {
    const error = await rejection(
      updatePendingTransfer(t.db, billets, { amount: 18001 }),
    );
    expect(error).toMatchObject({
      status: 400,
      code: "invalid",
      message: potSentence("Voyage", 180000),
    });
    expect(error.message).toBe(
      `La poche Voyage contient 1${" "}800,00${NBSP}€.`,
    );
  });

  it("above what the pot has is a 400 with the pot sentence", async () => {
    const id = newId();
    await upsertTransaction(
      t.db,
      id,
      transactionUpsertSchema.parse({
        type: "expense",
        amount: 170000,
        date: today,
        accountId: A.compteCourant,
        lineId: null,
        paidFromPotId: P.voyage,
      }),
      { today },
    );
    const [repay] = await t.db
      .select()
      .from(schema.pendingTransfers)
      .where(sql`${schema.pendingTransfers.sourceTransactionId} = ${id}`);
    if (!repay) throw new Error("No repay");
    expect(repay.amount).toBe(162000);
    const error = await rejection(
      updatePendingTransfer(t.db, repay.id, { amount: 162001 }),
    );
    expect(error).toMatchObject({
      status: 400,
      code: "invalid",
      message: potSentence("Voyage", 162000),
    });
    const ok = await updatePendingTransfer(t.db, repay.id, { amount: 100000 });
    expect(ok.pendingTransfer.amount).toBe(100000);
  });

  it("a done row is a 409; an unknown one a 404", async () => {
    await done(billets, newId());
    const error = await rejection(
      updatePendingTransfer(t.db, billets, { amount: 15000 }),
    );
    expect(error).toMatchObject({
      status: 409,
      code: "conflict",
      message: ERROR_MESSAGES.invalid,
    });
    expect(
      (await rejection(updatePendingTransfer(t.db, newId(), { amount: 1 })))
        .status,
    ).toBe(404);
  });
});

describe("deleting and restoring a pending transfer", () => {
  it("DELETE: soft-deleted, the expense's pot cleared; restore: both back", async () => {
    const deleted = await deletePendingTransfer(t.db, billets);
    expect(deleted.pendingTransfer.deletedAt).not.toBeNull();
    expect((await getTransaction(t.db, T.billetsDeTrain))?.paidFromPotId).toBe(
      null,
    );
    expect((await voyage()).owedBack).toBe(0);

    const restored = await restorePendingTransfer(t.db, billets);
    expect(restored.pendingTransfer).toMatchObject({
      id: billets,
      amount: 18000,
      deletedAt: null,
    });
    expect((await getTransaction(t.db, T.billetsDeTrain))?.paidFromPotId).toBe(
      P.voyage,
    );
    expect((await voyage()).owedBack).toBe(18000);
  });

  it("a repeated delete or restore changes nothing", async () => {
    const first = await deletePendingTransfer(t.db, billets);
    const again = await deletePendingTransfer(t.db, billets);
    expect(again).toEqual(first);
    await restorePendingTransfer(t.db, billets);
    const restored = await restorePendingTransfer(t.db, billets);
    expect(restored.pendingTransfer.deletedAt).toBeNull();
  });

  it("a close's leftover transfer ignored: kept with its deletedAt for both apps' summary, the month still closed and its snapshot as closed (round 2, item 9)", async () => {
    // Novembre's leftover transfer, undone first (the seed has it done).
    await deleteTransaction(t.db, T.virementResteNovembre);
    const before = await getBootstrap(t.db, { today, now: new Date() });
    const closeBefore = before.closes.find((c) => c.month === "2026-11");
    await deletePendingTransfer(t.db, PT.resteNovembre);

    // The phone's cache (bootstrap) and the web's close page (every stored
    // transfer) both still hold it, deleted: no new field, no new route.
    const after = await getBootstrap(t.db, { today, now: new Date() });
    const kept = after.pendingTransfers.find((p) => p.id === PT.resteNovembre);
    expect(kept?.deletedAt).not.toBeNull();
    expect(kept?.doneAt).toBeNull();
    const all = await allPendingTransfers(t.db);
    expect(
      all.find((p) => p.id === PT.resteNovembre)?.deletedAt,
    ).not.toBeNull();
    // Not reopened; its figures unchanged.
    const close = after.closes.find((c) => c.month === "2026-11");
    expect(close?.reopenedAt).toBeNull();
    expect(close?.snapshot).toEqual(closeBefore?.snapshot);
    if (!close) throw new Error("no novembre close");
    expect(ignoredCloseTransferText(close, after.pendingTransfers, after)).toBe(
      `Mis dans la poche Voyage, virement ignoré${NBSP}: l’argent est resté sur le compte courant.`,
    );

    // _Annuler_ restores it: no note any more.
    await restorePendingTransfer(t.db, PT.resteNovembre);
    const restored = await getBootstrap(t.db, { today, now: new Date() });
    expect(
      ignoredCloseTransferText(close, restored.pendingTransfers, restored),
    ).toBeNull();
  });

  it("a done row can't be deleted: 409", async () => {
    await done(billets, newId());
    const error = await rejection(deletePendingTransfer(t.db, billets));
    expect(error).toMatchObject({ status: 409, code: "conflict" });
  });

  it("restoring re-checks what the pot has", async () => {
    await deletePendingTransfer(t.db, billets);
    // Meanwhile Voyage pays 1 700 € of a hotel: 100 € left.
    await upsertTransaction(
      t.db,
      newId(),
      transactionUpsertSchema.parse({
        type: "expense",
        amount: 170000,
        date: today,
        accountId: A.compteCourant,
        lineId: null,
        paidFromPotId: P.voyage,
      }),
      { today },
    );
    const restored = await restorePendingTransfer(t.db, billets);
    expect(restored.pendingTransfer.amount).toBe(10000);
  });
});

describe("sync transfer.done", () => {
  const op = (id: Id, transactionId = newId()): SyncOp => ({
    opId: newId(),
    kind: "transfer.done",
    id,
    body: { date: today, transactionId },
  });

  it("goes through the same service, once per opId", async () => {
    const transactionId = newId();
    const o = op(billets, transactionId);
    const first = await runSync(t.db, [o], { today });
    expect(first.results).toEqual([{ opId: o.opId, status: "ok" }]);
    const row = await pendingRow(billets);
    expect(row.doneAt).not.toBeNull();
    expect(row.transferTransactionId).toBe(transactionId);
    const transfer = await getTransaction(t.db, transactionId);
    expect(transfer?.clientOpId).toBe(o.opId);
    const again = await runSync(t.db, [o], { today });
    expect(again).toEqual(first);
  });

  it("a deleted pending transfer is rejected not_found", async () => {
    await deletePendingTransfer(t.db, billets);
    const o = op(billets);
    const { results } = await runSync(t.db, [o], { today });
    expect(results).toEqual([
      {
        opId: o.opId,
        status: "rejected",
        code: "not_found",
        reason: ERROR_MESSAGES.not_found,
      },
    ]);
  });

  it("queued, then undone before sending: done then deleted leaves the row open", async () => {
    const transferId = newId();
    const o = op(billets, transferId);
    const { results } = await runSync(
      t.db,
      [o, { opId: newId(), kind: "tx.delete", id: transferId }],
      { today },
    );
    expect(results.map((r) => r.status)).toEqual(["ok", "ok"]);
    expect((await pendingRow(billets)).doneAt).toBeNull();
    expect((await voyage()).owedBack).toBe(18000);
  });
});

// Review Focus 1: a pot payment reads the pot's balance and its owed back in
// two statements, under the pot's lock. _C’est fait_ changes both at once (a
// transfer out of the pot, the row done), and so do deleting and restoring
// that transfer: each must wait for the pot's lock, or a payment between the
// two reads sees the old balance with the new owed back and covers more than
// the pot has (Voyage: 180 000 covered where 162 000 was available).
describe("the writes that open or close a pending row wait for its pot's lock", () => {
  /** Holds the pot's lock the way a pot payment does, until released. */
  async function holdPot(potId: Id) {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = () => {};
    const locked = new Promise<void>((resolve) => {
      held = resolve;
    });
    const finished = t.db.transaction(async (tx) => {
      await lockPots(tx, [potId]);
      held();
      await released;
    });
    await locked;
    return { release, finished };
  }

  /** Whether the write settles within `ms` (it mustn't while the pot is held). */
  const settlesWithin = (write: Promise<unknown>, ms = 300) =>
    Promise.race([
      write.then(
        () => true,
        () => true,
      ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
    ]);

  async function waitsForVoyage(write: () => Promise<unknown>) {
    const pot = await holdPot(P.voyage);
    const running = write();
    const early = await settlesWithin(running);
    pot.release();
    await pot.finished;
    await running;
    expect(early).toBe(false);
  }

  it("C’est fait", async () => {
    await waitsForVoyage(() => done(billets, newId()));
    expect((await pendingRow(billets)).doneAt).not.toBeNull();
    const pot = await voyage();
    expect([pot.balance, pot.owedBack]).toEqual([162000, 0]);
  });

  it("deleting its transfer, then restoring it", async () => {
    const res = await done(billets, newId());
    await waitsForVoyage(() => deleteTransaction(t.db, res.transaction.id));
    expect((await pendingRow(billets)).doneAt).toBeNull();
    await waitsForVoyage(() => restoreTransaction(t.db, res.transaction.id));
    expect((await pendingRow(billets)).doneAt).not.toBeNull();
  });

  it("an upsert bringing its deleted transfer back (a replay)", async () => {
    const res = await done(billets, newId());
    await deleteTransaction(t.db, res.transaction.id);
    const tx = res.transaction;
    await waitsForVoyage(() =>
      upsertTransaction(
        t.db,
        tx.id,
        transactionUpsertSchema.parse({
          type: tx.type,
          amount: tx.amount,
          date: tx.date,
          countsFor: tx.countsFor,
          accountId: tx.accountId,
          potId: tx.potId,
          toAccountId: tx.toAccountId,
          toPotId: tx.toPotId,
          lineId: tx.lineId,
        }),
        { today },
      ),
    );
    expect((await pendingRow(billets)).doneAt).not.toBeNull();
  });

  it("an upsert bringing its deleted transfer back from another pot", async () => {
    // The row it closes again draws on Voyage, the pot the stored transfer
    // names, whatever pot the replayed body names.
    const res = await done(billets, newId());
    await deleteTransaction(t.db, res.transaction.id);
    const tx = res.transaction;
    await waitsForVoyage(() =>
      upsertTransaction(
        t.db,
        tx.id,
        transactionUpsertSchema.parse({
          type: tx.type,
          amount: tx.amount,
          date: tx.date,
          countsFor: tx.countsFor,
          accountId: tx.accountId,
          potId: P.epargneGenerale,
          toAccountId: tx.toAccountId,
          toPotId: tx.toPotId,
          lineId: tx.lineId,
        }),
        { today },
      ),
    );
    expect((await pendingRow(billets)).doneAt).not.toBeNull();
  });
});

// Locks in one order everywhere (pots, the transaction row, the pending row).
// A `leftoverToPot` draws on no pot, so no pot lock lines up _C’est fait_
// with restoring its undone transfer: if _C’est fait_ took the pending row
// before the transfer's row, the two would wait on each other (40P01).
describe("C’est fait takes the transfer's row before the pending row", () => {
  const reste = PT.resteNovembre;
  const virement = T.virementResteNovembre;

  /** Holds the transaction row's lock the way a write does, until released. */
  async function holdTransaction(id: Id) {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = () => {};
    const locked = new Promise<void>((resolve) => {
      held = resolve;
    });
    const finished = t.db.transaction(async (tx) => {
      await tx
        .select({ id: schema.transactions.id })
        .from(schema.transactions)
        .where(sql`${schema.transactions.id} = ${id}`)
        .for("update");
      held();
      await released;
    });
    await locked;
    return { release, finished };
  }

  /** Whether another transaction can lock the pending row right now. */
  const pendingIsFree = (id: Id) =>
    t.db
      .transaction(async (tx) => {
        await tx
          .select({ id: schema.pendingTransfers.id })
          .from(schema.pendingTransfers)
          .where(sql`${schema.pendingTransfers.id} = ${id}`)
          .for("update", { noWait: true });
      })
      .then(
        () => true,
        () => false,
      );

  it("a reopened leftoverToPot marked done again with its undone transfer", async () => {
    await deleteTransaction(t.db, virement);
    const reopened = await pendingRow(reste);
    expect([reopened.fromPotId, reopened.doneAt]).toEqual([null, null]);
    expect(reopened.transferTransactionId).toBe(virement);

    const row = await holdTransaction(virement);
    const running = done(reste, virement);
    const early = await Promise.race([
      running.then(
        () => true,
        () => true,
      ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 300)),
    ]);
    // While it waits for the transfer's row, it holds nothing after it.
    const free = await pendingIsFree(reste);
    row.release();
    await row.finished;
    const res = await running;
    expect(early).toBe(false);
    expect(free).toBe(true);
    expect(res.transaction.id).toBe(virement);
    expect((await pendingRow(reste)).doneAt).not.toBeNull();
  });
});
