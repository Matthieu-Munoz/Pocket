// Correct balance and the balances (Task L2): the services' tests
// (`correct.test.ts`, `balances.test.ts`) against the state in memory.
import { beforeEach, describe, expect, it } from "vitest";
import type { AccountCorrectRequest } from "../api/accounts";
import { VALIDATION_MESSAGES } from "../api/errors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import {
  ledgerAccountBalance,
  ledgerBalanceInputs,
  ledgerPotBalance,
} from "./correct";
import { Ledger, NOT_FOUND } from "./ledger.testkit";

const A = X.accounts;
const P = X.pots;
const L = X.lines;
const T = X.transactions;
const today = "2026-12-10" as IsoDate;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

const correct = (id: Id, body: AccountCorrectRequest) =>
  ledger.ok({ type: "account.correct", id, body });
const adjustments = () =>
  ledger.transactions().filter((t) => t.type === "adjustment");
const upsert = (fields: Record<string, unknown>) =>
  ledger.ok({
    type: "transaction.upsert",
    id: ledger.newId(),
    body: {
      type: "expense",
      amount: 1290,
      date: today,
      accountId: A.compteCourant,
      lineId: L.animaux,
      ...fields,
    } as never,
  });

describe("account.correct", () => {
  it("a new balance creates one signed adjustment for the difference, dated today", () => {
    // The accounts.md example: 1 482,35 € in Pocket, 1 469,95 € at the bank.
    const { transaction, account } = correct(A.compteCourant, {
      balance: 146995,
    });
    expect(transaction).toMatchObject({
      type: "adjustment",
      amount: -1240,
      date: today,
      countsFor: "2026-12",
      accountId: A.compteCourant,
      potId: null,
      lineId: null,
      toAccountId: null,
      toPotId: null,
      source: "manual",
      beforePocket: false,
      deletedAt: null,
    });
    expect(account).toMatchObject({ id: A.compteCourant, balance: 146995 });
    expect(ledger.accountBalance(A.compteCourant)).toBe(146995);
    expect(adjustments()).toHaveLength(1);
  });

  it("with potId the adjustment is on the pot: the pot and its account move", () => {
    const { transaction, account } = correct(A.livretA, {
      balance: 181000,
      potId: P.voyage,
    });
    expect(transaction).toMatchObject({
      type: "adjustment",
      amount: 1000,
      accountId: A.livretA,
      potId: P.voyage,
    });
    expect(ledger.potBalance(P.voyage).balance).toBe(181000);
    expect(account.balance).toBe(620000 + 1000);
  });

  it("on a pot, a transfer dated before the account's starting date isn't in the figure measured against", () => {
    upsert({
      type: "transfer",
      amount: 5000,
      date: "2026-11-30",
      lineId: null,
      toAccountId: A.livretA,
      toPotId: P.provision,
    });
    expect(
      correct(A.livretA, { balance: 11668, potId: P.provision }).transaction,
    ).toBeNull();
    expect(adjustments()).toHaveLength(0);
  });

  it("a loan: the adjustment corrects what is still owed", () => {
    const { transaction, account } = correct(A.pretAuto, { balance: 320000 });
    expect(transaction).toMatchObject({ amount: -4000, accountId: A.pretAuto });
    expect(account.balance).toBe(320000);
    expect(ledger.accountBalance(A.compteCourant)).toBe(148235);
  });

  it("an account starting after today: the adjustment is dated on its starting date, so it counts", () => {
    ledger.edit("account", A.especes, { startingDate: "2026-12-15" });
    const { transaction, account } = correct(A.especes, { balance: 12345 });
    expect(transaction).toMatchObject({
      type: "adjustment",
      date: "2026-12-15",
      accountId: A.especes,
    });
    expect(account.balance).toBe(12345);
    expect(ledger.accountBalance(A.especes)).toBe(12345);
    expect(correct(A.especes, { balance: 12345 }).transaction).toBeNull();
    expect(adjustments()).toHaveLength(1);
  });

  it("that adjustment, dated after today, can still be edited while its date stays", () => {
    ledger.edit("account", A.especes, { startingDate: "2026-12-15" });
    const { transaction } = correct(A.especes, { balance: 12345 });
    if (!transaction) throw new Error("No adjustment");
    const edit = (description: string, date: string = transaction.date) => ({
      type: "transaction.upsert" as const,
      id: transaction.id,
      body: {
        type: "adjustment" as const,
        amount: transaction.amount,
        date,
        countsFor: transaction.countsFor,
        accountId: A.especes,
        description,
      },
    });
    expect(ledger.ok(edit("Caisse")).transaction).toMatchObject({
      date: "2026-12-15",
      description: "Caisse",
    });
    // Moving it to another future date is still refused.
    expect(ledger.refused(edit("Tirelire", "2026-12-16"))).toEqual({
      error: "invalid",
      message: VALIDATION_MESSAGES.futureDate,
    });
  });

  it("the same balance answers transaction null and saves no adjustment", () => {
    const same = correct(A.compteCourant, { balance: 148235 });
    expect(same.transaction).toBeNull();
    expect(same.account.balance).toBe(148235);
    expect(
      correct(A.livretA, { balance: 180000, potId: P.voyage }).transaction,
    ).toBeNull();
    expect(adjustments()).toHaveLength(0);
  });

  it("transactionId edits that adjustment instead of adding one; sent again, nothing changes", () => {
    const first = correct(A.compteCourant, { balance: 146995 });
    const id = first.transaction?.id as Id;
    const edited = correct(A.compteCourant, {
      balance: 147235,
      transactionId: id,
    });
    expect(edited.transaction).toMatchObject({ id, amount: -1000 });
    expect(edited.account.balance).toBe(147235);
    expect(adjustments()).toHaveLength(1);
    const again = ledger.run({
      type: "account.correct",
      id: A.compteCourant,
      body: { balance: 147235, transactionId: id },
    });
    expect(again).toMatchObject({
      writes: [],
      result: { transaction: edited.transaction },
    });
  });

  it("transactionId with the balance Pocket has without it: the adjustment goes", () => {
    const first = correct(A.compteCourant, { balance: 146995 });
    const id = first.transaction?.id as Id;
    const back = correct(A.compteCourant, {
      balance: 148235,
      transactionId: id,
    });
    expect(back.transaction).toBeNull();
    expect(back.account.balance).toBe(148235);
    expect(ledger.tx(id)?.deletedAt).not.toBeNull();
  });

  it("an unknown account, a pot of another account, or a transactionId that isn't its adjustment: not_found", () => {
    const onPot = correct(A.livretA, { balance: 181000, potId: P.voyage });
    for (const [id, body] of [
      [ledger.newId(), { balance: 100 }],
      [A.compteCourant, { balance: 100, potId: P.voyage }],
      [A.livretA, { balance: 100, potId: ledger.newId() }],
      [A.compteCourant, { balance: 100, transactionId: ledger.newId() }],
      [A.compteCourant, { balance: 100, transactionId: T.croquettes }],
      [A.livretA, { balance: 100, transactionId: onPot.transaction?.id }],
    ] as const) {
      expect(
        ledger.refused({ type: "account.correct", id, body: body as never }),
      ).toEqual({ error: "not_found", message: NOT_FOUND });
    }
  });

  it("a balance outside the cents range is invalid", () => {
    expect(
      ledger.refused({
        type: "account.correct",
        id: A.compteCourant,
        body: { balance: 1.5 },
      }).error,
    ).toBe("invalid");
  });
});

