import { describe, expect, it, vi } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { MonthKey } from "../domain/primitives";
import {
  type ExampleWorld,
  exampleWorld as W,
  exampleIds as X,
} from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { accountsBundle } from "../views/accounts";
import { monthInputFor } from "../views/month-input";
import { debtRows } from "./comptes-debt";
import * as month from "./month";
import { instalmentProgress, loanProgress } from "./pots";
import { milestones } from "./projection";

const car = X.accounts.pretAuto;
const lineId = X.lines.pretAuto;
const split = X.lines.ordinateur;

function read(changes: Partial<ExampleWorld> = {}) {
  const state = stateFromWorld({ ...W, baselineExcludes: [], ...changes });
  const bundle = accountsBundle(state, { today: W.today });
  const input = monthInputFor(state, bundle.current);
  const rows = debtRows(bundle, input);
  return { rows, input, auto: rows.find((row) => row.id === car) };
}

function carLine(changes: Partial<Line>) {
  return W.lines.map((line) =>
    line.id === lineId ? { ...line, ...changes } : line,
  );
}

function override(month: string, amount: number): LineOverride {
  return {
    id: month === "2027-01" ? X.lines.pretAuto : X.lines.pretEtudiant,
    lineId,
    month: month as MonthKey,
    amount,
    createdAt: W.settings.createdAt,
    updatedAt: W.settings.updatedAt,
  };
}

