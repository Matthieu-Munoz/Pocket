// engine-logging lane (Phase 2). "Proven by", roadmap §4 Phase 2.
import { describe, expect, it } from "vitest";
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Pot } from "../domain/pots";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import type { CalendarContext } from "./account-months";
import {
  accountBalance,
  countsForMonth,
  loanRemaining,
  potBalance,
} from "./balances";
import type { MonthStartRule } from "./calendar";
import { dueDate } from "./schedule";

const input = buildMonthInput(W, "2026-12" as MonthKey);
const txs = input.transactions;
/** Accounts with no month of their own: every line reads the budget's rules. */
const onBudget = (rules: MonthStartRule[]): CalendarContext => ({
  rules,
  accounts: W.accounts,
});
const byId = <T extends { id: string }>(xs: T[], id: string): T => {
  const found = xs.find((x) => x.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};
const account = (id: Id): Account => byId(input.accounts, id);
const pot = (id: Id): Pot => byId(input.pots, id);
/** The starting date of the pot's account (potBalance skips what came before). */
const startOf = (p: Pot): IsoDate => account(p.accountId).startingDate;

let seq = 0;
/** A live manual expense of 10 € on Compte courant, dated 10 December 2026, unless overridden. */
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "f")}` as Id,
    type: "expense",
    amount: 1000,
    date: "2026-12-10" as IsoDate,
    countsFor: null,
    accountId: X.accounts.compteCourant,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    createdAt: "2026-12-10T18:00:00.000Z",
    updatedAt: "2026-12-10T18:00:00.000Z",
    ...overrides,
  } as Transaction;
}

const potsOf = (accountId: Id) =>
  input.pots.filter((p) => p.accountId === accountId);

describe("accountBalance: the example world", () => {
  it("Compte courant balance is 1 482,35 € (148235)", () => {
    expect(accountBalance(account(X.accounts.compteCourant), txs)).toBe(148235);
  });

  it("Livret A balance is 6 200,00 € (620000), with 203,32 € (20332) not in a pot", () => {
    const livret = accountBalance(account(X.accounts.livretA), txs);
    expect(livret).toBe(620000);
    const inPots = potsOf(X.accounts.livretA).reduce(
      (sum, p) =>
        sum + potBalance(p, txs, input.pendingTransfers, startOf(p)).balance,
      0,
    );
    expect(inPots).toBe(599668);
    expect(livret - inPots).toBe(20332);
  });

  it("Carte titres-restaurant 143,50 € and Espèces 40,00 €", () => {
    expect(accountBalance(account(X.accounts.carteTitresRestaurant), txs)).toBe(
      14350,
    );
    expect(accountBalance(account(X.accounts.especes), txs)).toBe(4000);
  });
});

describe("accountBalance: rules", () => {
  const courant = account(X.accounts.compteCourant);
  const livret = account(X.accounts.livretA);
  const base = accountBalance(courant, txs);

  it("a before-Pocket entry changes no balance", () => {
    const entries = [
      tx({ beforePocket: true, amount: 27670 }),
      tx({
        beforePocket: true,
        type: "income",
        amount: 240000,
        lineId: X.lines.salaire,
      }),
    ];
    expect(accountBalance(courant, [...txs, ...entries])).toBe(base);
  });

  it("a soft-deleted transaction changes no balance", () => {
    const deleted = tx({ deletedAt: "2026-12-10T19:00:00.000Z" });
    expect(accountBalance(courant, [...txs, deleted])).toBe(base);
  });

  it("expenses take money out; income and refunds put it in", () => {
    expect(
      accountBalance(courant, [
        tx({ type: "expense", amount: 1290 }),
        tx({ type: "income", amount: 5000 }),
        tx({ type: "refund", amount: 300 }),
      ]),
    ).toBe(courant.startingBalance - 1290 + 5000 + 300);
  });

  it("a pot-paid expense still leaves the paying account", () => {
    expect(
      accountBalance(courant, [
        tx({ amount: 18000, paidFromPotId: X.pots.voyage }),
      ]),
    ).toBe(courant.startingBalance - 18000);
  });

  it("a transfer moves money out of accountId and into toAccountId", () => {
    const transfer = tx({
      type: "transfer",
      amount: 5000,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.voyage,
    });
    expect(accountBalance(courant, [transfer])).toBe(
      courant.startingBalance - 5000,
    );
    expect(accountBalance(livret, [transfer])).toBe(
      livret.startingBalance + 5000,
    );
  });

  it("a transfer between two pots of one account leaves the account unchanged", () => {
    const between = tx({
      type: "transfer",
      amount: 5000,
      accountId: X.accounts.livretA,
      potId: X.pots.epargneGenerale,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.voyage,
    });
    expect(accountBalance(livret, [between])).toBe(livret.startingBalance);
  });

  it("an adjustment is signed", () => {
    expect(
      accountBalance(courant, [
        tx({ type: "adjustment", amount: -2500 }),
        tx({ type: "adjustment", amount: 400 }),
      ]),
    ).toBe(courant.startingBalance - 2500 + 400);
  });

  it("asOf excludes later dates and keeps that day", () => {
    // Up to Wednesday 9 December: today's Prêt auto (216 €) and Croquettes (12,90 €) not yet.
    expect(accountBalance(courant, txs, "2026-12-09" as IsoDate)).toBe(
      148235 + 21600 + 1290,
    );
    expect(accountBalance(courant, txs, "2026-12-10" as IsoDate)).toBe(148235);
  });

  it("a transaction dated before the starting date is already in the starting balance; that day counts", () => {
    // The example accounts start on 2026-12-01 (the balance that morning).
    const before = tx({ amount: 4500, date: "2026-11-30" as IsoDate });
    const sameDay = tx({ amount: 4500, date: "2026-12-01" as IsoDate });
    expect(accountBalance(courant, [...txs, before])).toBe(base);
    expect(accountBalance(courant, [...txs, sameDay])).toBe(base - 4500);
    // A transfer only counts on the side whose account had started.
    const late = { ...livret, startingDate: "2026-12-02" as IsoDate };
    const move = tx({
      type: "transfer",
      amount: 1000,
      date: "2026-12-01" as IsoDate,
      toAccountId: X.accounts.livretA,
    });
    expect(accountBalance(courant, [move])).toBe(
      courant.startingBalance - 1000,
    );
    expect(accountBalance(late, [move])).toBe(late.startingBalance);
  });

  it("ignores other accounts' transactions", () => {
    const especes = account(X.accounts.especes);
    expect(accountBalance(especes, txs)).toBe(especes.startingBalance);
  });
});

describe("potBalance", () => {
  it("skips what is dated before its account's starting date, as accountBalance does; the start day counts", () => {
    const provision = pot(X.pots.provision);
    const start = startOf(provision);
    const into = (date: string) =>
      tx({
        type: "transfer",
        amount: 5000,
        date: date as IsoDate,
        accountId: X.accounts.compteCourant,
        toAccountId: provision.accountId,
        toPotId: provision.id,
      });
    const dayBefore = new Date(`${start}T00:00:00Z`);
    dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
    const before = into(dayBefore.toISOString().slice(0, 10));
    expect(potBalance(provision, [before], [], start).balance).toBe(
      provision.startingBalance,
    );
    expect(potBalance(provision, [into(start)], [], start).balance).toBe(
      provision.startingBalance + 5000,
    );
  });

  it("example world: Voyage holds 1 800,00 € (180000) with 180 € (18000) owed back", () => {
    expect(
      potBalance(
        pot(X.pots.voyage),
        txs,
        input.pendingTransfers,
        startOf(pot(X.pots.voyage)),
      ),
    ).toEqual({ balance: 180000, owedBack: 18000 });
  });

  it("example world: Épargne générale 4 080,00 €, Provision 116,68 €, nothing owed back", () => {
    expect(
      potBalance(
        pot(X.pots.epargneGenerale),
        txs,
        input.pendingTransfers,
        startOf(pot(X.pots.epargneGenerale)),
      ),
    ).toEqual({ balance: 408000, owedBack: 0 });
    expect(
      potBalance(
        pot(X.pots.provision),
        txs,
        input.pendingTransfers,
        startOf(pot(X.pots.provision)),
      ),
    ).toEqual({ balance: 11668, owedBack: 0 });
  });

  it("a transfer moves money out of potId and into toPotId", () => {
    const voyage = pot(X.pots.voyage);
    const epargne = pot(X.pots.epargneGenerale);
    const between = tx({
      type: "transfer",
      amount: 5000,
      accountId: X.accounts.livretA,
      potId: X.pots.epargneGenerale,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.voyage,
    });
    expect(potBalance(voyage, [between], [], startOf(voyage)).balance).toBe(
      voyage.startingBalance + 5000,
    );
    expect(potBalance(epargne, [between], [], startOf(epargne)).balance).toBe(
      epargne.startingBalance - 5000,
    );
  });

  it("a signed adjustment on a pot changes the pot and its account", () => {
    const voyage = pot(X.pots.voyage);
    const livret = account(X.accounts.livretA);
    const fix = tx({
      type: "adjustment",
      amount: -1250,
      accountId: X.accounts.livretA,
      potId: X.pots.voyage,
    });
    expect(potBalance(voyage, [fix], [], startOf(voyage)).balance).toBe(
      voyage.startingBalance - 1250,
    );
    expect(accountBalance(livret, [fix])).toBe(livret.startingBalance - 1250);
    // An adjustment on the account alone leaves its pots alone.
    const accountOnly = tx({
      type: "adjustment",
      amount: 900,
      accountId: X.accounts.livretA,
    });
    expect(potBalance(voyage, [accountOnly], [], startOf(voyage)).balance).toBe(
      voyage.startingBalance,
    );
  });

  it("a pot-paid expense doesn't move the pot until the transfer is done", () => {
    const voyage = pot(X.pots.voyage);
    const expense = tx({ amount: 9000, paidFromPotId: X.pots.voyage });
    expect(potBalance(voyage, [expense], [], startOf(voyage)).balance).toBe(
      voyage.startingBalance,
    );
  });

  it("before-Pocket and soft-deleted transactions change nothing", () => {
    const voyage = pot(X.pots.voyage);
    const ignored = [
      tx({
        type: "transfer",
        amount: 20000,
        toAccountId: X.accounts.livretA,
        toPotId: X.pots.voyage,
        beforePocket: true,
      }),
      tx({
        type: "transfer",
        amount: 20000,
        toAccountId: X.accounts.livretA,
        toPotId: X.pots.voyage,
        deletedAt: "2026-12-10T19:00:00.000Z",
      }),
    ];
    expect(potBalance(voyage, ignored, [], startOf(voyage)).balance).toBe(
      voyage.startingBalance,
    );
  });

  it("owedBack counts only undone potRepay transfers from this pot", () => {
    const voyage = pot(X.pots.voyage);
    const done = input.pendingTransfers.map((p) => ({
      ...p,
      doneAt: "2026-12-10T12:00:00.000Z",
    }));
    expect(potBalance(voyage, [], done, startOf(voyage)).owedBack).toBe(0);
    expect(
      potBalance(
        pot(X.pots.provision),
        [],
        input.pendingTransfers,
        startOf(pot(X.pots.provision)),
      ).owedBack,
    ).toBe(0);
  });

  it("owedBack counts an undone coverFromPot from the pot and ignores a deleted potRepay", () => {
    const voyage = pot(X.pots.voyage);
    const repay = input.pendingTransfers.find(
      (p) => p.kind === "potRepay" && p.fromPotId === voyage.id,
    );
    if (!repay) throw new Error("example world");
    const cover = {
      ...repay,
      id: "00000000-0000-4000-8000-0000000009c1" as typeof repay.id,
      kind: "coverFromPot" as const,
      amount: 5000,
      sourceTransactionId: null,
    };
    expect(
      potBalance(voyage, [], [repay, cover], startOf(voyage)).owedBack,
    ).toBe(23000);
    const deleted = { ...repay, deletedAt: "2026-12-10T12:00:00.000Z" };
    expect(potBalance(voyage, [], [deleted], startOf(voyage)).owedBack).toBe(0);
  });
});

describe("loanRemaining", () => {
  it("example world: Prêt auto 3 240,00 € (324000) and Prêt étudiant 1 235,00 € (123500) remaining", () => {
    expect(loanRemaining(account(X.accounts.pretAuto), txs, input.lines)).toBe(
      324000,
    );
    expect(
      loanRemaining(account(X.accounts.pretEtudiant), txs, input.lines),
    ).toBe(123500);
  });

  it("payments on the loan's line lower it; adjustments on the loan are signed; nothing else counts", () => {
    const loan = account(X.accounts.pretEtudiant);
    const remaining = loanRemaining(
      loan,
      [
        tx({
          amount: 9500,
          lineId: X.lines.pretEtudiant,
          date: "2026-12-15" as IsoDate,
        }),
        tx({
          type: "adjustment",
          amount: -800,
          accountId: X.accounts.pretEtudiant,
        }),
        // Not this loan: another line, a deleted payment, a before-Pocket one.
        tx({ amount: 21600, lineId: X.lines.pretAuto }),
        tx({
          amount: 9500,
          lineId: X.lines.pretEtudiant,
          deletedAt: "2026-12-15T19:00:00.000Z",
        }),
        tx({ amount: 9500, lineId: X.lines.pretEtudiant, beforePocket: true }),
      ],
      input.lines,
    );
    expect(remaining).toBe(loan.startingBalance - 9500 - 800);
  });
});

describe("countsForMonth", () => {
  const salaire = byId(input.lines, X.lines.salaire);
  const firstOfMonth: MonthStartRule[] = [
    { fromMonth: "2026-01" as MonthKey, startDay: 1 },
  ];
  const onSalaire = (date: string, countsFor: string | null = null) =>
    tx({
      type: "income",
      amount: 240000,
      lineId: X.lines.salaire,
      date: date as IsoDate,
      countsFor: countsFor as MonthKey | null,
    });

  it("a salary paid on Friday 4 June 2027 for a line due the 5th counts for June (2027-06)", () => {
    expect(
      countsForMonth(
        onSalaire("2027-06-04"),
        input.lines,
        onBudget(firstOfMonth),
      ),
    ).toBe("2027-06");
  });

  it("the same salary paid 8 days before the due date (28 May 2027) does not: it counts for May (2027-05)", () => {
    expect(
      countsForMonth(
        onSalaire("2027-05-28"),
        input.lines,
        onBudget(firstOfMonth),
      ),
    ).toBe("2027-05");
  });

  it("7 days before the due date in the next month counts for it, 8 days before doesn't", () => {
    expect(
      countsForMonth(
        onSalaire("2027-05-29"),
        input.lines,
        onBudget(firstOfMonth),
      ),
    ).toBe("2027-06");
    // The example world: months start on the 5th, Salaire is due the 5th.
    expect(
      countsForMonth(onSalaire("2026-12-29"), input.lines, onBudget(W.rules)),
    ).toBe("2027-01");
    expect(
      countsForMonth(onSalaire("2026-12-28"), input.lines, onBudget(W.rules)),
    ).toBe("2026-12");
    expect(
      countsForMonth(onSalaire("2027-01-04"), input.lines, onBudget(W.rules)),
    ).toBe("2027-01");
  });

  it("a stored countsFor always wins, even when it is the date's own month", () => {
    expect(
      countsForMonth(
        onSalaire("2027-05-29", "2027-05"),
        input.lines,
        onBudget(firstOfMonth),
      ),
    ).toBe("2027-05");
    expect(
      countsForMonth(
        onSalaire("2026-12-10", "2026-11"),
        input.lines,
        onBudget(W.rules),
      ),
    ).toBe("2026-11");
  });

  it("a line without a due day never moves", () => {
    // Courses (spending, no due day) on 4 December: the last day of novembre.
    const courses = tx({
      lineId: X.lines.courses,
      date: "2026-12-04" as IsoDate,
    });
    expect(countsForMonth(courses, input.lines, onBudget(W.rules))).toBe(
      "2026-11",
    );
    const unplanned = tx({ date: "2026-12-04" as IsoDate });
    expect(countsForMonth(unplanned, input.lines, onBudget(W.rules))).toBe(
      "2026-11",
    );
  });

  it("a line no longer in the list (deleted) never moves", () => {
    expect(countsForMonth(onSalaire("2026-12-29"), [], onBudget(W.rules))).toBe(
      "2026-12",
    );
  });

  it("the line must occur in the next month", () => {
    // Voyage (savings, due the 5th) ends in June 2027.
    const onVoyage = (date: string) =>
      tx({
        type: "transfer",
        amount: 20000,
        lineId: X.lines.voyage,
        toAccountId: X.accounts.livretA,
        toPotId: X.pots.voyage,
        date: date as IsoDate,
      });
    expect(
      countsForMonth(onVoyage("2027-05-29"), input.lines, onBudget(W.rules)),
    ).toBe("2027-06");
    expect(
      countsForMonth(onVoyage("2027-06-29"), input.lines, onBudget(W.rules)),
    ).toBe("2027-06");
  });

  it("across a transition month, a payment before its own month's due date stays in its month", () => {
    // 5 → 1: février runs 5 Feb → 28 Feb, mars starts on 1 March.
    const transition: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 5 },
      { fromMonth: "2026-03" as MonthKey, startDay: 1 },
    ];
    const bill = {
      ...salaire,
      id: X.lines.loyer,
      kind: "bill",
      dueDay: 3,
      startMonth: "2026-01",
      anchorMonth: "2026-01",
    } as Line;
    // Février's own occurrence (3 March) is clamped to its last day.
    expect(dueDate(bill, "2026-02" as MonthKey, onBudget(transition))).toBe(
      "2026-02-28",
    );
    expect(dueDate(bill, "2026-03" as MonthKey, onBudget(transition))).toBe(
      "2026-03-03",
    );
    const paid = tx({
      lineId: X.lines.loyer,
      amount: 78000,
      date: "2026-02-26" as IsoDate,
    });
    expect(countsForMonth(paid, [bill], onBudget(transition))).toBe("2026-02");
    // Boundary: paid on the clamped due date itself still counts for février.
    const onDue = tx({
      lineId: X.lines.loyer,
      amount: 78000,
      date: "2026-02-28" as IsoDate,
    });
    expect(countsForMonth(onDue, [bill], onBudget(transition))).toBe("2026-02");
  });

  it("a line archived this month never moves a payment into the next month", () => {
    // Archived on 15 December: décembre is still planned, janvier isn't.
    const archived = {
      ...salaire,
      archivedAt: "2026-12-15T10:00:00.000Z",
    } as Line;
    expect(
      countsForMonth(onSalaire("2026-12-29"), [archived], onBudget(W.rules)),
    ).toBe("2026-12");
  });

  it("a due date that dueDate clamps uses the clamped date", () => {
    // Start day 31, due day 31: budget month février 2027 starts on 28 February
    // (clamped), and so does the line's due date (31 → 28 February).
    const startDay31: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 31 },
    ];
    const rent = {
      ...salaire,
      id: X.lines.loyer,
      kind: "bill",
      dueDay: 31,
    } as Line;
    const lines = [rent];
    const pay = (date: string) =>
      tx({ lineId: X.lines.loyer, amount: 78000, date: date as IsoDate });
    expect(dueDate(rent, "2027-02" as MonthKey, onBudget(startDay31))).toBe(
      "2027-02-28",
    );
    // 21 February is in janvier (31 Jan → 27 Feb), 7 days before 28 February.
    expect(countsForMonth(pay("2027-02-21"), lines, onBudget(startDay31))).toBe(
      "2027-02",
    );
    expect(countsForMonth(pay("2027-02-20"), lines, onBudget(startDay31))).toBe(
      "2027-01",
    );
  });
});
