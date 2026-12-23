// account.delete, pot.delete and their undo: something made by mistake.
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { accountsBundle } from "../views/accounts";
import { TestStore, txRow } from "../views/testing";
import {
  ACCOUNT_IN_USE,
  accountDeletion,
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
