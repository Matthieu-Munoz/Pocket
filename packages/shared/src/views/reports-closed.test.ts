// Ported from the service's reports.test.ts: report 2 on a closed month
// (`closedGroups`, now in views/reports.ts): the pot-covered part taken off
// the pot-paid bills first, then off the others; the hors plan moved only by
// what a late change spent, never by a late income (wave 5d).
import { describe, expect, it } from "vitest";
import type { MonthClose } from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { monthlyTotals } from "../engine/reports";
import type { MonthInput } from "../engine/types";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import type { Cents } from "../format/money";
import { closedGroups } from "./reports";

const NOV = "2026-11" as MonthKey;
const L = X.lines;
const G = X.groups;

const stored = W.closes.find((c) => c.month === NOV) as MonthClose;
const input = buildMonthInput(W, NOV);

/** Novembre's input without the seed's late 12 € (it has no own rows then). */
function quiet(extra: Transaction[] = [], lateChange: Cents | null = null) {
  return {
    ...input,
    transactions: [
      ...input.transactions.filter(
        (t) => t.id !== X.transactions.horsPlanApresCloture,
      ),
      ...extra,
    ],
    carried: [
      ...input.carried.filter((c) => c.reason !== "lateChange"),
      ...(lateChange === null
        ? []
        : [
            {
              id: "0000e2e0-0000-4000-8000-0000000000f1" as Id,
              intoMonth: "2026-12" as MonthKey,
              amount: lateChange,
              reason: "lateChange" as const,
              fromMonth: NOV,
              lineId: null,
              createdAt: "2026-12-09T10:00:00.000Z",
              updatedAt: "2026-12-09T10:00:00.000Z",
            },
          ]),
    ],
  } as MonthInput;
}

/** A row of novembre (dated 3 décembre) added on 9 December, after the close. */
function lateRow(
  id: string,
  patch: Partial<Transaction> & Pick<Transaction, "type" | "amount">,
): Transaction {
  const template = W.transactions.find(
    (t) => t.id === X.transactions.horsPlanApresCloture,
  ) as Transaction;
  return {
    ...template,
    id: id as Id,
    date: "2026-12-03" as IsoDate,
    createdAt: "2026-12-09T10:00:00.000Z",
    updatedAt: "2026-12-09T10:00:00.000Z",
    ...patch,
  } as Transaction;
}

const amountOf = (
  result: ReturnType<typeof closedGroups>,
  group: string,
): number | undefined => result.groups.find((g) => g.groupId === group)?.amount;

describe("closedGroups: what a pot paid comes off the pot-paid bills first", () => {
  // Assurance auto (Transport, paid by the provision) at 350 € in the
  // snapshot, beside Loyer (Logement) and Électricité.
  function withAssurance(covered: Cents): MonthClose {
    const lines = [
      ...stored.snapshot.lines,
      {
        lineId: L.assuranceAuto,
        kind: "bill",
        planned: 35000,
        actual: 35000,
        rolloverCarry: 0,
      },
    ];
    const billsActual = lines
      .filter((l) => l.kind === "bill")
      .reduce((a, l) => a + l.actual, 0);
    return {
      ...stored,
      snapshot: { ...stored.snapshot, lines, bills: billsActual - covered },
    } as MonthClose;
  }

  it("the pot paid all of Assurance auto: Transport reads 0, Logement whole", () => {
    const close = withAssurance(35000 as Cents);
    const result = closedGroups(close, quiet());
    const without = closedGroups(stored, quiet());
    expect(amountOf(result, G.transport)).toBe(
      amountOf(without, G.transport) ?? 0,
    );
    expect(amountOf(result, G.logement)).toBe(amountOf(without, G.logement));
    expect(result.groups.reduce((a, g) => a + g.amount, 0)).toBe(
      close.snapshot.bills + close.snapshot.spending,
    );
  });

  it("covered beyond the pot-paid bills: the rest comes off the others, in plan order", () => {
    // 50 € more than Assurance auto: off Loyer, Logement's first bill.
    const close = withAssurance(40000 as Cents);
    const result = closedGroups(close, quiet());
    const without = closedGroups(stored, quiet());
    expect(amountOf(result, G.transport)).toBe(
      amountOf(without, G.transport) ?? 0,
    );
    expect(amountOf(result, G.logement)).toBe(
      (amountOf(without, G.logement) ?? 0) - 5000,
    );
    expect(result.groups.reduce((a, g) => a + g.amount, 0)).toBe(
      close.snapshot.bills + close.snapshot.spending,
    );
  });

  it("a pot-paid bill's plan doesn't count", () => {
    const result = closedGroups(withAssurance(35000 as Cents), quiet());
    const without = closedGroups(stored, quiet());
    expect(result.groups.find((g) => g.groupId === G.transport)?.planned).toBe(
      without.groups.find((g) => g.groupId === G.transport)?.planned,
    );
  });
});

