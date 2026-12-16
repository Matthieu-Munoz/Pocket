import { describe, expect, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as ids } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { potPlan } from "./comptes-pot";
import {
  DEC,
  d,
  exampleInput,
  ID,
  JAN,
  m,
  startOn,
} from "./first-month.testkit";
import { potTargetPace } from "./pots";

const today = d("2026-12-10");
const input = buildMonthInput(exampleWorld, DEC);
const voyage = input.pots.find((p) => p.id === ids.pots.voyage);
const saving = input.lines.find((l) => l.id === ids.lines.voyage);
const paid = input.transactions.find(
  (t) => t.id === ids.transactions.virementVoyage,
);
const pending = input.pendingTransfers.find(
  (p) => p.fromPotId === ids.pots.voyage,
);
if (!voyage || !saving || !paid || !pending) throw new Error("Voyage fixture");

function fixed(month: MonthKey, amount: number): LineOverride {
  return {
    id: ids.lines.voyage,
    createdAt: "2026-12-10T12:00:00Z",
    updatedAt: "2026-12-10T12:00:00Z",
    lineId: ids.lines.voyage,
    month,
    amount,
  };
}

describe("potPlan", () => {
  it("uses the settled month and the real available amount, changing just one line in a preview", () => {
    const saved = JSON.stringify(input);
    const plan = potPlan(voyage, input, today);
    expect(plan.pace).toEqual(potTargetPace(voyage, input, today));
    expect(plan.available).toBe(162000);
    expect(plan.result).toEqual({
      kind: "projected",
      month: "2027-06",
      amount: 282000,
    });
    expect(plan.editor).toMatchObject({
      lineId: saving.id,
      firstMonth: JAN,
      amount: 20000,
      decrease: 19000,
      increase: 21000,
      aim: 23000,
      delta: 0,
    });
    const trial = potPlan(voyage, input, today, 23000);
    expect(trial.editor).toMatchObject({ delta: 3000, aim: null });
    expect(trial.result?.amount).toBe(300000);
    expect(trial.pace).toEqual(
      potTargetPace(
        voyage,
        {
          ...input,
          lines: input.lines.map((l) =>
            l === saving ? { ...l, amount: 23000 } : l,
          ),
        },
        today,
      ),
    );
    expect(JSON.stringify(input)).toBe(saved);
  });

  it("takes an unpaid occurrence due today, skipping it as soon as paid", () => {
    const due = d("2026-12-05");
    const unpaid = {
      ...input,
      transactions: input.transactions.filter((t) => t !== paid),
    };
    const pot = { ...voyage, balance: voyage.balance - paid.amount };
    expect(potPlan(pot, unpaid, due, 21000)).toMatchObject({
      editor: { firstMonth: DEC },
      result: { amount: 289000 },
    });
    expect(potPlan(voyage, input, due, 21000)).toMatchObject({
      editor: { firstMonth: JAN },
      result: { amount: 288000 },
    });
  });

  it.each([
    [20001, 20000, 21000],
    [2917, 2000, 3000],
    [1000, null, 2000],
    [999, null, 1000],
  ])("moves to the next tens from %i cents", (amount, decrease, increase) => {
    const lines = [{ ...saving, amount }];
    const plan = potPlan(voyage, { ...input, lines }, today);
    expect(plan.editor).toMatchObject({ amount, decrease, increase });
  });

  it("leaves a 0 override and a positive override fixed, respecting the line end and rounding up", () => {
    const world = {
      ...input,
      lines: [{ ...saving, endMonth: m("2027-05") }],
      overrides: [fixed(JAN, 0), fixed(m("2027-02"), 10001)],
    };
    // 1 620 + 100,01 + 3 adjustable payments of 427, not the pace's 6 months of 230.
    const plan = potPlan(voyage, world, today);
    expect(plan.editor).toMatchObject({ firstMonth: "2027-03", aim: 42700 });
    expect(potPlan(voyage, world, today, 42700).result?.amount).toBe(300101);
    expect(potPlan(voyage, world, today, 42600).result?.amount).toBe(299801);
  });

  it("rounds even a one-cent gap up to at least 10 euros", () => {
    const pot = {
      ...voyage,
      owedBack: 0,
      targetMonth: JAN,
      targetAmount: 180501,
    };
    const world = { ...input, lines: [{ ...saving, amount: 500 }] };
    expect(potPlan(pot, world, today).editor?.aim).toBe(1000);
  });

  it("cannot aim at a month already paid or fixed, even when later amounts can change", () => {
    const world = { ...input, overrides: [fixed(JAN, 19000)] };
    for (const targetMonth of [DEC, JAN]) {
      const plan = potPlan({ ...voyage, targetMonth }, world, today);
      expect(plan.editor).toMatchObject({ firstMonth: "2027-02", aim: null });
    }
    const lines = [{ ...saving, endMonth: JAN }];
    expect(potPlan(voyage, { ...world, lines }, today).editor).toBeNull();
  });

  it("skips a payment already in the opening and a line's months before it starts", () => {
    const world = exampleInput(
      DEC,
      startOn("2026-12-28", { passed: [ID.epargne] }),
    );
    const pot = world.pots[0];
    if (!pot) throw new Error("opening fixture");
    expect(potPlan(pot, world, d("2026-12-28")).editor?.firstMonth).toBe(JAN);
    const lines = [{ ...saving, startMonth: m("2027-03") }];
    expect(potPlan(voyage, { ...input, lines }, today).editor?.firstMonth).toBe(
      "2027-03",
    );
  });

  it("respects earlier open occurrences on an account whose month starts later", () => {
    const accounts = input.accounts.map((a) =>
      a.id === saving.defaultAccountId
        ? { ...a, monthStart: [{ fromMonth: DEC, startDay: 10 }] }
        : a,
    );
    const world = { ...input, accounts, transactions: [], closes: [] };
    const day = d("2027-01-07");
    const pot = { ...voyage, targetMonth: DEC };
    const plan = potPlan(pot, world, day);
    expect(plan.result).toEqual({
      kind: "projected",
      month: DEC,
      amount: 182000,
    });
    expect(plan.editor).toMatchObject({ firstMonth: DEC, aim: 138000 });
  });

  it("projects six months ahead without setting a goal date and takes a bill's date and amount from its line", () => {
    const noGoal = input.pots.find((p) => p.id === ids.pots.epargneGenerale);
    const provision = input.pots.find((p) => p.id === ids.pots.provision);
    if (!noGoal || !provision) throw new Error("pots fixture");
    expect(potPlan(noGoal, input, today)).toMatchObject({
      pace: { targetMonth: null },
      result: { kind: "projected", month: "2027-06", amount: 468000 },
      editor: { aim: null },
    });
    expect(
      potPlan(
        { ...provision, targetAmount: null, targetMonth: null },
        input,
        today,
      ),
    ).toMatchObject({
      pace: {
        fromBill: ids.lines.assuranceAuto,
        targetAmount: 35000,
        targetMonth: "2027-07",
      },
      result: { amount: 35004 },
      editor: { aim: null },
    });
  });

  it("reconstructs what was available at budget month end including held deposits and then outstanding repayments", () => {
    const pot = { ...voyage, targetMonth: DEC, balance: 350000, owedBack: 0 };
    // December runs through 4 January. Only the earlier transfer was already in the pot.
    const history = [
      ...input.transactions,
      { ...paid, date: d("2027-01-04"), amount: 5000 },
      { ...paid, date: d("2027-01-05"), amount: 170000 },
      { ...paid, beforePocket: true },
      { ...paid, deletedAt: "2026-12-06T08:00:00Z" },
    ];
    const world = {
      ...input,
      history,
      transactions: [],
      pendingTransfers: [{ ...pending, doneAt: "2027-01-04T23:15:00Z" }],
    };
    const plan = potPlan(pot, world, d("2027-01-15"), 23000);
    expect(plan.result).toEqual({ kind: "past", month: DEC, amount: 167000 });
    expect(plan.editor?.aim).toBeNull();
  });

  it("ignores archived and ended lines and leaves the decision to Plan for zero, several or nonmonthly lines", () => {
    const extra = { ...saving, id: ids.lines.epargneGenerale };
    const lines = [
      { ...extra, archivedAt: "2026-12-08T12:00:00Z" },
      { ...extra, id: ids.lines.provision, endMonth: m("2026-11") },
    ];
    expect(potPlan(voyage, { ...input, lines }, today).lines).toEqual([]);
    expect(
      potPlan(voyage, { ...input, lines: [...lines, saving] }, today).editor
        ?.lineId,
    ).toBe(saving.id);
    const cases: Line[][] = [
      [],
      [saving, extra],
      [{ ...saving, frequency: "every2" }],
    ];
    for (const options of cases) {
      const world = { ...input, lines: options };
      const plan = potPlan(voyage, world, today, 23000);
      expect(plan.lines).toEqual(options);
      expect(plan.editor).toBeNull();
      expect(plan.pace).toEqual(potTargetPace(voyage, world, today));
    }
  });
});
