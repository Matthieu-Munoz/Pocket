// engine-pots lane (Phase 4). The todos are the Phase 4 plan's Tasks E1, E3
// and E4, with the seed figures at 2026-12-10.
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  instalmentProgress,
  loanProgress,
  potAvailable,
  potCovered,
  potTargetPace,
  setAsideMonthly,
  setAsideProposal,
  spendFromPot,
} from "./pots";
import { NotImplementedError } from "./types";

const voyage = W.pots.find((p) => p.id === X.pots.voyage);
const pretAuto = W.accounts.find((a) => a.id === X.accounts.pretAuto);
const ordinateur = W.lines.find((l) => l.id === X.lines.ordinateur);
const billets = W.transactions.find(
  (t) => t.id === X.transactions.billetsDeTrain,
);
if (!voyage || !pretAuto || !ordinateur || !billets)
  throw new Error("example world");

describe("covering from a pot (Task E1)", () => {
  it("spendFromPot(18000, 25000): 250 € from a 180 € pot is 180 € from the pot, 70 € from the budget", () => {
    expect(spendFromPot(18000, 25000)).toEqual({
      fromPot: 18000,
      fromBudget: 7000,
    });
  });
  it("spendFromPot(11668, 15000) → { fromPot: 11668, fromBudget: 3332 }", () => {
    expect(spendFromPot(11668, 15000)).toEqual({
      fromPot: 11668,
      fromBudget: 3332,
    });
  });
  it("spendFromPot(0, 5000) → { fromPot: 0, fromBudget: 5000 }", () => {
    expect(spendFromPot(0, 5000)).toEqual({ fromPot: 0, fromBudget: 5000 });
  });
  it("a pot holding more than the amount covers it all", () => {
    expect(spendFromPot(162000, 25000)).toEqual({
      fromPot: 25000,
      fromBudget: 0,
    });
  });
  it("a pot below zero covers nothing", () => {
    expect(spendFromPot(-500, 5000)).toEqual({ fromPot: 0, fromBudget: 5000 });
  });
  it("potAvailable(Voyage, balance 180000, owed back 18000) → 162000", () => {
    expect(potAvailable({ ...voyage, balance: 180000, owedBack: 18000 })).toBe(
      162000,
    );
  });
  it("potCovered(Billets de train, its potRepay 18000) → 18000", () => {
    expect(potCovered(billets, W.pendingTransfers)).toBe(18000);
  });
  it("potCovered with that repay soft-deleted → 0", () => {
    const deleted = W.pendingTransfers.map((p) =>
      p.sourceTransactionId === billets.id
        ? { ...p, deletedAt: "2026-12-10T12:00:00.000Z" }
        : p,
    );
    expect(potCovered(billets, deleted)).toBe(0);
  });
  it("potCovered of an expense edited down to 15000 with a done repay of 18000 → 15000", () => {
    const done = W.pendingTransfers.map((p) =>
      p.sourceTransactionId === billets.id
        ? { ...p, doneAt: "2026-12-10T12:00:00.000Z" }
        : p,
    );
    expect(potCovered({ ...billets, amount: 15000 }, done)).toBe(15000);
  });
  it("potCovered of an expense with no repay → 0", () => {
    expect(potCovered({ ...billets, paidFromPotId: null }, [])).toBe(0);
  });
});

describe("instalments and set-asides (Task E3)", () => {
  it.todo("setAsideMonthly(35000, 12): 350 € ÷ 12 is 29,17 € (2917)");
  it.todo(
    "setAsideProposal(35000, yearly, 2027-07, 2026-08) → { cycleMonths: 12, cycle: 2917, catchUp: null }",
  );
  it.todo(
    "setAsideProposal(35000, yearly, 2027-07, 2027-01) → catchUp { months: 7, monthly: 5000 }",
  );
  it.todo("setAsideProposal(…, every3, …) → cycleMonths 3");
  it.todo(
    "instalmentProgress(Ordinateur) at 2026-12-10 → { count: 4, made: 2, paid: 60000, toPay: 60000, lastMonth: 2027-02 }",
  );
});

describe("pace and loans (Task E4)", () => {
  it.todo(
    "Voyage (1 800 €, 180 € owed back) at 200 €/month reaches 2 820 € (282000) in June 2027: months 6, neededMonthly 23000, reachedIn null",
  );
  it.todo(
    "Voyage at 300 €/month → neededMonthly null, reachedIn the first month at or past 3 000 €",
  );
  it.todo(
    "Provision assurance auto → fromBill Assurance auto, target 35000 in 2027-07, months 8, projectedAtTarget 35004, neededMonthly null",
  );
  it.todo("Épargne générale (no target) → monthly 10000, target fields null");
  it.todo("a target month passed → projectedAtTarget null");
  it.todo(
    "loanProgress(Prêt auto, 324000) → payment 21600, endMonth 2028-03, made 33, total 48, remainingPayments 15, projectedEnd 2028-03",
  );
  it.todo(
    "loanProgress(Prêt étudiant, 123500), December not settled → made 23, total 36, remainingPayments 13, projectedEnd 2027-12",
  );
  it.todo(
    "a loan line starting at the first budget month → made and total null",
  );
  it.todo("remaining 0 → paidOff true");
  it.todo("a loan with no bill line → lineId null, payment fields null");
});

describe("pots (Phase 4)", () => {
  it("is a stub until Phase 4", () => {
    const pot = { ...voyage, balance: 180000, owedBack: 18000 };
    const input = buildMonthInput(W, "2026-12" as MonthKey);
    const today = W.today as IsoDate;
    const calls = [
      () => setAsideMonthly(35000, 12),
      () => potTargetPace(pot, input, today),
      () =>
        setAsideProposal(
          35000,
          "yearly",
          "2027-07" as MonthKey,
          "2026-08" as MonthKey,
        ),
      () => loanProgress(pretAuto, input, 324000),
      () => instalmentProgress(ordinateur, input),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