describe("checked on (Vérifié le)", () => {
  const checkedOn = (id: Id) => ledger.state.get("account", id)?.checkedOn;

  it("the same balance: transaction null, checkedOn today", () => {
    expect(checkedOn(A.compteCourant)).toBeNull();
    const res = correct(A.compteCourant, {
      balance: ledger.accountBalance(A.compteCourant),
    });
    expect(res.transaction).toBeNull();
    expect(res.account.checkedOn).toBe(today);
    expect(checkedOn(A.compteCourant)).toBe(today);
  });

  it("with a gap: the adjustment, and checkedOn today; a pot's correction checks its account", () => {
    expect(
      correct(A.compteCourant, { balance: 146995 }).account.checkedOn,
    ).toBe(today);
    expect(
      correct(A.livretA, { balance: 181000, potId: P.voyage }).account
        .checkedOn,
    ).toBe(today);
  });

  it("an account starting after today is checked today, not on its starting date", () => {
    ledger.edit("account", A.especes, { startingDate: "2026-12-15" });
    expect(correct(A.especes, { balance: 12345 }).account.checkedOn).toBe(
      today,
    );
  });

  it("undoing a correction (deleting its adjustment) leaves checkedOn", () => {
    const res = correct(A.compteCourant, { balance: 146995 });
    ledger.ok({ type: "transaction.delete", id: res.transaction?.id as Id });
    expect(checkedOn(A.compteCourant)).toBe(today);
  });
});

