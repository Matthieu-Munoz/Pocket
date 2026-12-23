// account.delete, pot.delete and their undo: something made by mistake.
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import type { MonthClose } from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { TransactionUpsert } from "../domain/transactions";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { accountsBundle } from "../views/accounts";
import { storedTransactionsOf } from "../views/rows";
import { TestStore, txRow } from "../views/testing";
import { activityEditBody } from "./activity-edits";
import { ledgerPendingTransfers } from "./late-changes";
import {
  ACCOUNT_IN_USE,
  accountDeletion,
  POT_CLOSED_A_MONTH,
  POT_NOT_EMPTY,
  potDeletion,
} from "./removals";

const TODAY = "2026-12-10" as IsoDate;
const nf = { error: "not_found", message: ERROR_MESSAGES.not_found };
const id = (n: number) =>
  `0193a5b2-7c00-7000-8000-00000000e${n.toString(16).padStart(3, "0")}` as Id;
const unknown = id(0xfff);
const OP = id(1);

let s: TestStore;
let livret: Id;
let velo: Id;
beforeEach(() => {
  s = new TestStore(exampleWorld, TODAY);
  livret = s.ok({
    type: "account.create",
    body: {
      name: "Livret B",
      kind: "savings",
      startingBalance: 50_000,
      startingDate: TODAY,
    },
  }).id;
  velo = s.ok({
    type: "pot.create",
    body: {
      accountId: X.accounts.livretA,
      name: "Vélo",
      icon: "pedal_bike",
      startingBalance: 0,
    },
  }).id;
});

describe("account.delete", () => {
  it("deletes an account nothing uses; its undo brings back the same one", () => {
    const row = s.get("account", livret);
    expect(accountDeletion(s.state, livret)).toEqual({ allowed: true });
    expect(s.ok({ type: "account.delete", id: livret })).toEqual({ ok: true });
    expect(s.get("account", livret)).toBeNull();
    expect(s.ok({ type: "account.restore", id: livret })).toMatchObject({
      ...row,
      updatedAt: s.ctx.now,
    });
    expect(s.get("account", livret)?.name).toBe("Livret B");
    // Repeated, it writes nothing.
    expect(s.run({ type: "account.restore", id: livret })).toMatchObject({
      writes: [],
    });
  });

  it("404 for one unknown, already deleted, or wiped", () => {
    expect(s.run({ type: "account.delete", id: unknown })).toEqual(nf);
    expect(s.run({ type: "account.restore", id: unknown })).toEqual(nf);
    s.ok({ type: "account.delete", id: livret });
    expect(s.run({ type: "account.delete", id: livret })).toEqual(nf);
    s.apply([{ kind: "account", id: livret, data: null, purge: true }]);
    expect(s.run({ type: "account.restore", id: livret })).toEqual(nf);
  });

  const refused = (reason: string) => {
    expect(accountDeletion(s.state, livret)).toEqual({
      allowed: false,
      reason,
      message: ACCOUNT_IN_USE,
    });
    expect(s.run({ type: "account.delete", id: livret })).toEqual({
      error: "conflict",
      message: ACCOUNT_IN_USE,
    });
    expect(s.get("account", livret)).not.toBeNull();
  };

  it("says why not in the words of 09-content", () => {
    expect(ACCOUNT_IN_USE).toBe(
      "Possible seulement s’il n’a aucune opération. Sinon, archive-le.",
    );
  });

  it("refuses the default account", () => {
    s.ok({ type: "settings.patch", body: { defaultAccountId: livret } });
    refused("default");
  });

  it("refuses with an operation from it, to it, or deleted and still restorable", () => {
    s.put("transaction", txRow({ id: OP, accountId: livret }));
    refused("operations");
    s.ok({ type: "transaction.delete", id: OP });
    refused("operations");
    s.put(
      "transaction",
      txRow({
        id: OP,
        type: "transfer",
        accountId: X.accounts.compteCourant,
        toAccountId: livret,
      }),
    );
    refused("operations");
  });

  it("refuses with a pot, archived too", () => {
    const pot = s.ok({
      type: "pot.create",
      body: {
        accountId: livret,
        name: "Vacances",
        icon: "beach_access",
        startingBalance: 0,
      },
    });
    refused("pots");
    s.ok({ type: "pot.archive", id: pot.id });
    refused("pots");
    s.ok({ type: "pot.delete", id: pot.id });
    expect(accountDeletion(s.state, livret)).toEqual({ allowed: true });
  });

  it("refuses with a line paid from it, archived too, and a loan with its payment", () => {
    s.ok({
      type: "line.patch",
      id: X.lines.courses,
      body: { defaultAccountId: livret },
    });
    refused("lines");
    s.ok({ type: "line.archive", id: X.lines.courses });
    refused("lines");
    const loan = s.ok({
      type: "account.create",
      body: {
        name: "Prêt vélo",
        kind: "loan",
        startingBalance: -100_000,
        startingDate: TODAY,
      },
    });
    expect(accountDeletion(s.state, loan.id)).toEqual({ allowed: true });
    s.ok({
      type: "line.create",
      body: {
        groupId: X.groups.logement,
        name: "Prêt vélo",
        kind: "bill",
        amount: 5_000,
        frequency: "monthly",
        dueDay: 5,
        startMonth: "2027-01" as MonthKey,
        loanAccountId: loan.id,
      },
    });
    expect(accountDeletion(s.state, loan.id)).toMatchObject({
      allowed: false,
      reason: "lines",
    });
  });
});

