// Pending transfers as commands (Task L2): the service's tests
// (`transfers.test.ts`) against the state in memory. The lock-order cases
// are gone (one serial command queue per device); the sync's replay cases
// become a command run twice.
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES, VALIDATION_MESSAGES } from "../api/errors";
import type { Id, IsoDate } from "../domain/primitives";
import { potCovered } from "../engine/pots";
import { exampleIds as X } from "../fixtures/example-world";
import { NBSP } from "../format/money";
import { ignoredCloseTransferText } from "../ui/close";
import { ledgerPendingTransfers } from "./late-changes";
import { DEC, Ledger, NOT_FOUND, NOV } from "./ledger.testkit";

const A = X.accounts;
const P = X.pots;
const L = X.lines;
const T = X.transactions;
const PT = X.pendingTransfers;
const today = "2026-12-10" as IsoDate;
const billets = PT.voyageBilletsDeTrain;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

const done = (id: Id, transactionId?: Id, date = today) =>
  ledger.ok({ type: "transfer.done", id, body: { date, transactionId } });
const update = (id: Id, amount: number) =>
  ledger.run({ type: "transfer.update", id, body: { amount } });
const remove = (id: Id) => ledger.ok({ type: "transfer.delete", id });
const restore = (id: Id) => ledger.ok({ type: "transfer.restore", id });
const voyage = () => ledger.potBalance(P.voyage);
const paidFromPot = (fields: Record<string, unknown>) =>
  ledger.ok({
    type: "transaction.upsert",
    id: ledger.newId(),
    body: {
      type: "expense",
      amount: 170000,
      date: today,
      accountId: A.compteCourant,
      paidFromPotId: P.voyage,
      ...fields,
    },
  });

/** _La poche Voyage contient 1 620,00 €._ */
const potSentence = (cents: string) =>
  `La poche Voyage contient ${cents}${NBSP}€.`;

describe("the pending list", () => {
  it("on the seed: only Billets de train's repay (the leftover one is done)", () => {
    expect(ledger.listPending()).toEqual([
      expect.objectContaining({
        id: billets,
        kind: "potRepay",
        amount: 18000,
        doneAt: null,
        deletedAt: null,
      }),
    ]);
  });

  it("leaves out a deleted one, and lists oldest first", () => {
    const { transaction } = paidFromPot({
      amount: 5000,
      paidFromPotId: P.provision,
    });
    expect(ledger.listPending().map((p) => p.sourceTransactionId)).toEqual([
      T.billetsDeTrain,
      transaction.id,
    ]);
    remove(billets);
    expect(ledger.listPending().map((p) => p.sourceTransactionId)).toEqual([
      transaction.id,
    ]);
  });
});

