// engine-pots lane (Phase 4): the Phase 4 plan's Tasks E1, E3 and E4, with
// the seed figures at 2026-12-10.
import { describe, expect, it } from "vitest";
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { stateFromWorld } from "../fixtures/state-from-world";
import { accountsBundle } from "../views/accounts";
import { debtRows } from "./comptes-debt";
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
  it("instalmentProgress reads the line's rows from every month, not only input.month's", () => {
    // January's input still sees November and December paid; with only
    // December's rows, November would show as unpaid.
    const january: MonthInput = {
      ...buildMonthInput(W, "2027-01" as MonthKey),
      lines: W.lines,
      transactions: W.transactions,
    };
    expect(instalmentProgress(ordinateur, january)).toMatchObject({
      made: 2,
      paid: 60000,
      toPay: 60000,
    });
    const decemberOnly: MonthInput = {
      ...withOrdinateur,
      transactions: W.transactions.filter(
        (t) => t.id !== X.transactions.ordinateurNovembre,
      ),
    };
    expect(instalmentProgress(ordinateur, decemberOnly)).toMatchObject({
      made: 1,
      paid: 30000,
      toPay: 90000,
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
  const DEC = "2026-12" as MonthKey;
  const today = W.today as IsoDate;
  const input = buildMonthInput(W, DEC);
  const pot = (id: string, balance: number, owedBack = 0) => {
    const found = W.pots.find((p) => p.id === id);
    if (!found) throw new Error(`no pot ${id}`);
    return { ...found, balance, owedBack };
  };
  const voyageNow = pot(X.pots.voyage, 180000, 18000);
  const provisionNow = pot(X.pots.provision, 11668);
  const epargneNow = pot(X.pots.epargneGenerale, 408000);
  /** The input with one line changed. */
  const withLine = (id: string, change: Partial<Line>): MonthInput => ({
    ...input,
    lines: input.lines.map((l) => (l.id === id ? { ...l, ...change } : l)),
  });

  it("Voyage (1 800 €, 180 € owed back) at 200 €/month reaches 2 820 € (282000) in June 2027: months 6, neededMonthly 23000, reachedIn null", () => {
    expect(potTargetPace(voyageNow, input, today)).toEqual({
      monthly: 20000,
      months: 6,
      targetAmount: 300000,
      targetMonth: "2027-06",
      projectedAtTarget: 282000,
      neededMonthly: 23000,
      reachedIn: null,
      fromBill: null,
    });
  });

  it("Voyage at 300 €/month → neededMonthly null, reachedIn the first month at or past 3 000 €", () => {
    const faster = withLine(X.lines.voyage, { amount: 30000 });
    // 1 620 € + 5 × 300 € = 3 120 € in mai.
    expect(potTargetPace(voyageNow, faster, today)).toMatchObject({
      monthly: 30000,
      months: 6,
      projectedAtTarget: 342000,
      neededMonthly: null,
      reachedIn: "2027-05",
    });
  });

  it("Voyage counts December when its savings isn't settled yet", () => {
    const unsettled = {
      ...input,
      transactions: input.transactions.filter(
        (t) => t.id !== X.transactions.virementVoyage,
      ),
    };
    // 1 600 € in the pot, 180 € owed back: 1 420 € + 7 × 200 € = 2 820 €.
    expect(
      potTargetPace(pot(X.pots.voyage, 160000, 18000), unsettled, today),
    ).toMatchObject({ months: 7, projectedAtTarget: 282000 });
  });

  it("an override counts in its month; a line that ends before the target stops there", () => {
    const changed: MonthInput = {
      ...withLine(X.lines.voyage, { endMonth: "2027-04" as MonthKey }),
      overrides: [
        {
          id: "01939a00-0000-7000-8000-0000000000e1" as Id,
          lineId: X.lines.voyage,
          month: "2027-02" as MonthKey,
          amount: 0,
          createdAt: "2026-12-10T18:00:00.000Z",
          updatedAt: "2026-12-10T18:00:00.000Z",
        },
      ],
    };
    // janvier, mars, avril: 1 620 € + 3 × 200 € = 2 220 €; 1 380 € over 6 months.
    expect(potTargetPace(voyageNow, changed, today)).toMatchObject({
      months: 6,
      projectedAtTarget: 222000,
      neededMonthly: 23000,
    });
  });

  it("Provision assurance auto → fromBill Assurance auto, target 35000 in 2027-07, months 8, projectedAtTarget 35004, neededMonthly null", () => {
    expect(potTargetPace(provisionNow, input, today)).toEqual({
      monthly: 2917,
      months: 8,
      targetAmount: 35000,
      targetMonth: "2027-07",
      projectedAtTarget: 35004,
      neededMonthly: null,
      reachedIn: "2027-07",
      fromBill: X.lines.assuranceAuto,
    });
  });

  it("a set-aside pot takes its target from its bill, not its own fields", () => {
    const noFields = { ...provisionNow, targetAmount: null, targetMonth: null };
    expect(potTargetPace(noFields, input, today)).toMatchObject({
      targetAmount: 35000,
      targetMonth: "2027-07",
      fromBill: X.lines.assuranceAuto,
    });
    // A bill already paid this month aims at its next occurrence.
    const dueNow = withLine(X.lines.assuranceAuto, {
      anchorMonth: DEC,
      amount: 36000,
    });
    const paid = {
      ...dueNow,
      transactions: [
        ...dueNow.transactions,
        {
          ...(input.transactions[0] as Transaction),
          id: "01939a00-0000-7000-8000-0000000000e2" as Id,
          type: "expense",
          amount: 36000,
          date: today,
          countsFor: null,
          lineId: X.lines.assuranceAuto,
          paidFromPotId: X.pots.provision,
          deletedAt: null,
        } as Transaction,
      ],
    };
    expect(potTargetPace(provisionNow, dueNow, today)).toMatchObject({
      targetAmount: 36000,
      targetMonth: DEC,
      months: 1,
    });
    expect(potTargetPace(provisionNow, paid, today)).toMatchObject({
      targetAmount: 36000,
      targetMonth: "2027-12",
    });
  });

  it("Épargne générale (no target) → monthly 10000, target fields null", () => {
    expect(potTargetPace(epargneNow, input, today)).toEqual({
      monthly: 10000,
      months: 0,
      targetAmount: null,
      targetMonth: null,
      projectedAtTarget: null,
      neededMonthly: null,
      reachedIn: null,
      fromBill: null,
    });
  });

  it("a pot no savings line feeds plans 0 a month and needs the whole gap", () => {
    const noLine = {
      ...input,
      lines: input.lines.filter((l) => l.id !== X.lines.voyage),
    };
    // (3 000 − 1 620) ÷ 7 months (décembre → juin) = 197,14… → 198 €.
    expect(potTargetPace(voyageNow, noLine, today)).toMatchObject({
      monthly: 0,
      months: 7,
      projectedAtTarget: 162000,
      neededMonthly: 19800,
      reachedIn: null,
    });
  });

  it("a target already reached is reached this month", () => {
    expect(
      potTargetPace(pot(X.pots.voyage, 320000), input, today),
    ).toMatchObject({ neededMonthly: null, reachedIn: DEC });
  });

  it("a target month passed → projectedAtTarget null", () => {
    const late = { ...voyageNow, targetMonth: "2026-11" as MonthKey };
    expect(potTargetPace(late, input, today)).toEqual({
      monthly: 20000,
      months: 0,
      targetAmount: 300000,
      targetMonth: "2026-11",
      projectedAtTarget: null,
      neededMonthly: null,
      reachedIn: null,
      fromBill: null,
    });
  });

  describe("the target month is the current month", () => {
    const JUNE = "2027-06" as MonthKey;
    const juneToday = "2027-06-10" as IsoDate;
    const juneTransfer = {
      ...billets,
      id: "01939a00-0000-7000-8000-0000000000e3" as Id,
      type: "transfer",
      amount: 20000,
      date: "2027-06-07",
      countsFor: JUNE,
      accountId: X.accounts.compteCourant,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.voyage,
      lineId: X.lines.voyage,
      paidFromPotId: null,
      deletedAt: null,
    } as Transaction;

    it("Voyage on 2027-06-10, June's 200 € settled, 2 800 € for 3 000 € in June → months 0, projectedAtTarget 280000, neededMonthly null", () => {
      const settled = {
        ...input,
        transactions: [...input.transactions, juneTransfer],
      };
      expect(
        potTargetPace(pot(X.pots.voyage, 280000), settled, juneToday),
      ).toEqual({
        monthly: 20000,
        months: 0,
        targetAmount: 300000,
        targetMonth: JUNE,
        projectedAtTarget: 280000,
        neededMonthly: null,
        reachedIn: null,
        fromBill: null,
      });
    });

    it("June's 200 € not settled yet, 2 500,50 € in the pot → months 1, projectedAtTarget 270050, neededMonthly the 499,50 € gap rounded up to 500 €", () => {
      expect(
        potTargetPace(pot(X.pots.voyage, 250050), input, juneToday),
      ).toMatchObject({
        months: 1,
        projectedAtTarget: 270050,
        neededMonthly: 50000,
        reachedIn: null,
      });
    });
  });

  const pretEtudiant = W.accounts.find((a) => a.id === X.accounts.pretEtudiant);
  if (!pretEtudiant) throw new Error("example world");

  it("loanProgress(Prêt auto, 324000) → payment 21600, endMonth 2028-03, made 33, total 48, remainingPayments 15, projectedEnd 2028-03", () => {
    expect(loanProgress(pretAuto, input, 324000, W.today)).toEqual({
      lineId: X.lines.pretAuto,
      payment: 21600,
      dueDay: 10,
      endMonth: "2028-03",
      made: 33,
      total: 48,
      remainingPayments: 15,
      projectedEnd: "2028-03",
      paidOff: false,
    });
  });

  it("loanProgress(Prêt étudiant, 123500), December not settled → made 23, total 36, remainingPayments 13, projectedEnd 2027-12", () => {
    expect(loanProgress(pretEtudiant, input, 123500, W.today)).toEqual({
      lineId: X.lines.pretEtudiant,
      payment: 9500,
      dueDay: 15,
      endMonth: "2027-12",
      made: 23,
      total: 36,
      remainingPayments: 13,
      projectedEnd: "2027-12",
      paidOff: false,
    });
  });

  it("a remaining that needs more payments than the schedule ends later than the end month", () => {
    // 3 240 € + 864 € = 19 payments of 216 € from janvier: juillet 2028.
    expect(
      loanProgress(pretAuto, input, 324000 + 86400, W.today),
    ).toMatchObject({
      endMonth: "2028-03",
      remainingPayments: 19,
      projectedEnd: "2028-07",
    });
    // A part payment rounds up: 3 250 € is 16 payments.
    expect(
      loanProgress(pretAuto, input, 325000, W.today).remainingPayments,
    ).toBe(16);
  });

  it("a loan line starting at the first budget month → made and total null", () => {
    const unknownStart = withLine(X.lines.pretAuto, {
      startMonth: "2026-07" as MonthKey, // the seed's first budget month
    });
    expect(loanProgress(pretAuto, unknownStart, 324000, W.today)).toMatchObject(
      {
        made: null,
        total: null,
        remainingPayments: 15,
        projectedEnd: "2028-03",
      },
    );
  });

  it("a loan line with no end month → made and total null", () => {
    const noEnd = withLine(X.lines.pretAuto, { endMonth: null });
    expect(loanProgress(pretAuto, noEnd, 324000, W.today)).toMatchObject({
      endMonth: null,
      made: null,
      total: null,
      remainingPayments: 15,
      projectedEnd: "2028-03",
    });
  });

  it("remaining 0 → paidOff true", () => {
    expect(loanProgress(pretAuto, input, 0, W.today)).toMatchObject({
      paidOff: true,
      remainingPayments: 0,
      projectedEnd: null,
      made: 33,
      total: 48,
    });
    expect(loanProgress(pretAuto, input, -500, W.today).paidOff).toBe(true);
  });

  it("a loan with no bill line → lineId null, payment fields null", () => {
    const noLine = {
      ...input,
      lines: input.lines.filter((l) => l.id !== X.lines.pretAuto),
    };
    expect(loanProgress(pretAuto, noLine, 324000, W.today)).toEqual({
      lineId: null,
      payment: null,
      dueDay: null,
      endMonth: null,
      made: null,
      total: null,
      remainingPayments: null,
      projectedEnd: null,
      paidOff: false,
    });
  });
});

describe("a loan added after setup (pocket-components § Loan row)", () => {
  // Today 2026-12-10, months from 2026-07: + Ajouter > Prêt with 100 000 €
  // left, 800 € a month on the 5th, until décembre 2040. Comptes starts its
  // line in the current month, the month Pocket learnt of the loan (its
  // starting date's): the start is unknown, as setup's lines in the first
  // budget month.
  const DEC = "2026-12" as MonthKey;
  const autoLine = W.lines.find((l) => l.id === X.lines.pretAuto);
  const pretEtudiant = W.accounts.find((a) => a.id === X.accounts.pretEtudiant);
  if (!autoLine || !pretEtudiant) throw new Error("example world");
  const loan: Account = {
    ...pretAuto,
    id: "0000e2e4-0000-4000-8000-0000000000a1" as Id,
    name: "Prêt immo",
    startingBalance: 10_000_000 as Cents,
    startingDate: "2026-12-10" as IsoDate,
    sortOrder: 9,
  };
  const line: Line = {
    ...autoLine,
    id: "0000e2e4-0000-4000-8000-0000000000a2" as Id,
    name: "Prêt immo",
    amount: 80000 as Cents,
    dueDay: 5,
    startMonth: DEC,
    endMonth: "2040-12" as MonthKey,
    loanAccountId: loan.id,
  };
  const inputWith = (l: Line) =>
    buildMonthInput(
      { ...W, accounts: [...W.accounts, loan], lines: [...W.lines, l] },
      DEC,
    );
  const left = 10_000_000 as Cents;

  it("100 000 € left at 800 € a month until décembre 2040 → made and total null: no bar, what's left counted", () => {
    const progress = loanProgress(loan, inputWith(line), left, W.today);
    expect(progress).toMatchObject({
      made: null,
      total: null,
      remainingPayments: 125,
    });
    const bundle = accountsBundle(
      stateFromWorld({
        ...W,
        accounts: [...W.accounts, loan],
        lines: [...W.lines, line],
      }),
      { today: W.today },
    );
    const row = debtRows(bundle, inputWith(line)).find((r) => r.id === loan.id);
    expect(row).toMatchObject({
      level: null,
      remaining: left,
      planEnd: "2040-12",
      discrepancy: true,
    });
  });

  it("the seed's loans (lines from 2024-04 and 2025-01, met 2026-12) keep known starts: 33 sur 48, 23 sur 36", () => {
    const input = buildMonthInput(W, DEC);
    expect(
      loanProgress(pretAuto, input, 345600 as Cents, W.today),
    ).toMatchObject({
      made: 33,
      total: 48,
    });
    expect(
      loanProgress(pretEtudiant, input, 123500 as Cents, W.today),
    ).toMatchObject({
      made: 23,
      total: 36,
    });
  });

  it("a start set in the past from Plan's line editor stays known", () => {
    const past = { ...line, startMonth: "2025-03" as MonthKey };
    expect(loanProgress(loan, inputWith(past), left, W.today)).toMatchObject({
      total: 190,
    });
  });
});