describe("pot.delete", () => {
  it("deletes an empty pot; its undo brings back the same one", () => {
    const row = s.get("pot", velo);
    const before = accountsBundle(s.state, { today: TODAY });
    expect(potDeletion(s.state, velo)).toEqual({ allowed: true });
    expect(s.ok({ type: "pot.delete", id: velo })).toEqual({ ok: true });
    expect(s.get("pot", velo)).toBeNull();
    const after = accountsBundle(s.state, { today: TODAY });
    expect(after.accounts).toEqual(before.accounts);
    expect(after.pots).toEqual(before.pots.filter((p) => p.id !== velo));
    expect(s.ok({ type: "pot.restore", id: velo })).toEqual({
      ...row,
      updatedAt: s.ctx.now,
    });
  });

  it("refuses a pot with money in it, or money to give back", () => {
    expect(POT_NOT_EMPTY).toBe("Vide la poche d’abord.");
    expect(potDeletion(s.state, X.pots.voyage)).toEqual({
      allowed: false,
      reason: "balance",
      message: POT_NOT_EMPTY,
    });
    expect(s.run({ type: "pot.delete", id: X.pots.voyage })).toEqual({
      error: "conflict",
      message: POT_NOT_EMPTY,
    });
  });

  it("refuses while a transfer from it or to it is still to do", () => {
    const pending = {
      id: OP,
      kind: "leftoverToPot",
      fromAccountId: X.accounts.compteCourant,
      fromPotId: null,
      toAccountId: X.accounts.livretA,
      toPotId: velo,
      amount: 2_000,
      sourceTransactionId: null,
      sourceMonth: "2026-11",
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
      createdAt: s.ctx.now,
      updatedAt: s.ctx.now,
    };
    s.put("pendingTransfer", pending);
    expect(potDeletion(s.state, velo)).toEqual({
      allowed: false,
      reason: "owed",
      message: POT_NOT_EMPTY,
    });
    s.put("pendingTransfer", { ...pending, doneAt: s.ctx.now });
    expect(potDeletion(s.state, velo)).toEqual({ allowed: true });
  });

  it("refuses a pot a closed month used: its split names it", () => {
    expect(POT_CLOSED_A_MONTH).toBe(
      "Elle a servi à clôturer un mois. Archive-la plutôt.",
    );
    const close = s
      .all("monthClose")
      .find((c) => c.reopenedAt === null) as MonthClose;
    const used = {
      ...close,
      leftoverChoice: { kind: "pot", potId: velo },
    };
    s.put("monthClose", used);
    expect(potDeletion(s.state, velo)).toEqual({
      allowed: false,
      reason: "closed",
      message: POT_CLOSED_A_MONTH,
    });
    expect(s.run({ type: "pot.delete", id: velo })).toEqual({
      error: "conflict",
      message: POT_CLOSED_A_MONTH,
    });
    // Reopened, the close shows no split any more.
    s.put("monthClose", { ...used, reopenedAt: s.ctx.now });
    expect(potDeletion(s.state, velo)).toEqual({ allowed: true });
  });

  it("404 for one unknown; no undo once its account is gone", () => {
    expect(s.run({ type: "pot.delete", id: unknown })).toEqual(nf);
    expect(s.run({ type: "pot.restore", id: unknown })).toEqual(nf);
    const pot = s.ok({
      type: "pot.create",
      body: {
        accountId: livret,
        name: "Vacances",
        icon: "beach_access",
        startingBalance: 0,
      },
    });
    s.ok({ type: "pot.delete", id: pot.id });
    s.ok({ type: "account.delete", id: livret });
    expect(s.run({ type: "pot.restore", id: pot.id })).toEqual(nf);
  });

  it("refuses while a line feeds it or is paid from it", () => {
    s.ok({
      type: "line.create",
      body: {
        groupId: X.groups.logement,
        name: "Vélo",
        kind: "savings",
        amount: 5_000,
        frequency: "monthly",
        dueDay: 5,
        startMonth: "2027-01" as MonthKey,
        potId: velo,
      },
    });
    expect(potDeletion(s.state, velo)).toMatchObject({
      allowed: false,
      reason: "lines",
    });
    expect(s.run({ type: "pot.delete", id: velo })).toMatchObject({
      error: "conflict",
    });
  });
});

