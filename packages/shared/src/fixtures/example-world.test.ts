// The example world must reproduce the design's figures with plain sums, before
// any engine exists (Review Focus 5: fixture drift). Sources:
// docs/design/components/pocket-components.md#example-data,
// docs/design/screens/README.md#example-data, screens/home.md, activity.md,
// accounts.md, month-close.md, reports.md.
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { budgetMonthRange } from "../engine/calendar";
import { exampleWorld as W, exampleIds as X } from "./example-world";

const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);

const DEC = { start: "2026-12-05", end: "2027-01-04" };
const inDec = (t: Transaction) =>
  t.countsFor === null
    ? t.date >= DEC.start && t.date <= DEC.end
    : t.countsFor === "2026-12";

const excluded = new Set<string>(W.baselineExcludes);
const baseline = W.transactions.filter(
  (t) => t.deletedAt === null && !(t.lineId && excluded.has(t.lineId)),
);
const lineByName = (name: string) => {
  const line = W.lines.find((l) => l.name === name);
  if (!line) throw new Error(`no line ${name}`);
  return line;
};
const expensesOn = (name: string) =>
  baseline.filter(
    (t) =>
      t.type === "expense" &&
      inDec(t) &&
      t.paidFromPotId === null &&
      t.lineId === lineByName(name).id,
  );
const unplannedExpenses = () =>
  baseline.filter(
    (t) =>
      t.type === "expense" &&
      inDec(t) &&
      t.paidFromPotId === null &&
      t.lineId === null,
  );
const spendingLineIds = new Set(
  W.lines.filter((l) => l.kind === "spending").map((l) => l.id),
);
const spentTotal = () =>
  sum(
    baseline.filter(
      (t) =>
        t.type === "expense" &&
        inDec(t) &&
        t.paidFromPotId === null &&
        (t.lineId === null || spendingLineIds.has(t.lineId)),
    ),
  );
const carriedInto = (month: string) =>
  W.carried.filter((c) => c.intoMonth === month);
// Every line in the example is monthly except Courses (weekly) and the two
// yearly bills (March, July), so "occurs in December" is a plain filter.
const activeMonthlyIn = (kind: string, month: string) =>
  W.lines.filter(
    (l) =>
      l.kind === kind &&
      l.frequency === "monthly" &&
      !excluded.has(l.id) &&
      l.startMonth <= month &&
      (l.endMonth === null || l.endMonth >= month),
  );
const plannedIncomeDec = () => sum(activeMonthlyIn("income", "2026-12"));
const billsDecAtPlanned = () => sum(activeMonthlyIn("bill", "2026-12"));
const savingsDec = () => sum(activeMonthlyIn("savings", "2026-12"));

describe("example world: the calendar", () => {
  it("is Thursday 10 December 2026 in budget month 2026-12", () => {
    expect(W.today).toBe("2026-12-10");
    expect(budgetMonthRange("2026-12" as never, W.rules)).toEqual({
      start: "2026-12-05",
      end: "2027-01-04",
      days: 31,
    });
  });
});