describe("balances (balances.test.ts)", () => {
  const accountBalances = () =>
    Object.fromEntries(
      ledger.state
        .all("account")
        .map((a) => [
          a.id,
          ledgerAccountBalance(a, ledgerBalanceInputs(ledger.state)),
        ]),
    );
  const potBalances = () =>
    Object.fromEntries(
      ledger.state
        .all("pot")
        .map((p) => [
          p.id,
          ledgerPotBalance(p, ledgerBalanceInputs(ledger.state)),
        ]),
    );

  it("the example world: Task L1's figures", () => {
    expect(accountBalances()).toEqual({
      [A.compteCourant]: 148235,
      [A.livretA]: 620000,
      [A.carteTitresRestaurant]: 14350,
      [A.especes]: 4000,
      [A.pretAuto]: 324000,
      [A.pretEtudiant]: 123500,
    });
  });

  it("an expense moves its account; deleting it moves it back", () => {
    const { transaction } = upsert({ amount: 1290 });
    expect(accountBalances()[A.compteCourant]).toBe(148235 - 1290);
    ledger.ok({ type: "transaction.delete", id: transaction.id });
    expect(accountBalances()[A.compteCourant]).toBe(148235);
  });

  it("before-Pocket entries and transactions before the starting date move nothing", () => {
    ledger.ok({
      type: "beforePocket.set",
      body: { lines: [], spent: [{ lineId: null, amount: 27670 }] },
    });
    upsert({ amount: 4500, date: "2026-11-30" });
    expect(accountBalances()[A.compteCourant]).toBe(148235);
  });

  it("a loan's balance is what is still owed: payments on its line lower it", () => {
    upsert({ amount: 20000, lineId: L.pretEtudiant });
    const balances = accountBalances();
    expect(balances[A.pretEtudiant]).toBe(123500 - 20000);
    expect(balances[A.compteCourant]).toBe(148235 - 20000);
  });

  it("archived accounts have their balance too", () => {
    ledger.edit("account", A.especes, {
      archivedAt: "2026-12-10T19:00:00.000Z",
    });
    expect(accountBalances()[A.especes]).toBe(4000);
  });

  it("the example world's pots: Voyage 1 800 € with 180 € owed back, Épargne générale 4 080 €, Provision 116,68 €", () => {
    expect(potBalances()).toEqual({
      [P.voyage]: { balance: 180000, owedBack: 18000 },
      [P.epargneGenerale]: { balance: 408000, owedBack: 0 },
      [P.provision]: { balance: 11668, owedBack: 0 },
    });
  });

  it("a transfer into a pot and a signed adjustment on it move the pot and its account", () => {
    upsert({
      type: "transfer",
      amount: 5000,
      lineId: null,
      toAccountId: A.livretA,
      toPotId: P.provision,
    });
    upsert({
      type: "adjustment",
      amount: -1250,
      lineId: null,
      accountId: A.livretA,
      potId: P.voyage,
    });
    const pots = potBalances();
    expect(pots[P.provision]?.balance).toBe(11668 + 5000);
    expect(pots[P.voyage]?.balance).toBe(180000 - 1250);
    const accounts = accountBalances();
    expect(accounts[A.livretA]).toBe(620000 + 5000 - 1250);
    expect(accounts[A.compteCourant]).toBe(148235 - 5000);
  });

  it("before its account's starting date a transfer into a pot moves neither; on that day it does", () => {
    upsert({
      type: "transfer",
      amount: 5000,
      date: "2026-11-30",
      lineId: null,
      toAccountId: A.livretA,
      toPotId: P.provision,
    });
    upsert({
      type: "adjustment",
      amount: -1250,
      date: "2026-11-30",
      lineId: null,
      accountId: A.livretA,
      potId: P.voyage,
    });
    expect(accountBalances()[A.livretA]).toBe(620000);
    const pots = potBalances();
    expect(pots[P.provision]?.balance).toBe(11668);
    expect(pots[P.voyage]?.balance).toBe(180000);
    upsert({
      type: "transfer",
      amount: 5000,
      date: "2026-12-01",
      lineId: null,
      toAccountId: A.livretA,
      toPotId: P.provision,
    });
    expect(potBalances()[P.provision]?.balance).toBe(11668 + 5000);
  });

  it("a done pending transfer is no longer owed back", () => {
    ledger.edit("pendingTransfer", X.pendingTransfers.voyageBilletsDeTrain, {
      doneAt: "2026-12-10T19:00:00.000Z",
    });
    expect(potBalances()[P.voyage]).toEqual({ balance: 180000, owedBack: 0 });
  });
});
