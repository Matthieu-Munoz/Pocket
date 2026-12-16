import { expect, it } from "vitest";
import { correctCommands } from "../../commands/correct";
import {
  ledgerWithWrites,
  transactionCommands,
} from "../../commands/transactions";
import type { CommandContext } from "../../commands/types";
import type { Id } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import {
  FIXTURE_DEVICE_ID,
  stateFromWorld,
} from "../../fixtures/state-from-world";
import { accountsBundle } from "../../views/accounts";
import {
  allocationSheet,
  correctionSaved,
  correctionSheet,
  transferPlaces,
  transferStart,
} from "./sheets";

const id = "01939a00-0000-7000-8000-00000000fffa" as Id;
const ctx: CommandContext = {
  today: W.today,
  now: "2026-12-10T12:00:00.000Z",
  deviceId: FIXTURE_DEVICE_ID,
  newId: () => id,
};
const state = stateFromWorld(W);
const b = accountsBundle(state, ctx);
const {
  compteCourant: main,
  livretA: bank,
  pretAuto: loan,
  especes: cash,
} = X.accounts;

it("checks a matching balance without an adjustment, and never saves an empty field as zero", () => {
  const form = correctionSheet(b, main);
  expect(form).toMatchObject({
    title: "Solde à ta banque",
    amount: 148235,
    hint: "Le même que dans Pocket",
    button: "C’est le bon",
  });
  if (!form?.command) throw Error("missing correction");
  const result = correctCommands["account.correct"](state, form.command, ctx);
  if ("error" in result) throw Error(result.message);
  expect(result.result.account.checkedOn).toBe(W.today);
  expect(correctionSaved(result.result)).toEqual({
    message: "Solde vérifié",
    undo: null,
  });
  expect(correctionSheet(b, main, null)?.command).toBeNull();
  expect(correctionSheet(b, main, 0)?.command?.body.balance).toBe(0);
  expect(correctionSheet(b, main, -112)?.command?.body.balance).toBe(-112);
  expect(correctionSheet({ ...b, accounts: [] }, main, 12)).toBeNull();
});

it("corrects a loan's remaining amount, with undo based on the saved adjustment", () => {
  const form = correctionSheet(b, loan, 322760);
  expect(form).toMatchObject({
    title: "Reste à payer affiché par ta banque",
    hint: "Ajustement de −12,40 €, hors budget",
    button: "Corriger le reste",
  });
  if (!form?.command) throw Error("missing loan");
  const result = correctCommands["account.correct"](state, form.command, ctx);
  if ("error" in result) throw Error(result.message);
  expect(result.result.account.balance).toBe(322760);
  expect(correctionSaved(result.result)).toEqual({
    message: "Solde corrigé, ajustement de −12,40 €",
    undo: { type: "transaction.delete", id },
  });
});

it("keeps the typed bank figure when a remote edit changes the gap, and leaves each pot intact", () => {
  const edited = {
    ...b,
    accounts: b.accounts.map((a) =>
      a.id === bank ? { ...a, balance: a.balance + 50 } : a,
    ),
  };
  const form = correctionSheet(edited, bank, 620100);
  expect(form?.hint).toBe("Ajustement de +0,50 €, hors budget");
  if (!form?.command) throw Error("missing savings");
  const result = correctCommands["account.correct"](state, form.command, ctx);
  if ("error" in result) throw Error(result.message);
  const after = accountsBundle(
    ledgerWithWrites(state, result.writes, ctx),
    ctx,
  );
  expect(after.pots).toEqual(b.pots);
  expect(allocationSheet(after, bank, id)?.amount).toBe(20432);
  expect(correctionSaved(result.result).message).toBe(
    "Solde corrigé, ajustement de +1,00 €",
  );
});