describe("example world: Home figures by plain sums", () => {
  it("spent per line and hors plan", () => {
    expect(sum(expensesOn("Courses"))).toBe(6430);
    expect(
      sum(expensesOn("Courses").filter((t) => t.date >= "2026-12-07")),
    ).toBe(2200);
    expect(sum(expensesOn("Sorties"))).toBe(8000);
    expect(sum(expensesOn("Carburant"))).toBe(5000);
    expect(sum(expensesOn("Cadeaux"))).toBe(4500);
    expect(sum(expensesOn("Animaux"))).toBe(1290);
    expect(sum(expensesOn("Coiffeur"))).toBe(0);
    const unplanned = unplannedExpenses();
    expect(sum(unplanned)).toBe(4250);
    expect(unplanned.map((t) => [t.date, t.amount]).sort()).toEqual([
      ["2026-12-06", 1400],
      ["2026-12-06", 2110],
      ["2026-12-09", 740],
    ]);
    expect(spentTotal()).toBe(29470);
  });

  it("carried into December", () => {
    expect(sum(carriedInto("2026-12"))).toBe(1800);
    expect(
      carriedInto("2026-12")
        .map((c) => [c.reason, c.amount, c.lineId])
        .sort(),
    ).toEqual([
      ["lateChange", -1200, null],
      ["rollover", 3000, X.lines.cadeaux],
    ]);
  });

  it("income, bills and savings planned for December", () => {
    expect(plannedIncomeDec()).toBe(258000);
    expect(billsDecAtPlanned()).toBe(118848);
    expect(savingsDec()).toBe(32917);
    expect(258000 + 1800 - (118848 + 32917) - 29470).toBe(78565);
  });

  it("Électricité is not validated yet: no transaction on it", () => {
    expect(
      W.transactions.filter((t) => t.lineId === X.lines.electricite),
    ).toEqual([]);
  });

  it("settled dated lines were settled at their planned amount", () => {
    const settled = baseline.filter(
      (t) => inDec(t) && t.lineId !== null && !spendingLineIds.has(t.lineId),
    );
    const lineOf = (t: Transaction) => W.lines.find((l) => l.id === t.lineId);
    expect(new Set(settled.map((t) => lineOf(t)?.name))).toEqual(
      new Set([
        "Épargne générale",
        "Loyer",
        "Prêt auto",
        "Salaire",
        "Titres-restaurant",
        "Voyage",
      ]),
    );
    for (const t of settled) expect(t.amount).toBe(lineOf(t)?.amount);
  });

  it("Courses is weekly, 35 € a week: 155 € in a 31-day month", () => {
    const courses = lineByName("Courses");
    expect(courses.frequency).toBe("weekly");
    expect(Math.round((courses.amount * 31) / 7)).toBe(15500);
  });

  it("Activity day totals match the design", () => {
    const dayTotal = (date: string) =>
      sum(
        baseline.filter(
          (t) =>
            t.date === date && t.type === "expense" && t.paidFromPotId === null,
        ),
      );
    expect(dayTotal("2026-12-10")).toBe(22890);
    expect(dayTotal("2026-12-09")).toBe(9540);
    expect(dayTotal("2026-12-08")).toBe(6400);
    expect(dayTotal("2026-12-06")).toBe(12240);
    expect(dayTotal("2026-12-05")).toBe(78000);
    expect(
      sum(
        baseline.filter((t) => t.date === "2026-12-05" && t.type === "income"),
      ),
    ).toBe(258000);
  });
});

describe("example world: Ordinateur", () => {
  it("exists but is excluded from the baseline figures", () => {
    const ordinateur = lineByName("Ordinateur");
    expect(W.baselineExcludes).toEqual([ordinateur.id]);
    expect(ordinateur).toMatchObject({
      kind: "bill",
      amount: 30000,
      dueDay: 8,
      startMonth: "2026-11",
      endMonth: "2027-02",
      instalmentTotal: 120000,
      instalmentCount: 4,
    });
    expect(
      W.transactions.filter((t) => t.lineId === ordinateur.id),
    ).toHaveLength(2);
  });
});