describe("transfer.done (C’est fait)", () => {
  it.each(["source", "destination", "pot"] as const)(
    "waits for the archived %s before settlement, and keeps completed retries idempotent",
    (target) => {
      const id = target === "destination" ? A.compteCourant : A.livretA;
      const archive = () =>
        target === "pot"
          ? ledger.ok({ type: "pot.archive", id: P.voyage })
          : ledger.ok({ type: "account.archive", id });
      archive();
      const before = ledger.accountBalance(A.livretA);
      expect(
        ledger.refused({
          type: "transfer.done",
          id: billets,
          body: { date: today },
        }).error,
      ).toBe("invalid");
      expect(ledger.accountBalance(A.livretA)).toBe(before);
      expect(ledger.pending(billets).doneAt).toBeNull();
      if (target === "pot") ledger.ok({ type: "pot.unarchive", id: P.voyage });
      else ledger.ok({ type: "account.unarchive", id });
      const saved = done(billets);
      archive();
      expect(done(billets)).toEqual(saved);
      expect(ledger.accountBalance(A.livretA)).toBe(before - 18000);
    },
  );

  it("writes the transfer Livret A/Voyage → Compte courant and closes the row", () => {
    const before = ledger.accountBalance(A.compteCourant);
    const transactionId = ledger.newId();
    const res = done(billets, transactionId);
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
      name: null,
      emoji: null,
    });
    expect(res.pendingTransfer.doneAt).not.toBeNull();
    expect(res.pendingTransfer.transferTransactionId).toBe(transactionId);
    expect(voyage()).toEqual({ balance: 162000, owedBack: 0 });
    expect(ledger.accountBalance(A.compteCourant)).toBe(before + 18000);
    expect(ledger.listPending()).toEqual([]);
  });

  it("without a transactionId: the command makes one", () => {
    const res = done(billets);
    expect(res.pendingTransfer.transferTransactionId).toBe(res.transaction.id);
  });

  it("again answers the stored pair, even with another transactionId, writing nothing", () => {
    const first = done(billets, ledger.newId());
    expect(done(billets, first.transaction.id)).toEqual(first);
    const other = ledger.run({
      type: "transfer.done",
      id: billets,
      body: { date: today, transactionId: ledger.newId() },
    });
    expect(other).toEqual({ writes: [], result: first, notes: [] });
    expect(
      ledger
        .transactions()
        .filter(
          (t) =>
            t.type === "transfer" &&
            t.toAccountId === A.compteCourant &&
            t.potId,
        ),
    ).toHaveLength(1);
  });

  it("a future date is invalid futureDate", () => {
    expect(
      ledger.refused({
        type: "transfer.done",
        id: billets,
        body: { date: "2026-12-11" as IsoDate, transactionId: ledger.newId() },
      }),
    ).toEqual({ error: "invalid", message: VALIDATION_MESSAGES.futureDate });
    expect(ledger.pending(billets).doneAt).toBeNull();
  });

  it("a deleted or unknown pending transfer is not_found", () => {
    remove(billets);
    for (const id of [billets, ledger.newId()]) {
      expect(
        ledger.refused({ type: "transfer.done", id, body: { date: today } }),
      ).toEqual({ error: "not_found", message: NOT_FOUND });
    }
  });

  it("a transactionId naming another transaction is a conflict", () => {
    expect(
      ledger.refused({
        type: "transfer.done",
        id: billets,
        body: { date: today, transactionId: T.croquettes },
      }),
    ).toEqual({ error: "conflict", message: ERROR_MESSAGES.invalid });
  });

  it("deleting its transfer reopens the row; restoring the transfer closes it again", () => {
    const res = done(billets, ledger.newId());
    ledger.ok({ type: "transaction.delete", id: res.transaction.id });
    const reopened = ledger.pending(billets);
    expect(reopened.doneAt).toBeNull();
    expect(reopened.transferTransactionId).toBe(res.transaction.id);
    expect(voyage()).toEqual({ balance: 180000, owedBack: 18000 });
    expect(ledger.listPending()).toHaveLength(1);

    ledger.ok({ type: "transaction.restore", id: res.transaction.id });
    const closed = ledger.pending(billets);
    expect(closed.doneAt).not.toBeNull();
    expect(closed.transferTransactionId).toBe(res.transaction.id);
  });

  it("an upsert bringing its deleted transfer back (a replay) closes the row again", () => {
    const { transaction: tx } = done(billets, ledger.newId());
    ledger.ok({ type: "transaction.delete", id: tx.id });
    ledger.ok({
      type: "transaction.upsert",
      id: tx.id,
      body: {
        type: tx.type,
        amount: tx.amount,
        date: tx.date,
        countsFor: tx.countsFor,
        accountId: tx.accountId,
        potId: tx.potId,
        toAccountId: tx.toAccountId,
        toPotId: tx.toPotId,
        lineId: tx.lineId,
      },
    });
    expect(ledger.pending(billets).doneAt).not.toBeNull();
  });

  it("a reopened row marked done again with a new transactionId names the new transfer", () => {
    const first = done(billets, ledger.newId());
    ledger.ok({ type: "transaction.delete", id: first.transaction.id });
    const second = done(billets, ledger.newId());
    expect(second.transaction.id).not.toBe(first.transaction.id);
    expect(second.pendingTransfer.transferTransactionId).toBe(
      second.transaction.id,
    );
    // The old transfer, restored later, doesn't close anything.
    ledger.ok({ type: "transaction.restore", id: first.transaction.id });
    expect(ledger.pending(billets).transferTransactionId).toBe(
      second.transaction.id,
    );
  });

  it("a reopened leftoverToPot marked done again with its undone transfer", () => {
    ledger.ok({ type: "transaction.delete", id: T.virementResteNovembre });
    const reopened = ledger.pending(PT.resteNovembre);
    expect([reopened.fromPotId, reopened.doneAt]).toEqual([null, null]);
    const res = done(PT.resteNovembre, T.virementResteNovembre);
    expect(res.transaction.id).toBe(T.virementResteNovembre);
    expect(res.transaction.deletedAt).toBeNull();
    expect(ledger.pending(PT.resteNovembre).doneAt).not.toBeNull();
  });

  it("done then its transfer deleted (made and undone offline) leaves the row open", () => {
    const transferId = ledger.newId();
    done(billets, transferId);
    ledger.ok({ type: "transaction.delete", id: transferId });
    expect(ledger.pending(billets).doneAt).toBeNull();
    expect(voyage().owedBack).toBe(18000);
  });
});

