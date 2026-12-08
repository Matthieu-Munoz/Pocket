// engine-balances lane (Phase 2). "Proven by", roadmap §4 Phase 2.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  accountBalance,
  countsForMonth,
  loanRemaining,
  potBalance,
} from "./balances";
import { NotImplementedError } from "./types";

const input = buildMonthInput(W, "2026-12" as MonthKey);
const byId = <T extends { id: string }>(xs: T[], id: string): T => {
  const found = xs.find((x) => x.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe("balances (Phase 2)", () => {
  it.todo("example world: Compte courant balance is 1 482,35 € (148235)");
  it.todo(
    "example world: Livret A balance is 6 200,00 € (620000), with 203,32 € (20332) not in a pot",
  );
  it.todo(
    "a salary paid on Friday 4 June 2027 for a line due the 5th counts for June (2027-06)",
  );
  it.todo(
    "the same salary paid 8 days before the due date (28 May 2027) does not: it counts for May (2027-05)",
  );
  // Also pinned by the fixture's plain sums (fixtures/example-world.test.ts).
  it.todo(
    "example world: Voyage holds 1 800,00 € (180000) with 180 € (18000) owed back",
  );
  it.todo(
    "example world: Prêt auto 3 240,00 € (324000) and Prêt étudiant 1 235,00 € (123500) remaining",
  );

  it("is a stub until Phase 2", () => {
    const txs = input.transactions;
    const calls = [
      () => accountBalance(byId(input.accounts, X.accounts.compteCourant), txs),
      () =>
        potBalance(
          byId(input.pots, X.pots.voyage),
          txs,
          input.pendingTransfers,
        ),
      () =>
        loanRemaining(
          byId(input.accounts, X.accounts.pretAuto),
          txs,
          input.lines,
        ),
      () =>
        countsForMonth(
          byId(txs, X.transactions.salaire),
          input.lines,
          input.rules,
        ),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
