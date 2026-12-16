import { expect, it } from "vitest";
import {
  ledgerWithWrites,
  transactionCommands,
} from "../commands/transactions";
import type { CommandContext } from "../commands/types";
import type { Id } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  FIXTURE_DEVICE_ID,
  stateFromWorld,
} from "../fixtures/state-from-world";
import { warningSlip } from "../ui/comptes/overview";
import { accountsBundle } from "./accounts";
import { comptesRead } from "./comptes";
import { transferRead } from "./comptes-transfer";

const ctx: CommandContext = {
  today: W.today,
  deviceId: FIXTURE_DEVICE_ID,
  now: "2026-12-10T12:00:00.000Z",
  newId: () => {
    throw Error("unexpected ID");
  },
};
const id = "01939a00-0000-7000-8000-00000000fffa" as Id;
const { compteCourant: main, livretA: bank } = X.accounts;
const transfer = {
  origin: "ordinary" as const,
  accountId: bank,
  toAccountId: main,
  potId: X.pots.provision,
  toPotId: null,
  amount: 10000,
};
it("previews the actual local command without writing it, allowing for the bill's lost cover", () => {
  const state = stateFromWorld({
    ...W,
    lines: W.lines.map((l) =>
      l.id === X.lines.electricite
        ? { ...l, paidFromPotId: transfer.potId }
        : l,
    ),
  });
  const small = transferRead(state, ctx, id, { ...transfer, amount: 100 });
  const big = transferRead(state, ctx, id, transfer);
  if (!small.ok || !big.ok) throw Error("unexpected refusal");
  expect(big.end - small.end).toBe(10000 - 100 - (6800 - 1668));
  expect(big).toMatchObject({
    bankReminder: null,
    saved: "100 € vers Compte courant",
    undo: { type: "transaction.delete", id },
  });
  const outcome = transactionCommands["transaction.upsert"](
    state,
    big.command,
    ctx,
  );
  if ("error" in outcome) throw Error(outcome.message);
  const after = comptesRead(
    ledgerWithWrites(state, outcome.writes, ctx),
    W.today,
  );
  expect(after.line?.end.balance).toBe(big.end);
  expect(big.missing).toBe(
    Math.max(
      0,
      -Math.min(
        ...(after.line?.points
          .slice(after.line.todayIndex)
          .map((p) => p.balance) ?? []),
      ),
    ),
  );
  expect(big.command).toMatchObject({
    type: "transaction.upsert",
    id,
    body: {
      accountId: bank,
      toAccountId: main,
      potId: transfer.potId,
      amount: transfer.amount,
      type: "transfer",
      date: W.today,
    },
  });
  expect(state.get("transaction", id)).toBeNull();
  expect(
    accountsBundle(state, { today: W.today }).pots.find(
      (p) => p.id === transfer.potId,
    )?.balance,
  ).toBe(11668);
});
it("checks membership, same endpoints, available balance after a remote edit and a stale transaction ID", () => {
  const state = stateFromWorld(W);
  for (const draft of [
    { ...transfer, potId: X.pots.voyage, amount: 162001 },
    { ...transfer, toAccountId: bank, potId: null },
    { ...transfer, accountId: main, toAccountId: bank },
    { ...transfer, potId: null, amount: 20333 },
    { ...transfer, amount: 0 },
    { ...transfer, toAccountId: X.accounts.carteTitresRestaurant },
  ]) {
    expect(transferRead(state, ctx, id, draft).ok).toBe(false);
  }
  expect(transferRead(state, ctx, X.transactions.salaire, transfer).ok).toBe(
    false,
  );
  const allocated = transferRead(state, ctx, id, {
    ...transfer,
    accountId: bank,
    toAccountId: bank,
    potId: null,
    toPotId: X.pots.voyage,
    amount: 20332,
  });
  if (!allocated.ok) throw Error("allocation refused");
  expect(allocated.balance).toBe(620000);
});

it("revalidates a stale warning after a balance or plan change, including promises in another pot", () => {
  const original = W.accounts.find((a) => a.id === bank);
  if (!original) throw Error("missing savings");
  const smaller = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === bank
        ? { ...a, startingBalance: original.startingBalance - 596000 }
        : a,
    ),
  });
  const draft = {
    ...transfer,
    origin: "warning" as const,
    potId: X.pots.epargneGenerale,
  };
  const limited = transferRead(smaller, ctx, id, draft);
  expect(limited).toMatchObject({ ok: false, message: "Il n’y a que 60 €" });
  const second = W.accounts.find((a) => a.id === X.accounts.especes);
  if (!second) throw Error("missing source");
  const currents = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === second.id
        ? { ...a, kind: "current", startingBalance: 10000 }
        : a,
    ),
  });
  const { action: fromCurrent } = warningSlip(
    {
      id: main,
      name: "Compte courant",
      day: W.today,
      alreadyBelow: false,
      overdraft: 0,
      shortfall: 9500,
      rounded: 10000,
      source: {
        name: second.name,
        accountId: second.id,
        potId: null,
        available: 20000,
      },
      amount: 10000,
    },
    W.today,
  );
  if (fromCurrent.kind !== "transfer") throw Error("missing warning action");
  expect(fromCurrent.origin).toBe("warning");
  expect(transferRead(currents, ctx, id, fromCurrent)).toMatchObject({
    ok: false,
    message: "Il n’y a que 99,99 €",
  });
  expect(
    transferRead(currents, ctx, id, { ...fromCurrent, amount: 9999 }),
  ).toMatchObject({
    ok: true,
    bankReminder: "Fais-le à ta banque, puis note-le ici.",
  });
});
