// engine-pots lane (Phase 4). The todos are the Phase 4 plan's Tasks E1, E3
// and E4, with the seed figures at 2026-12-10.
import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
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
import type { MonthInput } from "./types";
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
  const JUL = "2027-07" as MonthKey;

  it("setAsideMonthly(35000, 12): 350 € ÷ 12 is 29,17 € (2917)", () => {
    expect(setAsideMonthly(35000, 12)).toBe(2917);
  });
  it("setAsideMonthly rounds up to the cent and divides evenly when it can", () => {
    expect(setAsideMonthly(35000, 7)).toBe(5000);
    expect(setAsideMonthly(10000, 3)).toBe(3334);
    expect(setAsideMonthly(35000, 1)).toBe(35000);
  });
  it("setAsideMonthly throws a RangeError for fewer than one month", () => {
    expect(() => setAsideMonthly(35000, 0)).toThrow(RangeError);
    expect(() => setAsideMonthly(35000, 1.5)).toThrow(RangeError);
  });

  it("setAsideProposal(35000, yearly, 2027-07, 2026-08) → { cycleMonths: 12, cycle: 2917, catchUp: null }", () => {
    expect(
      setAsideProposal(35000, "yearly", JUL, "2026-08" as MonthKey),
    ).toEqual({ cycleMonths: 12, cycle: 2917, catchUp: null });
  });
  it("setAsideProposal(35000, yearly, 2027-07, 2027-01) → catchUp { months: 7, monthly: 5000 }", () => {
    expect(
      setAsideProposal(35000, "yearly", JUL, "2027-01" as MonthKey),
    ).toEqual({
      cycleMonths: 12,
      cycle: 2917,
      catchUp: { months: 7, monthly: 5000 },
    });
  });
  it("setAsideProposal(…, every3, …) → cycleMonths 3", () => {
    expect(
      setAsideProposal(35000, "every3", JUL, "2027-05" as MonthKey),
    ).toEqual({ cycleMonths: 3, cycle: 11667, catchUp: null });
    expect(
      setAsideProposal(35000, "every6", JUL, "2027-05" as MonthKey),
    ).toEqual({
      cycleMonths: 6,
      cycle: 5834,
      catchUp: { months: 3, monthly: 11667 },
    });
    expect(
      setAsideProposal(35000, "every2", JUL, "2027-06" as MonthKey).cycleMonths,
    ).toBe(2);
  });
  it("setAsideProposal: saving from the bill's own month is a one-month catch-up", () => {
    expect(setAsideProposal(35000, "yearly", JUL, JUL).catchUp).toEqual({
      months: 1,
      monthly: 35000,
    });
  });
  it("setAsideProposal: a first bill before the savings start aims at the next one", () => {
    // juillet 2027 is gone by septembre: the next bill is juillet 2028, 11 months on.
    expect(
      setAsideProposal(35000, "yearly", JUL, "2027-09" as MonthKey),
    ).toEqual({
      cycleMonths: 12,
      cycle: 2917,
      catchUp: { months: 11, monthly: 3182 },
    });
  });

  const withOrdinateur: MonthInput = {
    ...buildMonthInput(W, "2026-12" as MonthKey),
    lines: W.lines,
    transactions: W.transactions,
  };

  it("instalmentProgress(Ordinateur) at 2026-12-10 → { count: 4, made: 2, paid: 60000, toPay: 60000, lastMonth: 2027-02 }", () => {
    expect(instalmentProgress(ordinateur, withOrdinateur)).toEqual({
      count: 4,
      made: 2,
      paid: 60000,
      toPay: 60000,
      lastMonth: "2027-02",
      payments: [
        { month: "2026-11", amount: 30000, settled: true },
        { month: "2026-12", amount: 30000, settled: true },
        { month: "2027-01", amount: 30000, settled: false },
        { month: "2027-02", amount: 30000, settled: false },
      ],
    });
  });
  it("instalmentProgress: a settled month counts its actual, the rest its plan with the remainder last", () => {
    const computer: Line = {
      ...ordinateur,
      amount: 22500,
      instalmentTotal: 89999,
      startMonth: "2026-11" as MonthKey,
      endMonth: "2027-02" as MonthKey,
    };
    const paidLess = W.transactions.map((t) =>
      t.id === X.transactions.ordinateurNovembre ? { ...t, amount: 22000 } : t,
    );
    const deleted = paidLess.map((t) =>
      t.id === X.transactions.ordinateurDecembre
        ? { ...t, deletedAt: "2026-12-09T10:00:00.000Z" }
        : t,
    );
    expect(
      instalmentProgress(computer, {
        ...withOrdinateur,
        lines: [computer],
        transactions: deleted,
      }),
    ).toEqual({
      count: 4,
      made: 1,
      paid: 22000,
      toPay: 22500 + 22500 + 22499,
      lastMonth: "2027-02",
      payments: [
        { month: "2026-11", amount: 22000, settled: true },
        { month: "2026-12", amount: 22500, settled: false },
        { month: "2027-01", amount: 22500, settled: false },
        { month: "2027-02", amount: 22499, settled: false },
      ],
    });
  });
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
      () => potTargetPace(pot, input, today),
      () => loanProgress(pretAuto, input, 324000),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