describe("closedGroups: the hors plan after a late change", () => {
  it("the seed: the snapshot's 512,05 € plus the late 12 € expense", () => {
    expect(closedGroups(stored, input).unplanned).toBe(51205 + 1200);
  });

  it("a late income (+100 €) doesn't lower the hors plan", () => {
    const income = lateRow("0000e2e0-0000-4000-8000-0000000000f2", {
      type: "income",
      amount: 10000,
    });
    const result = closedGroups(stored, quiet([income], 10000 as Cents));
    expect(result.unplanned).toBe(51205);
  });

  it("a late income and a late 12 € expense: only the expense counts", () => {
    const income = lateRow("0000e2e0-0000-4000-8000-0000000000f2", {
      type: "income",
      amount: 10000,
    });
    const expense = lateRow("0000e2e0-0000-4000-8000-0000000000f3", {
      type: "expense",
      amount: 1200,
    });
    const result = closedGroups(
      stored,
      quiet([income, expense], (10000 - 1200) as Cents),
    );
    expect(result.unplanned).toBe(51205 + 1200);
  });

  it("a late refund lowers the hors plan; a late expense on a line goes to its group", () => {
    const refund = lateRow("0000e2e0-0000-4000-8000-0000000000f4", {
      type: "refund",
      amount: 500,
    });
    const courses = lateRow("0000e2e0-0000-4000-8000-0000000000f5", {
      type: "expense",
      amount: 2000,
      lineId: L.courses as Id,
    });
    const without = closedGroups(stored, quiet());
    const result = closedGroups(
      stored,
      quiet([refund, courses], (500 - 2000) as Cents),
    );
    expect(result.unplanned).toBe(51205 - 500);
    expect(amountOf(result, G.courses)).toBe(
      (amountOf(without, G.courses) ?? 0) + 2000,
    );
  });

  it("a row deleted after the close takes its part back out", () => {
    const old = lateRow("0000e2e0-0000-4000-8000-0000000000f6", {
      type: "expense",
      amount: 3000,
      createdAt: "2026-11-20T10:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      deletedAt: "2026-12-09T10:00:00.000Z",
    });
    const result = closedGroups(stored, quiet([old], 3000 as Cents));
    expect(result.unplanned).toBe(51205 - 3000);
  });
});

describe("reports 1 and 2 agree on novembre (wave 5d)", () => {
  const income = lateRow("0000e2e0-0000-4000-8000-0000000000f2", {
    type: "income",
    amount: 10000,
  });
  const refund = lateRow("0000e2e0-0000-4000-8000-0000000000f4", {
    type: "refund",
    amount: 500,
  });
  const courses = lateRow("0000e2e0-0000-4000-8000-0000000000f5", {
    type: "expense",
    amount: 2000,
    lineId: L.courses as Id,
  });
  const removed = lateRow("0000e2e0-0000-4000-8000-0000000000f6", {
    type: "expense",
    amount: 3000,
    createdAt: "2026-11-20T10:00:00.000Z",
    deletedAt: "2026-12-09T10:00:00.000Z",
  });
  it.each([
    ["the seed (the late 12 €)", input],
    ["a late income", quiet([income], 10000 as Cents)],
    ["a late refund", quiet([refund], 500 as Cents)],
    ["a late expense on Courses", quiet([courses], -2000 as Cents)],
    ["a row deleted after the close", quiet([removed], 3000 as Cents)],
    [
      "all of them, and an edit the rows don't explain (−7 €)",
      quiet(
        [income, refund, courses, removed],
        (10000 + 500 - 2000 + 3000 - 700) as Cents,
      ),
    ],
  ])("%s: groups + hors plan = report 1's Dépenses", (_name, ctx) => {
    const report2 = closedGroups(stored, ctx);
    const report1 = monthlyTotals(ctx, NOV, NOV)[0];
    expect(
      report2.unplanned + report2.groups.reduce((a, g) => a + g.amount, 0),
    ).toBe(report1?.spending);
  });
});