describe("transfer.update", () => {
  it("15 000: the amount changes and the expense counts 30 €", () => {
    const res = update(billets, 15000);
    if ("error" in res) throw new Error(res.message);
    expect(res.result.pendingTransfer.amount).toBe(15000);
    // Billets de train counts for novembre, closed: a late change.
    expect(res.notes).toEqual([{ code: "closedMonth", month: NOV }]);
    const expense = ledger.tx(T.billetsDeTrain);
    if (!expense) throw new Error("No Billets de train");
    expect(
      expense.amount -
        potCovered(expense, ledgerPendingTransfers(ledger.state)),
    ).toBe(3000);
    expect(voyage().owedBack).toBe(15000);
  });

  it("the same amount writes nothing", () => {
    expect(update(billets, 18000)).toMatchObject({ writes: [] });
  });

  it("above the expense is invalid with the pot sentence", () => {
    expect(update(billets, 18001)).toEqual({
      error: "invalid",
      message: potSentence("1 800,00"),
    });
  });

  it("above what the pot has is invalid with the pot sentence", () => {
    const { transaction } = paidFromPot({});
    const [repay] = ledger.repaysOf(transaction.id);
    if (!repay) throw new Error("No repay");
    expect(repay.amount).toBe(162000);
    expect(update(repay.id, 162001)).toEqual({
      error: "invalid",
      message: potSentence("1 620,00"),
    });
    const ok = update(repay.id, 100000);
    if ("error" in ok) throw new Error(ok.message);
    expect(ok.result.pendingTransfer.amount).toBe(100000);
  });

  it("a done row is a conflict; an unknown one not_found", () => {
    done(billets, ledger.newId());
    expect(update(billets, 15000)).toEqual({
      error: "conflict",
      message: ERROR_MESSAGES.invalid,
    });
    expect(update(ledger.newId(), 1)).toEqual({
      error: "not_found",
      message: NOT_FOUND,
    });
  });
});

describe("transfer.delete and transfer.restore", () => {
  it("delete: soft-deleted, the expense's pot cleared; restore: both back", () => {
    const deleted = remove(billets);
    expect(deleted.pendingTransfer.deletedAt).not.toBeNull();
    expect(ledger.tx(T.billetsDeTrain)?.paidFromPotId).toBeNull();
    expect(voyage().owedBack).toBe(0);

    const restored = restore(billets);
    expect(restored.pendingTransfer).toMatchObject({
      id: billets,
      amount: 18000,
      deletedAt: null,
    });
    expect(ledger.tx(T.billetsDeTrain)?.paidFromPotId).toBe(P.voyage);
    expect(voyage().owedBack).toBe(18000);
  });

  it("a repeated delete or restore changes nothing", () => {
    const first = remove(billets);
    expect(ledger.run({ type: "transfer.delete", id: billets })).toEqual({
      writes: [],
      result: first,
      notes: [],
    });
    restore(billets);
    expect(ledger.run({ type: "transfer.restore", id: billets })).toMatchObject(
      { writes: [], result: { pendingTransfer: { deletedAt: null } } },
    );
  });

  it("a close's leftover transfer ignored: kept with its deletedAt, the month still closed and its snapshot as closed", () => {
    // Novembre's leftover transfer, undone first (the seed has it done).
    ledger.ok({ type: "transaction.delete", id: T.virementResteNovembre });
    const close = ledger.state.get("monthClose", X.closes.novembre);
    if (!close) throw new Error("no novembre close");
    remove(PT.resteNovembre);
    const kept = ledger.pending(PT.resteNovembre);
    expect(kept.deletedAt).not.toBeNull();
    expect(kept.doneAt).toBeNull();
    expect(ledger.state.get("monthClose", X.closes.novembre)).toEqual(close);
    const world = {
      pots: ledger.state.all("pot"),
      accounts: ledger.state.all("account"),
    };
    expect(
      ignoredCloseTransferText(
        close,
        ledgerPendingTransfers(ledger.state),
        world,
      ),
    ).toBe(
      `Mis dans la poche Voyage, virement ignoré${NBSP}: l’argent est resté sur le compte courant.`,
    );
    restore(PT.resteNovembre);
    expect(
      ignoredCloseTransferText(
        close,
        ledgerPendingTransfers(ledger.state),
        world,
      ),
    ).toBeNull();
  });

  it("a done row can't be deleted: conflict", () => {
    done(billets, ledger.newId());
    expect(ledger.refused({ type: "transfer.delete", id: billets }).error).toBe(
      "conflict",
    );
  });

  it("restoring re-checks what the pot has", () => {
    remove(billets);
    // Meanwhile Voyage pays 1 700 € of a hotel: 100 € left.
    paidFromPot({});
    expect(restore(billets).pendingTransfer.amount).toBe(10000);
  });

  it("restoring when the pot has nothing left is invalid with the pot sentence", () => {
    remove(billets);
    paidFromPot({ amount: 180000 });
    expect(ledger.refused({ type: "transfer.restore", id: billets })).toEqual({
      error: "invalid",
      message: potSentence("0,00"),
    });
  });

  it("restoring a repay whose expense is gone is not_found; one with another live repay a conflict", () => {
    remove(billets);
    ledger.ok({ type: "transaction.delete", id: T.billetsDeTrain });
    expect(
      ledger.refused({ type: "transfer.restore", id: billets }).error,
    ).toBe("not_found");

    ledger = new Ledger();
    remove(billets);
    ledger.ok({
      type: "transaction.upsert",
      id: T.billetsDeTrain,
      body: {
        type: "expense",
        amount: 18000,
        date: "2026-12-01",
        accountId: A.compteCourant,
        paidFromPotId: P.voyage,
      },
    });
    expect(ledger.refused({ type: "transfer.restore", id: billets })).toEqual({
      error: "conflict",
      message: ERROR_MESSAGES.invalid,
    });
  });

  it("a repay's delete and restore in closed novembre log an edited record each time", () => {
    remove(billets);
    restore(billets);
    expect(ledger.log()).toEqual([
      [NOV, "edited", T.billetsDeTrain],
      [NOV, "edited", T.billetsDeTrain],
    ]);
  });
});