// Balance = starting balance + every non-excluded, non-before-Pocket transaction.
function balanceOf(accountId: string): number {
  const account = W.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error("no account");
  let b = account.startingBalance;
  for (const t of baseline) {
    if (t.beforePocket) continue;
    if (t.accountId === accountId) {
      if (t.type === "expense" || t.type === "transfer") b -= t.amount;
      else b += t.amount; // income, refund, adjustment (signed)
    }
    if (t.type === "transfer" && t.toAccountId === accountId) b += t.amount;
  }
  return b;
}
function potBalanceOf(potId: string): number {
  const pot = W.pots.find((p) => p.id === potId);
  if (!pot) throw new Error("no pot");
  let b = pot.startingBalance;
  for (const t of baseline) {
    if (t.type === "transfer" && t.toPotId === potId) b += t.amount;
    if (t.type === "transfer" && t.potId === potId) b -= t.amount;
    if (t.type === "adjustment" && t.potId === potId) b += t.amount;
  }
  return b;
}
function loanRemainingOf(accountId: string): number {
  const account = W.accounts.find((a) => a.id === accountId);
  const line = W.lines.find((l) => l.loanAccountId === accountId);
  if (!account || !line) throw new Error("no loan");
  return (
    account.startingBalance -
    sum(baseline.filter((t) => t.lineId === line.id && t.type === "expense"))
  );
}

describe("example world: accounts, pots and loans", () => {
  it("account balances", () => {
    expect(balanceOf(X.accounts.compteCourant)).toBe(148235);
    expect(balanceOf(X.accounts.livretA)).toBe(620000);
    expect(balanceOf(X.accounts.carteTitresRestaurant)).toBe(14350);
    expect(balanceOf(X.accounts.especes)).toBe(4000);
  });

  it("Livret A's pots sum to 5 996,68 €, 203,32 € unassigned", () => {
    const pots = W.pots.filter((p) => p.accountId === X.accounts.livretA);
    expect(pots.map((p) => p.name)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    expect(potBalanceOf(X.pots.voyage)).toBe(180000);
    expect(potBalanceOf(X.pots.epargneGenerale)).toBe(408000);
    expect(potBalanceOf(X.pots.provision)).toBe(11668);
    const inPots = pots.reduce((s, p) => s + potBalanceOf(p.id), 0);
    expect(inPots).toBe(599668);
    expect(balanceOf(X.accounts.livretA) - inPots).toBe(20332);
  });

  it("Voyage held 1 673,60 € when November closed, before the 126,40 € leftover", () => {
    const before = baseline.filter((t) => t.date <= "2026-12-05");
    const b =
      (W.pots.find((p) => p.id === X.pots.voyage)?.startingBalance ?? 0) +
      sum(
        before.filter(
          (t) => t.type === "transfer" && t.toPotId === X.pots.voyage,
        ),
      );
    expect(b).toBe(167360);
  });

  it("loans remaining", () => {
    expect(loanRemainingOf(X.accounts.pretAuto)).toBe(324000);
    expect(loanRemainingOf(X.accounts.pretEtudiant)).toBe(123500);
  });

  it("the one pending transfer is 180 € potRepay from Voyage", () => {
    const pending = W.pendingTransfers.filter((p) => p.doneAt === null);
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      kind: "potRepay",
      amount: 18000,
      fromAccountId: X.accounts.livretA,
      fromPotId: X.pots.voyage,
      toAccountId: X.accounts.compteCourant,
      sourceTransactionId: X.transactions.billetsDeTrain,
    });
    const source = W.transactions.find(
      (t) => t.id === X.transactions.billetsDeTrain,
    );
    expect(source).toMatchObject({
      date: "2026-12-01",
      amount: 18000,
      paidFromPotId: X.pots.voyage,
    });
  });

  it("November's leftover went to Voyage, done on 7 December", () => {
    const leftover = W.pendingTransfers.find((p) => p.kind === "leftoverToPot");
    expect(leftover).toMatchObject({
      amount: 12640,
      sourceMonth: "2026-11",
      toPotId: X.pots.voyage,
    });
    expect(leftover?.doneAt?.startsWith("2026-12-07")).toBe(true);
    const tx = W.transactions.find(
      (t) => t.id === leftover?.transferTransactionId,
    );
    expect(tx).toMatchObject({
      type: "transfer",
      date: "2026-12-07",
      amount: 12640,
      toPotId: X.pots.voyage,
    });
  });
});