it("puts loose money only in this account’s live pots and can undo the actual transfer", () => {
  const form = allocationSheet(b, bank, id);
  expect(form).toMatchObject({
    title: "Ranger dans une poche",
    amount: 20332,
    hint: "Rien à faire à ta banque",
  });
  const voyage = form?.pots.find((p) => p.id === X.pots.voyage);
  expect(voyage?.saved).toBe("203,32 € dans Voyage");
  if (!voyage?.command || !voyage.undo) throw Error("missing choice");
  const result = transactionCommands["transaction.upsert"](
    state,
    voyage.command,
    ctx,
  );
  if ("error" in result) throw Error(result.message);
  const moved = ledgerWithWrites(state, result.writes, ctx);
  const after = accountsBundle(moved, ctx);
  expect(after.accounts.find((a) => a.id === bank)?.balance).toBe(620000);
  expect(after.pots.find((p) => p.id === voyage.id)?.balance).toBe(200332);
  const undo = transactionCommands["transaction.delete"](
    moved,
    voyage.undo,
    ctx,
  );
  if ("error" in undo) throw Error(undo.message);
  expect(
    accountsBundle(ledgerWithWrites(moved, undo.writes, ctx), ctx).pots,
  ).toEqual(b.pots);
});

it("disables all pot actions after a stale or invalid amount and removes a gone destination", () => {
  const next = {
    ...b,
    accounts: b.accounts.map((a) =>
      a.id === bank ? { ...a, balance: a.balance - 1 } : a,
    ),
  };
  expect(allocationSheet(next, bank, id, 20332)?.hint).toBe(
    "Il n’y a que 203,31 € à ranger",
  );
  for (const amount of [null, 0, -1, 1.5, 20332]) {
    const form = allocationSheet(next, bank, id, amount);
    expect(form?.pots.map((p) => p.command)).toEqual([null, null, null]);
  }
  const fewer = { ...b, pots: b.pots.filter((p) => p.id !== X.pots.voyage) };
  expect(allocationSheet(fewer, bank, id, 1)?.pots).toHaveLength(2);
  expect(allocationSheet(b, main, id)).toBeNull();
});

it("matches the prototype’s transfer choices and never confuses loose money with a pot", () => {
  const places = transferPlaces(b);
  expect(places.map((p) => p.accountId)).toEqual([
    main,
    cash,
    bank,
    bank,
    bank,
    bank,
  ]);
  expect(places.find((p) => p.potId === X.pots.voyage)?.label).toBe(
    "Poche Voyage",
  );
  expect(places.at(-1)).toMatchObject({
    accountId: bank,
    potId: null,
    label: "Livret A, sans poche",
  });
  expect(
    transferPlaces({
      ...b,
      accounts: b.accounts.filter((a) => a.id !== bank),
    }).map((p) => p.accountId),
  ).toEqual([main, cash]);
});

it("adds the account name only when transfer choices would otherwise be identical", () => {
  const account = b.accounts.find((a) => a.id === bank);
  const pot = b.pots.find((p) => p.id === X.pots.voyage);
  if (!account || !pot) throw Error("missing savings");
  const other = "01939a00-0000-7000-8000-00000000fffb" as Id;
  const next = {
    ...b,
    accounts: [...b.accounts, { ...account, id: other, name: "Livret B" }],
    pots: [...b.pots, { ...pot, id, accountId: other }],
  };
  const places = transferPlaces(next);
  expect(places.filter((p) => p.label.includes("Voyage"))).toEqual([
    { accountId: bank, potId: pot.id, label: "Poche Voyage, Livret A" },
    { accountId: other, potId: id, label: "Poche Voyage, Livret B" },
  ]);
  expect(places.find((p) => p.potId === X.pots.epargneGenerale)?.label).toBe(
    "Poche Épargne générale",
  );
});

it("starts the short transfer at the selected place, falling back only to a different live destination", () => {
  expect(transferStart(b, { kind: "account", id: main })).toEqual({
    origin: "ordinary",
    accountId: main,
    potId: null,
    toAccountId: bank,
    toPotId: X.pots.voyage,
    amount: 0,
  });
  expect(transferStart(b, { kind: "pot", id: X.pots.voyage })).toMatchObject({
    accountId: bank,
    potId: X.pots.voyage,
    toAccountId: main,
    toPotId: null,
  });
  expect(transferStart(b, { kind: "account", id: bank })).toMatchObject({
    accountId: bank,
    potId: null,
    toAccountId: main,
  });
  expect(
    transferStart(b, { kind: "account", id: X.accounts.carteTitresRestaurant }),
  ).toBeNull();
  const alone = { ...b, accounts: b.accounts.filter((a) => a.id === main) };
  expect(transferStart(alone, { kind: "account", id: main })).toBeNull();
});