describe("the operations of a deleted pot", () => {
  const IN = id(0x10);
  const OUT = id(0x11);
  const cc = X.accounts.compteCourant;
  const la = X.accounts.livretA;
  const shown = (of: Id) => {
    const tx = storedTransactionsOf(s.state).find((t) => t.id === of);
    if (!tx) throw new Error("no operation");
    return tx;
  };
  const edit = (of: Id, change: Partial<TransactionUpsert>) => {
    const tx = shown(of);
    return s.run({
      type: "transaction.activity",
      transaction: tx,
      action: { kind: "edit", body: { ...activityEditBody(tx), ...change } },
    });
  };
  const total = (account: Id) =>
    accountsBundle(s.state, { today: TODAY }).accounts.find(
      (a) => a.id === account,
    )?.balance;
  beforeEach(() => {
    const base = { type: "transfer" as const, amount: 5_000, date: TODAY };
    s.ok({
      type: "transaction.upsert",
      id: IN,
      body: { ...base, accountId: cc, toAccountId: la, toPotId: velo },
    });
    s.ok({
      type: "transaction.upsert",
      id: OUT,
      body: { ...base, accountId: la, potId: velo, toAccountId: cc },
    });
    s.ok({ type: "pot.delete", id: velo });
  });

  it("stay editable, in and out, and keep the pot for its undo", () => {
    for (const of of [IN, OUT]) {
      expect(edit(of, { description: "Selle" })).toMatchObject({
        result: { transaction: { description: "Selle" } },
      });
    }
    expect(shown(IN).toPotId).toBe(velo);
    expect(shown(OUT).potId).toBe(velo);
    s.ok({ type: "pot.restore", id: velo });
    expect(potDeletion(s.state, velo)).toEqual({ allowed: true });
  });

  it("an amount corrected, then undone, moves the accounts only", () => {
    const before = [total(cc), total(la)];
    const out = edit(IN, { amount: 7_000 });
    if (!("result" in out)) throw new Error("refused");
    expect([total(cc), total(la)]).toEqual([
      (before[0] ?? 0) - 2_000,
      (before[1] ?? 0) + 2_000,
    ]);
    const { transaction, undo } = out.result;
    s.ok({ type: "transaction.activity", transaction, action: undo });
    expect([total(cc), total(la)]).toEqual(before);
  });

  it("can leave the pot, never move it to another account or side", () => {
    expect(edit(IN, { toAccountId: livret })).toEqual(nf);
    expect(edit(OUT, { potId: null, toPotId: velo })).toEqual(nf);
    expect(edit(IN, { toPotId: null })).toMatchObject({
      result: { transaction: { toPotId: null } },
    });
    expect(edit(IN, { toPotId: velo })).toEqual(nf);
  });

  it("no new operation can name it, nor a deleted one saved again", () => {
    const body = activityEditBody(shown(IN));
    expect(s.run({ type: "transaction.upsert", id: OP, body })).toEqual(nf);
    s.ok({ type: "transaction.delete", id: IN });
    expect(s.run({ type: "transaction.upsert", id: IN, body })).toEqual(nf);
    // Its own undo brings it back as it was.
    s.ok({ type: "transaction.restore", id: IN });
    expect(shown(IN)).toMatchObject({ toPotId: velo, deletedAt: null });
  });

  it("an expense it paid stays editable, its amount too", () => {
    const paid = {
      type: "expense" as const,
      amount: 1_000,
      date: TODAY,
      accountId: cc,
      paidFromPotId: velo,
    };
    s.put("transaction", txRow({ id: OP, ...paid }));
    const repay = {
      id: id(0x12),
      kind: "potRepay",
      fromAccountId: la,
      fromPotId: velo,
      toAccountId: cc,
      toPotId: null,
      amount: 1_000,
      sourceTransactionId: OP,
      sourceMonth: "2026-12",
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
      createdAt: s.ctx.now,
      updatedAt: s.ctx.now,
    };
    // No repayment left to make: still paid from it.
    expect(edit(OP, { description: "Pneu" })).toMatchObject({
      result: { transaction: { description: "Pneu", paidFromPotId: velo } },
    });
    // Another device's repayment, merged after the deletion, is not to make.
    s.put("pendingTransfer", repay);
    expect(
      ledgerPendingTransfers(s.state).filter((p) => p.id === repay.id),
    ).toEqual([]);
    expect(edit(OP, { amount: 1_200 })).toMatchObject({
      result: { transaction: { amount: 1_200, paidFromPotId: velo } },
    });
    // Taken off the pot, it can't go back to it.
    expect(edit(OP, { paidFromPotId: null })).toMatchObject({
      result: { transaction: { paidFromPotId: null } },
    });
    expect(edit(OP, { paidFromPotId: velo })).toEqual(nf);
  });
});