describe("debtRows", () => {
  it("uses what is left in cents, with the current payment already counted for the car only", () => {
    const { rows, input, auto } = read();
    const account = input.accounts.find((a) => a.id === car);
    if (!account) throw new Error("Missing loan fixture");
    const progress = loanProgress(account, input, 324000, W.today);
    expect(rows.map((r) => r.id)).toEqual([
      car,
      X.accounts.pretEtudiant,
      split,
    ]);
    expect(auto).toMatchObject({
      kind: "loan",
      lineId,
      remaining: 324000,
      level: 1 - 324000 / (48 * 21600),
      payment: progress.payment,
      total: progress.total,
      made: progress.made,
      end: progress.projectedEnd,
      paidOff: false,
      discrepancy: false,
      trials: [
        { extra: 5000, payment: 26600, end: "2028-01", monthsEarlier: 2 },
        { extra: 10000, payment: 31600, end: "2027-11", monthsEarlier: 4 },
      ],
    });
    expect(rows[1]).toMatchObject({ remaining: 123500, end: "2027-12" });
    expect(rows.reduce((sum, row) => sum + row.remaining, 0)).toBe(507500);
  });

  it("does not read future transactions on the budget calendar", () => {
    const state = stateFromWorld(W);
    const bundle = accountsBundle(state, { today: W.today });
    const input = monthInputFor(state, bundle.current);
    const rows = vi.spyOn(month, "rowsOfMonth");
    try {
      debtRows(bundle, input);
      expect(rows.mock.calls.some(([m]) => m.month > input.month)).toBe(false);
    } finally {
      rows.mockRestore();
    }
  });

  it("agrees with À venir through a larger override and a skipped month, including for each trial", () => {
    const { auto, input } = read({
      overrides: [override("2027-01", 108000), override("2027-02", 0)],
    });
    const milestone = (payment: number) =>
      milestones(
        { ...input, lines: carLine({ amount: payment }) },
        input.month,
        24,
        W.today,
      ).find((m) => m.kind === "loanEnd" && m.accountId === car)?.month;
    expect(milestone(21600)).toBe("2027-12");
    expect(auto).toMatchObject({
      end: milestone(21600),
      planEnd: "2028-03",
      discrepancy: true,
    });
    expect(auto?.trials).toMatchObject([
      { end: milestone(26600), monthsEarlier: 1 },
      { end: milestone(31600), monthsEarlier: 3 },
    ]);
    expect(input.lines.find((l) => l.id === lineId)?.amount).toBe(21600);
  });

  it.each([
    ["2028-01", true],
    ["2028-02", false],
    ["2028-04", false],
    ["2028-05", true],
  ] as const)(
    "continues beyond the plan if needed and flags a difference above one month (%s)",
    (endMonth, discrepancy) => {
      const { auto } = read({
        lines: carLine({ endMonth: endMonth as MonthKey }),
      });
      expect(auto).toMatchObject({
        end: "2028-03",
        planEnd: endMonth,
        discrepancy,
      });
    },
  );

  it("does not paint an unknown share, but fills a paid loan until archived", () => {
    const lines = carLine({ startMonth: "2026-07" as MonthKey });
    expect(read({ lines }).auto).toMatchObject({ level: null, end: "2028-03" });
    const accounts = W.accounts.map((a) =>
      a.id === car ? { ...a, startingBalance: 21600 } : a,
    );
    expect(read({ lines, accounts }).auto).toMatchObject({
      remaining: 0,
      level: 1,
      paidOff: true,
      end: null,
      trials: [],
    });
    const archived = accounts.map((a) =>
      a.id === car ? { ...a, archivedAt: W.settings.createdAt } : a,
    );
    expect(read({ accounts: archived }).auto).toBeUndefined();
  });

  it("uses the actual number of payments left to decide when to offer a trial", () => {
    expect(
      read({ overrides: [override("2027-01", 324000)] }).auto,
    ).toMatchObject({
      end: "2027-01",
      trials: [],
    });
    expect(
      read({ lines: W.lines.filter((l) => l.id !== lineId) }).auto,
    ).toMatchObject({
      lineId: null,
      level: null,
      end: null,
      payment: null,
      trials: [],
    });
    expect(
      read({ lines: carLine({ frequency: "every2" }) }).auto?.trials,
    ).toEqual([]);
    expect(
      read({ lines: carLine({ archivedAt: W.settings.createdAt }) }).auto
        ?.trials,
    ).toEqual([]);
    expect(
      read({ lines: carLine({ endMonth: "2026-11" as MonthKey }) }).auto,
    ).toMatchObject({
      end: "2028-03",
      trials: [],
    });
  });

  it("uses a real final payment before extending a repayment line past the plan", () => {
    const lines = carLine({ endMonth: "2027-01" as MonthKey });
    const loan = lines.find((l) => l.id === lineId);
    if (!loan) throw new Error("Missing loan payment");
    lines.push({
      ...loan,
      id: X.tags.anniversaireLea,
      amount: 302400,
      frequency: "once",
      anchorMonth: "2028-07" as MonthKey,
      startMonth: "2028-07" as MonthKey,
      endMonth: "2028-07" as MonthKey,
    });
    const { input, auto } = read({ lines });
    const end = milestones(input, input.month, 24, W.today).find(
      (m) => m.kind === "loanEnd" && m.accountId === car,
    )?.month;
    expect(end).toBe("2028-07");
    expect(auto?.end).toBe(end);
  });

  it("counts the last occurrence in the month a line was archived, without extending it", () => {
    const lines = carLine({ archivedAt: "2026-12-10T12:00:00.000Z" });
    const { input, auto } = read({
      lines,
      accounts: W.accounts.map((a) =>
        a.id === car ? { ...a, startingBalance: 21600 } : a,
      ),
      transactions: W.transactions.filter(
        (t) => t.id !== X.transactions.pretAuto,
      ),
    });
    const end = milestones(input, input.month, 1, W.today).find(
      (m) => m.kind === "loanEnd" && m.accountId === car,
    )?.month;
    expect(end).toBe("2026-12");
    expect(auto).toMatchObject({ end, trials: [] });
    expect(read({ lines }).auto).toMatchObject({ end: null, trials: [] });
  });

  it("counts a payment still to come from an account's previous month inside today's milestone", () => {
    // At 10 December an account starting on the 12th is still in November.
    const accounts = W.accounts.map((a) => {
      if (a.id === X.accounts.compteCourant)
        return {
          ...a,
          monthStart: [{ fromMonth: "2026-07" as MonthKey, startDay: 12 }],
        };
      if (a.id === car) return { ...a, startingBalance: 21600 };
      return a;
    });
    const { input, auto } = read({
      accounts,
      transactions: W.transactions.filter(
        (t) => t.id !== X.transactions.pretAuto,
      ),
      closes: W.closes.filter((c) => c.month !== "2026-11"),
    });
    const milestone = milestones(input, input.month, 2, W.today).find(
      (m) => m.kind === "loanEnd" && m.accountId === car,
    );
    expect(milestone?.month).toBe("2026-12");
    expect(auto).toMatchObject({ end: milestone?.month, trials: [] });
  });

  it("keeps the uneven last split payment and only the line's own progress", () => {
    const lines = W.lines.map((l) =>
      l.id === split ? { ...l, instalmentTotal: 119999 } : l,
    );
    const { input, rows } = read({ lines });
    const line = lines.find((l) => l.id === split);
    if (!line) throw new Error("Missing split fixture");
    const progress = instalmentProgress(line, input);
    expect(progress.payments.at(-1)?.amount).toBe(29999);
    expect(rows.at(-1)).toMatchObject({
      id: split,
      kind: "instalment",
      lineId: split,
      remaining: 59999,
      level: progress.paid / (progress.paid + progress.toPay),
      end: progress.lastMonth,
      total: progress.count,
      made: progress.made,
      trials: [],
    });
    const archived = lines.map((l) =>
      l.id === split ? { ...l, archivedAt: W.settings.createdAt } : l,
    );
    expect(read({ lines: archived }).rows.some((row) => row.id === split)).toBe(
      false,
    );
  });
});