describe("example world: closed months", () => {
  it("juillet to novembre are closed, in order", () => {
    expect(W.closes.map((c) => c.month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(W.closes.every((c) => c.reopenedAt === null)).toBe(true);
  });

  it("each snapshot's leftover follows from its figures", () => {
    for (const { snapshot: s } of W.closes) {
      expect(
        s.income + s.carriedIn - s.bills - s.savings - s.spending - s.unplanned,
      ).toBe(s.leftToSpend);
      expect(s.leftToSpend - s.rolloverCarried).toBe(s.leftover);
    }
  });

  it("reports: Entrées, Dépenses, Épargné, Reste du mois", () => {
    const rows = W.closes.map(({ month, snapshot: s, leftoverChoice }) => [
      month,
      s.income,
      s.bills + s.spending + s.unplanned,
      s.savings + (leftoverChoice?.kind === "pot" ? s.leftover : 0),
      s.leftover,
    ]);
    expect(rows).toEqual([
      ["2026-07", 258000, 214000, 44000, 14000],
      ["2026-08", 258000, 206283, 32917, 18800],
      ["2026-09", 258000, 234383, 42417, 9500],
      ["2026-10", 258000, 201983, 56017, 23100],
      ["2026-11", 258000, 209443, 45557, 12640],
    ]);
  });

  it("novembre: the month-close example, line by line", () => {
    const nov = W.closes.find((c) => c.month === "2026-11");
    expect(nov?.leftoverChoice).toEqual({ kind: "pot", potId: X.pots.voyage });
    expect(nov?.closedAt.startsWith("2026-12-05")).toBe(true);
    const s = nov?.snapshot;
    expect(s).toMatchObject({
      income: 258000,
      bills: 119168,
      spending: 39070,
      savings: 32917,
      unplanned: 51205,
      unplannedCount: 6,
      leftToSpend: 15640,
      rolloverCarried: 3000,
      leftover: 12640,
      planned: {
        income: 258000,
        bills: 118848,
        savings: 32917,
        spending: 47500,
      },
    });
    const line = (id: string) => s?.lines.find((l) => l.lineId === id);
    expect(line(X.lines.electricite)).toMatchObject({
      planned: 6800,
      actual: 7120,
    });
    expect(line(X.lines.courses)).toMatchObject({
      planned: 15000,
      actual: 14130,
    });
    expect(line(X.lines.cadeaux)).toMatchObject({
      planned: 12000,
      actual: 9000,
      rolloverCarry: 3000,
    });
    const byKind = (kind: string, key: "planned" | "actual") =>
      (s?.lines ?? [])
        .filter((l) => l.kind === kind)
        .reduce((a, l) => a + l[key], 0);
    expect(byKind("bill", "actual")).toBe(s?.bills);
    expect(byKind("bill", "planned")).toBe(118848);
    expect(byKind("spending", "actual")).toBe(s?.spending);
    expect(byKind("spending", "planned")).toBe(47500);
    expect(byKind("savings", "actual")).toBe(s?.savings);
    expect(byKind("income", "actual")).toBe(s?.income);
  });

  it("every snapshot has per-line rows that sum to its totals", () => {
    for (const { month, snapshot: s, effects } of W.closes) {
      const sum = (kind: string, key: "planned" | "actual") =>
        s.lines.filter((l) => l.kind === kind).reduce((a, l) => a + l[key], 0);
      expect(s.lines.length, month).toBeGreaterThan(0);
      expect(sum("income", "actual"), month).toBe(s.income);
      expect(sum("bill", "actual"), month).toBe(s.bills);
      expect(sum("savings", "actual"), month).toBe(s.savings);
      expect(sum("spending", "actual"), month).toBe(s.spending);
      expect(sum("income", "planned"), month).toBe(s.planned.income);
      expect(sum("bill", "planned"), month).toBe(s.planned.bills);
      expect(sum("savings", "planned"), month).toBe(s.planned.savings);
      expect(sum("spending", "planned"), month).toBe(s.planned.spending);
      expect(
        s.lines.reduce((a, l) => a + l.rolloverCarry, 0),
        month,
      ).toBe(s.rolloverCarried);
      expect(effects, month).toEqual({
        skippedLineIds: [],
        replacedOverrides: [],
        archivedLineIds: [],
        archivedAccountIds: [],
      });
    }
  });

  it("the 12 € hors plan dated 3 December was added after close, on the 8th", () => {
    const t = W.transactions.find(
      (x) => x.id === X.transactions.horsPlanApresCloture,
    );
    expect(t).toMatchObject({
      type: "expense",
      amount: 1200,
      date: "2026-12-03" as IsoDate,
      lineId: null,
    });
    expect(t?.createdAt.startsWith("2026-12-08")).toBe(true);
  });
});

describe("example world: plan shape", () => {
  it("has the eleven groups in plan order", () => {
    expect(W.groups.map((g) => [g.name, g.color, g.icon])).toEqual([
      ["Logement", "ardoise", "cottage"],
      ["Courses", "menthe", "shopping_cart"],
      ["Transport", "bleuet", "directions_car"],
      ["Abonnements", "lilas", "subscriptions"],
      ["Sorties", "abricot", "local_bar"],
      ["Santé", "lagon", "medical_services"],
      ["Animaux", "cacao", "pets"],
      ["Cadeaux", "pivoine", "redeem"],
      ["Épargne", "mimosa", "savings"],
      ["Revenus", "olive", "payments"],
      ["Prêts", "ardoise", "account_balance"],
    ]);
  });

  it("Décembre's Dépenses prévues: 2 027,65 € (Plan screen)", () => {
    const spending = W.lines
      .filter((l) => l.kind === "spending" && l.frequency === "monthly")
      .reduce((s, l) => s + l.amount, 0);
    expect(spending).toBe(32500);
    expect(118848 + 32917 + 15500 + spending + 3000).toBe(202765);
  });

  it("every id is unique", () => {
    const all = [
      ...W.accounts,
      ...W.pots,
      ...W.groups,
      ...W.lines,
      ...W.overrides,
      ...W.transactions,
      ...W.tags,
      ...W.pendingTransfers,
      ...W.carried,
      ...W.closes,
      W.settings,
    ].map((x) => x.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it("every reference points at a row of the world", () => {
    const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
    const [accounts, pots, groups, lines, txs] = [
      ids(W.accounts),
      ids(W.pots),
      ids(W.groups),
      ids(W.lines),
      ids(W.transactions),
    ];
    const ok = (set: Set<string>, v: string | null) => v === null || set.has(v);
    for (const l of W.lines) {
      expect(groups.has(l.groupId)).toBe(true);
      expect(
        ok(accounts, l.defaultAccountId) &&
          ok(pots, l.potId) &&
          ok(pots, l.paidFromPotId) &&
          ok(accounts, l.loanAccountId),
      ).toBe(true);
    }
    for (const t of W.transactions) {
      expect(accounts.has(t.accountId)).toBe(true);
      expect(
        ok(accounts, t.toAccountId) &&
          ok(pots, t.potId) &&
          ok(pots, t.toPotId) &&
          ok(lines, t.lineId) &&
          ok(pots, t.paidFromPotId),
      ).toBe(true);
    }
    for (const p of W.pendingTransfers) {
      expect(
        ok(txs, p.sourceTransactionId) && ok(txs, p.transferTransactionId),
      ).toBe(true);
    }
    for (const p of W.pots) expect(accounts.has(p.accountId)).toBe(true);
    expect(accounts.has(W.settings.defaultAccountId ?? "")).toBe(true);
    const tagNames = new Set(W.tags.map((t) => t.name));
    for (const t of W.transactions)
      for (const tag of t.tags) expect(tagNames.has(tag)).toBe(true);
  });
});
