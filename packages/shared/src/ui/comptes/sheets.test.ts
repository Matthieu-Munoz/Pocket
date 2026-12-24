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
  chooseTransferEnd,
  correctionSaved,
  correctionSheet,
  transferPlaces,
  transferStart,
  transferStarts,
  turnTransfer,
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

const livretB = "01939a00-0000-7000-8000-00000000fffb" as Id;
/** The example's accounts with a second savings account, `balance` in it. */
const withSavings = (balance: number) => {
  const account = b.accounts.find((a) => a.id === bank);
  if (!account) throw Error("missing savings");
  return {
    ...b,
    accounts: [
      ...b.accounts,
      { ...account, id: livretB, name: "Livret B", balance },
    ],
  };
};
const loose = { potId: null, label: "Livret B, sans poche" };

it("always offers a savings account as Vers, empty or all in pots, and only money it has as De", () => {
  for (const balance of [0, -500]) {
    const empty = withSavings(balance);
    expect(transferPlaces(empty, "to")).toContainEqual({
      accountId: livretB,
      ...loose,
    });
    expect(transferPlaces(empty).some((p) => p.accountId === livretB)).toBe(
      false,
    );
    expect(transferPlaces(empty, "from")).toEqual(transferPlaces(empty));
  }
  // Livret A with every euro in its pots.
  const { balance } = b.accounts.find((a) => a.id === bank) ?? { balance: 0 };
  const full = {
    ...b,
    accounts: b.accounts.map((a) =>
      a.id === bank ? { ...a, balance: balance - 20332 } : a,
    ),
  };
  const there = (side: "from" | "to") =>
    transferPlaces(full, side).some((p) => p.accountId === bank && !p.potId);
  expect([there("from"), there("to")]).toEqual([false, true]);
  // Where nothing is empty, both sides offer the same places, in one order.
  expect(transferPlaces(b, "to")).toEqual(transferPlaces(b));
  // An archived one is not a place.
  const gone = {
    ...withSavings(0),
    accounts: withSavings(0).accounts.map((a) =>
      a.id === livretB ? { ...a, archivedAt: ctx.now } : a,
    ),
  };
  expect(transferPlaces(gone, "to")).toEqual(transferPlaces(b));
});

it("a first transfer reaches a savings account still at zero", () => {
  const next = withSavings(0);
  const first = {
    ...next,
    accounts: next.accounts.filter((a) => a.id === main || a.id === livretB),
    pots: [],
  };
  expect(transferStart(first, { kind: "account", id: main })).toEqual({
    origin: "ordinary",
    accountId: main,
    potId: null,
    toAccountId: livretB,
    toPotId: null,
    amount: 0,
  });
  // From a place with money, where it starts does not move.
  expect(transferStart(next, { kind: "account", id: main })).toEqual(
    transferStart(b, { kind: "account", id: main }),
  );
  expect(transferStart(next, { kind: "pot", id: X.pots.voyage })).toEqual(
    transferStart(b, { kind: "pot", id: X.pots.voyage }),
  );
});

it("starts towards a place: from the default account, or from the first pot to it", () => {
  const next = withSavings(0);
  const towards = (choice: Parameters<typeof transferStart>[1]) =>
    transferStart(next, choice, "to");
  expect(towards({ kind: "account", id: livretB })).toEqual({
    origin: "ordinary",
    accountId: main,
    potId: null,
    toAccountId: livretB,
    toPotId: null,
    amount: 0,
  });
  expect(towards({ kind: "pot", id: X.pots.voyage })).toMatchObject({
    accountId: main,
    potId: null,
    toAccountId: bank,
    toPotId: X.pots.voyage,
  });
  expect(towards({ kind: "account", id: main })).toMatchObject({
    accountId: bank,
    potId: X.pots.voyage,
    toAccountId: main,
    toPotId: null,
  });
  expect(towards({ kind: "account", id: loan })).toBeNull();
  const alone = { ...b, accounts: b.accounts.filter((a) => a.id === main) };
  expect(transferStart(alone, { kind: "account", id: main }, "to")).toBeNull();
});

it("turns the transfer round when the other side's own place is chosen (AN-47)", () => {
  const { voyage } = X.pots;
  const draft = transferStart(b, { kind: "pot", id: voyage });
  if (!draft) throw Error("no start");
  expect(draft).toMatchObject({ accountId: bank, toAccountId: main });
  const pot = { accountId: bank, potId: voyage };
  const turned = chooseTransferEnd({ ...draft, amount: 5000 }, "to", pot);
  expect(turned).toEqual({
    origin: "ordinary",
    accountId: main,
    potId: null,
    toAccountId: bank,
    toPotId: voyage,
    amount: 5000,
  });
  // And back, from the other list.
  expect(chooseTransferEnd(turned, "from", pot)).toEqual({
    ...draft,
    amount: 5000,
  });
  // Another place only takes its own side.
  const other = { accountId: cash, potId: null };
  expect(chooseTransferEnd(draft, "to", other)).toEqual({
    ...draft,
    toAccountId: cash,
    toPotId: null,
  });
  expect(chooseTransferEnd(draft, "from", other)).toEqual({
    ...draft,
    accountId: cash,
    potId: null,
  });
});

it("starts an account's transfer both ways", () => {
  const { transfer, putIn, takeOut } = transferStarts(b, {
    kind: "account",
    id: cash,
  });
  expect(transfer).toEqual(takeOut);
  expect(takeOut).toMatchObject({ accountId: cash, toAccountId: main });
  expect(putIn).toMatchObject({ accountId: main, toAccountId: cash });
});

it("a pot's transfer puts money in it (WB-61)", () => {
  const { voyage } = X.pots;
  const { transfer, putIn, takeOut } = transferStarts(b, {
    kind: "pot",
    id: voyage,
  });
  expect(transfer).toEqual(putIn);
  expect(putIn).toMatchObject({
    accountId: main,
    potId: null,
    toAccountId: bank,
    toPotId: voyage,
  });
  expect(takeOut).toMatchObject({ potId: voyage, toAccountId: main });
});

it("turns the two ends round, the amount kept, and back (AC-71)", () => {
  const draft = transferStart(b, { kind: "account", id: main });
  if (!draft) throw Error("no start");
  const typed = { ...draft, amount: 5000 };
  const turned = turnTransfer(typed);
  expect(turned).toEqual({
    origin: "ordinary",
    accountId: bank,
    potId: X.pots.voyage,
    toAccountId: main,
    toPotId: null,
    amount: 5000,
  });
  expect(turnTransfer(turned)).toEqual(typed);
  // Nowhere to come from yet: it stays.
  const open = { ...typed, toAccountId: null, toPotId: null };
  expect(turnTransfer(open)).toEqual(open);
});