describe("rows the commands write themselves have no name or emoji (owner round)", () => {
  it("validate, automatic, before-Pocket, correct-balance and C’est fait", () => {
    expect(
      ledger.ok({
        type: "due.validate",
        body: {
          lineId: L.electricite,
          month: DEC,
          amount: 7120,
          accountId: A.compteCourant,
          date: today,
        },
      }).transaction,
    ).toMatchObject({ name: null, emoji: null });

    ledger.today = "2026-12-12" as IsoDate;
    expect(ledger.materialize()).toBe(1);
    const automatic = ledger
      .transactions()
      .filter((t) => t.lineId === L.telephone && t.occurrenceMonth === DEC);
    expect(automatic).toEqual([
      expect.objectContaining({ name: null, emoji: null }),
    ]);
    ledger.today = today;

    const before = ledger.ok({
      type: "beforePocket.set",
      body: {
        lines: [{ lineId: L.loyer, amount: 78_000 }],
        spent: [{ lineId: null, amount: 27_670 }],
      },
    });
    expect(before.transactions).toHaveLength(2);
    for (const r of before.transactions) {
      expect(r).toMatchObject({ name: null, emoji: null });
    }

    expect(
      ledger.ok({
        type: "account.correct",
        id: A.compteCourant,
        body: { balance: 146995 },
      }).transaction,
    ).toMatchObject({ name: null, emoji: null });

    expect(done(billets).transaction).toMatchObject({
      name: null,
      emoji: null,
    });
  });
});

describe("a stale transfer after a correction", () => {
  it.each(["expense", "income"] as const)(
    "does not revive an old repayment after changing the source to %s on another account",
    (type) => {
      remove(billets);
      ledger.ok({
        type: "transaction.upsert",
        id: T.billetsDeTrain,
        body: { type, accountId: A.livretA, amount: 18000, date: today },
      });
      expect(
        ledger.refused({ type: "transfer.restore", id: billets }).error,
      ).toBe("conflict");
      expect(ledger.tx(T.billetsDeTrain)?.paidFromPotId).toBeNull();
    },
  );
  it("never leaves a repayment settled by an expense", () => {
    const { transaction } = done(billets);
    expect(
      ledger.refused({
        type: "transaction.upsert",
        id: transaction.id,
        body: {
          type: "expense",
          amount: 1234,
          date: today,
          accountId: A.compteCourant,
        },
      }).error,
    ).toBe("conflict");
    expect(ledger.tx(transaction.id)?.type).toBe("transfer");
  });
});
