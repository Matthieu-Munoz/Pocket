// engine-schedule lane (Phase 1). "Proven by", roadmap §4 Phase 1.
import { describe, expect, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { Id, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import type { CalendarContext } from "./account-months";
import { addMonths, budgetMonthRange, type MonthStartRule } from "./calendar";
import {
  dueDate,
  instalmentSchedule,
  occursIn,
  planFor,
  plannedAmount,
  planSummary,
  weeklyBase,
} from "./schedule";

const DEC = "2026-12" as MonthKey;
const ctx = buildMonthInput(W, DEC);
/** Accounts with no month of their own: every line reads the budget's rules. */
const onBudget = (rules: MonthStartRule[]): CalendarContext => ({
  rules,
  accounts: W.accounts,
});

function fixtureLine(id: Id): Line {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return found;
}
const loyer = fixtureLine(X.lines.loyer);
const stockage = fixtureLine(X.lines.stockageEnLigne);

/** A valid monthly spending line by default. */
function line(
  overrides: Partial<Omit<Line, "anchorMonth" | "startMonth" | "endMonth">> & {
    anchorMonth?: string | null;
    startMonth?: string;
    endMonth?: string | null;
  },
): Line {
  return {
    id: "01939a00-0000-7000-8000-00000000ff01" as Id,
    groupId: X.groups.sorties,
    name: "Test",
    kind: "spending",
    amount: 5000,
    frequency: "monthly",
    weekDay: null,
    anchorMonth: null,
    dueDay: null,
    startMonth: "2026-07",
    endMonth: null,
    automatic: false,
    subscription: false,
    rollover: false,
    defaultAccountId: null,
    potId: null,
    paidFromPotId: null,
    loanAccountId: null,
    instalmentTotal: null,
    instalmentCount: null,
    sortOrder: 0,
    archivedAt: null,
    createdAt: "2026-07-05T19:00:00.000Z",
    updatedAt: "2026-07-05T19:00:00.000Z",
    ...overrides,
  } as Line;
}

let overrideSeq = 0;
function override(lineId: Id, month: string, amount: number): LineOverride {
  overrideSeq += 1;
  return {
    id: `01939a00-0000-7000-8000-${overrideSeq.toString(16).padStart(12, "e")}` as Id,
    lineId,
    month: month as MonthKey,
    amount,
    createdAt: "2026-12-08T10:00:00.000Z",
    updatedAt: "2026-12-08T10:00:00.000Z",
  };
}

describe("occursIn", () => {
  it("Stockage en ligne (yearly, anchored 2027-03) occurs only in March", () => {
    expect(occursIn(stockage, "2027-03" as MonthKey)).toBe(true);
    expect(occursIn(stockage, "2028-03" as MonthKey)).toBe(true);
    for (const m of [
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-04",
      "2027-06",
      "2028-02",
    ])
      expect(occursIn(stockage, m as MonthKey)).toBe(false);
  });

  it("an every-3 line anchored 2026-11 occurs in 2027-02, not in 2027-01", () => {
    const q = line({
      frequency: "every3",
      anchorMonth: "2026-11",
      startMonth: "2026-11",
    });
    expect(occursIn(q, "2026-11" as MonthKey)).toBe(true);
    expect(occursIn(q, "2027-02" as MonthKey)).toBe(true);
    expect(occursIn(q, "2027-01" as MonthKey)).toBe(false);
    expect(occursIn(q, "2026-08" as MonthKey)).toBe(false); // before the anchor
  });

  it("every 2 and every 6 months follow the anchor's phase", () => {
    const two = line({ frequency: "every2", anchorMonth: "2026-08" });
    expect(occursIn(two, "2026-10" as MonthKey)).toBe(true);
    expect(occursIn(two, "2026-11" as MonthKey)).toBe(false);
    const six = line({ frequency: "every6", anchorMonth: "2026-09" });
    expect(occursIn(six, "2027-03" as MonthKey)).toBe(true);
    expect(occursIn(six, "2027-09" as MonthKey)).toBe(true);
    expect(occursIn(six, "2027-06" as MonthKey)).toBe(false);
    // the anchor is after the start month: nothing before the anchor
    expect(occursIn(six, "2026-07" as MonthKey)).toBe(false);
    expect(occursIn(six, "2026-03" as MonthKey)).toBe(false);
  });

  it("a once line occurs only in its month", () => {
    const once = line({ frequency: "once", anchorMonth: "2027-04" });
    expect(occursIn(once, "2027-04" as MonthKey)).toBe(true);
    expect(occursIn(once, "2027-05" as MonthKey)).toBe(false);
    expect(occursIn(once, "2027-03" as MonthKey)).toBe(false);
  });

  it("monthly and weekly lines occur every month between start and end", () => {
    expect(occursIn(line({}), "2026-07" as MonthKey)).toBe(true);
    expect(occursIn(line({ frequency: "weekly" }), "2028-11" as MonthKey)).toBe(
      true,
    );
    expect(occursIn(line({ startMonth: "2027-01" }), DEC)).toBe(false);
    expect(occursIn(line({ endMonth: "2027-02" }), "2027-03" as MonthKey)).toBe(
      false,
    );
    expect(occursIn(line({ endMonth: "2027-02" }), "2027-02" as MonthKey)).toBe(
      true,
    );
  });

  it("the anchor defaults to the start month", () => {
    const l = line({
      frequency: "every2",
      anchorMonth: null,
      startMonth: "2026-07",
    });
    expect(occursIn(l, "2026-09" as MonthKey)).toBe(true);
    expect(occursIn(l, "2026-08" as MonthKey)).toBe(false);
  });

  it("reads the schedule only: an archived line still occurs", () => {
    expect(
      occursIn({ ...loyer, archivedAt: "2026-08-01T10:00:00.000Z" }, DEC),
    ).toBe(true);
  });
});

describe("instalmentSchedule", () => {
  it("is ceil(total ÷ count) each, the last payment takes the remainder", () => {
    expect(instalmentSchedule(89999, 4)).toEqual([22500, 22500, 22500, 22499]);
    expect(instalmentSchedule(120000, 4)).toEqual([30000, 30000, 30000, 30000]);
    expect(instalmentSchedule(100, 3)).toEqual([34, 34, 32]);
    expect(instalmentSchedule(5, 1)).toEqual([5]);
  });

  it("always adds up to the total", () => {
    for (const [total, count] of [
      [89999, 4],
      [100001, 7],
      [35000, 12],
      [12, 12],
    ] as const) {
      const payments = instalmentSchedule(total, count);
      expect(payments).toHaveLength(count);
      expect(payments.reduce((a, b) => a + b, 0)).toBe(total);
      for (const p of payments) expect(p).toBeGreaterThan(0);
    }
  });

  it("refuses a count below 1 or a payment of 0 or less", () => {
    expect(() => instalmentSchedule(100, 0)).toThrow(RangeError);
    expect(() => instalmentSchedule(100, 1.5)).toThrow(RangeError);
    expect(() => instalmentSchedule(2, 3)).toThrow(RangeError); // a payment would be 0 or negative
  });

  it("refuses when ceil(total ÷ count) × (count − 1) ≥ total (the last payment would be 0)", () => {
    // 9 in 4: 3 + 3 + 3 leaves 0 for the fourth.
    expect(() => instalmentSchedule(9, 4)).toThrow(RangeError);
    expect(() => instalmentSchedule(0, 1)).toThrow(RangeError);
    // Just above the edge: 10 in 4 is 3 + 3 + 3 + 1.
    expect(instalmentSchedule(10, 4)).toEqual([3, 3, 3, 1]);
    expect(instalmentSchedule(89999, 4)).toEqual([22500, 22500, 22500, 22499]);
  });
});

describe("dueDate", () => {
  const bill = (dueDay: number) => line({ kind: "bill", dueDay });

  it("is the due day in the calendar month the budget month starts in", () => {
    expect(dueDate(bill(5), DEC, onBudget(W.rules))).toBe("2026-12-05");
    expect(dueDate(bill(31), DEC, onBudget(W.rules))).toBe("2026-12-31");
    expect(dueDate(loyer, DEC, onBudget(W.rules))).toBe("2026-12-05");
    expect(
      dueDate(line({ kind: "income", dueDay: 5 }), DEC, onBudget(W.rules)),
    ).toBe("2026-12-05");
  });

  it("falls in the next calendar month when the due day is before the start day", () => {
    expect(dueDate(bill(1), DEC, onBudget(W.rules))).toBe("2027-01-01");
    expect(dueDate(bill(4), DEC, onBudget(W.rules))).toBe("2027-01-04");
  });

  it("falls on the month's last day when the due day is past its end", () => {
    expect(dueDate(bill(30), "2027-02" as MonthKey, onBudget(W.rules))).toBe(
      "2027-02-28",
    );
    expect(dueDate(bill(31), "2027-04" as MonthKey, onBudget(W.rules))).toBe(
      "2027-04-30",
    );
    expect(dueDate(bill(29), "2028-02" as MonthKey, onBudget(W.rules))).toBe(
      "2028-02-29",
    );
  });

  it("is null for spending lines", () => {
    expect(
      dueDate(line({ kind: "spending", dueDay: null }), DEC, onBudget(W.rules)),
    ).toBeNull();
  });

  it("start day 31 (28 in février): due day 30 in février falls on 2027-03-30", () => {
    const r31 = [{ fromMonth: "2026-07" as MonthKey, startDay: 31 }];
    // budget month 2027-02 runs 28 Feb → 30 Mar: the 30th is 30 March
    expect(dueDate(bill(30), "2027-02" as MonthKey, onBudget(r31))).toBe(
      "2027-03-30",
    );
    // budget month 2027-01 runs 31 Jan → 27 Feb, no 30th in it: its last day
    expect(dueDate(bill(30), "2027-01" as MonthKey, onBudget(r31))).toBe(
      "2027-02-27",
    );
    expect(dueDate(bill(31), "2027-02" as MonthKey, onBudget(r31))).toBe(
      "2027-02-28",
    );
  });

  it("always lies within the budget month", () => {
    const months: MonthKey[] = [];
    for (let m = "2026-07" as MonthKey; m <= "2028-06"; m = addMonths(m, 1))
      months.push(m);
    for (const startDay of [1, 5, 28, 31]) {
      const rules = [{ fromMonth: "2026-07" as MonthKey, startDay }];
      for (const month of months) {
        const range = budgetMonthRange(month, rules);
        for (let day = 1; day <= 31; day++) {
          const due = dueDate(bill(day), month, onBudget(rules));
          expect(due, `start ${startDay}, ${month}, day ${day}`).not.toBeNull();
          expect(
            (due as string) >= range.start && (due as string) <= range.end,
            `start ${startDay}, ${month}, day ${day}: ${due} not in ${range.start} → ${range.end}`,
          ).toBe(true);
        }
      }
    }
  });
});

describe("plannedAmount", () => {
  const courses = fixtureLine(X.lines.courses);
  const JAN = "2027-01" as MonthKey;

  it("a weekly line plans round(weekly × days ÷ 7)", () => {
    expect(plannedAmount(courses, DEC, ctx)).toBe(15500); // 3500 × 31 ÷ 7
    expect(
      plannedAmount(line({ frequency: "weekly", amount: 4000 }), DEC, ctx),
    ).toBe(17714); // 177,142…
    // février: 5 Feb → 4 Mar, 28 days (the month's own length, not the context's)
    expect(plannedAmount(courses, "2027-02" as MonthKey, ctx)).toBe(14000);
  });

  it("plans the line's amount in months it occurs in, 0 in the others", () => {
    expect(plannedAmount(loyer, DEC, ctx)).toBe(78000);
    expect(plannedAmount(stockage, "2027-03" as MonthKey, ctx)).toBe(2999);
    expect(plannedAmount(stockage, DEC, ctx)).toBe(0);
  });

  it("an override replaces the amount; 0 skips the month", () => {
    const skip = {
      ...ctx,
      overrides: [...ctx.overrides, override(loyer.id, JAN, 0)],
    };
    expect(plannedAmount(loyer, JAN, skip)).toBe(0);
    expect(plannedAmount(loyer, JAN, ctx)).toBe(78000);
    expect(plannedAmount(loyer, DEC, skip)).toBe(78000); // that month only
    const more = { ...ctx, overrides: [override(loyer.id, JAN, 80000)] };
    expect(plannedAmount(loyer, JAN, more)).toBe(80000);
  });

  it("an override on a weekly line is an extra, any sign, never below 0", () => {
    const extra = { ...ctx, overrides: [override(courses.id, DEC, 2000)] };
    expect(plannedAmount(courses, DEC, extra)).toBe(17500);
    const less = { ...ctx, overrides: [override(courses.id, DEC, -5500)] };
    expect(plannedAmount(courses, DEC, less)).toBe(10000);
    const tooMuch = { ...ctx, overrides: [override(courses.id, DEC, -20000)] };
    expect(plannedAmount(courses, DEC, tooMuch)).toBe(0);
  });

  it("an override on a month the line doesn't occur in plans nothing", () => {
    expect(
      plannedAmount(stockage, DEC, {
        ...ctx,
        overrides: [override(stockage.id, DEC, 1000)],
      }),
    ).toBe(0);
  });

  it("an archived line plans its archive month, nothing after", () => {
    // archived on 2026-12-20 (Paris): plans décembre, nothing from janvier
    const archived = { ...loyer, archivedAt: "2026-12-20T10:00:00.000Z" };
    expect(plannedAmount(archived, DEC, ctx)).toBe(78000);
    expect(plannedAmount(archived, JAN, ctx)).toBe(0);
    expect(plannedAmount(archived, "2027-06" as MonthKey, ctx)).toBe(0);
    // archived on 4 janvier 23:30 Paris (22:30 UTC) is still in budget month décembre
    expect(
      plannedAmount(
        { ...loyer, archivedAt: "2027-01-04T22:30:00.000Z" },
        JAN,
        ctx,
      ),
    ).toBe(0);
    // 5 janvier 00:30 Paris is budget month janvier
    expect(
      plannedAmount(
        { ...loyer, archivedAt: "2027-01-04T23:30:00.000Z" },
        JAN,
        ctx,
      ),
    ).toBe(78000);
  });
});

describe("negative overrides", () => {
  it("never plans below 0 on a line that isn't weekly", () => {
    const c = buildMonthInput(W, DEC);
    const loyer = W.lines.find((l) => l.id === X.lines.loyer);
    if (!loyer) throw new Error("no Loyer");
    expect(
      plannedAmount(loyer, DEC, {
        ...c,
        overrides: [override(loyer.id, DEC, -5000)],
      }),
    ).toBe(0);
  });
});

// Phase 4 plan, Task E3: the schedule plans an instalment's last payment at
// the remainder, with no override.
describe("plannedAmount: instalments (Phase 4, engine-pots)", () => {
  const months = ["2027-01", "2027-02", "2027-03", "2027-04"] as MonthKey[];
  const computer = line({
    kind: "bill",
    amount: 22500,
    dueDay: 8,
    startMonth: "2027-01",
    endMonth: "2027-04",
    instalmentTotal: 89999,
    instalmentCount: 4,
  });
  const plans = (l: Line, c = ctx) => months.map((m) => plannedAmount(l, m, c));

  it("899,99 € in 4 plans 225,00 € in janvier–mars and 224,99 € in avril", () => {
    expect(plans(computer)).toEqual([22500, 22500, 22500, 22499]);
  });

  it("an override on that last month still wins", () => {
    const c = { ...ctx, overrides: [override(computer.id, "2027-04", 20000)] };
    expect(plans(computer, c)).toEqual([22500, 22500, 22500, 20000]);
  });

  it("an even split plans the same amount every month (Ordinateur, 4 × 300 €)", () => {
    const ordinateur = fixtureLine(X.lines.ordinateur);
    expect(
      ["2026-11", "2026-12", "2027-01", "2027-02"].map((m) =>
        plannedAmount(ordinateur, m as MonthKey, ctx),
      ),
    ).toEqual([30000, 30000, 30000, 30000]);
    expect(plannedAmount(ordinateur, "2027-03" as MonthKey, ctx)).toBe(0);
  });

  it("the last month takes what the earlier months' plan leaves of the total (Chaque paiement)", () => {
    // 350 € as 50 + 100 + 100 + 100: amount 100 €, one override for janvier.
    const uneven = {
      ...computer,
      amount: 10000,
      instalmentTotal: 35000,
    };
    const c = { ...ctx, overrides: [override(computer.id, "2027-01", 5000)] };
    expect(plans(uneven, c)).toEqual([5000, 10000, 10000, 10000]);
  });

  it("a line without an instalment count plans its amount in its end month", () => {
    const plain = { ...computer, instalmentTotal: null, instalmentCount: null };
    expect(plans(plain)).toEqual([22500, 22500, 22500, 22500]);
  });
});

describe("dueDate in a start-day transition", () => {
  // start day 5 until février 2027, 1 from mars 2027: budget month février
  // runs 5 Feb → 28 Feb (24 days) and holds no 3rd, so the bill falls on its
  // last day; the months around it are normal.
  const rules = [
    { fromMonth: "2026-07" as MonthKey, startDay: 5 },
    { fromMonth: "2027-03" as MonthKey, startDay: 1 },
  ];
  const bill = line({ kind: "bill", dueDay: 3 });
  it("falls on the transition month's last day when it holds no such day", () => {
    expect(dueDate(bill, "2027-01" as MonthKey, onBudget(rules))).toBe(
      "2027-02-03",
    );
    expect(dueDate(bill, "2027-02" as MonthKey, onBudget(rules))).toBe(
      "2027-02-28",
    );
    expect(dueDate(bill, "2027-03" as MonthKey, onBudget(rules))).toBe(
      "2027-03-03",
    );
  });
});

describe("planFor", () => {
  const JAN = "2027-01" as MonthKey;
  const groupOrder = new Map(W.groups.map((g) => [g.id, g.sortOrder]));
  const inPlanOrder = (a: Line, b: Line) =>
    (groupOrder.get(a.groupId) ?? 0) - (groupOrder.get(b.groupId) ?? 0) ||
    a.sortOrder - b.sortOrder;
  const excluded = new Set<string>(W.baselineExcludes);
  const expectedDecemberOrder = W.lines
    .filter((l) => !excluded.has(l.id) && occursIn(l, DEC))
    .sort(inPlanOrder)
    .map((l) => l.name);
  const plan = planFor(DEC, ctx);

  it("lists décembre's lines in plan order: group order, then line order", () => {
    expect(plan.map((p) => p.line.name)).toEqual(expectedDecemberOrder);
    // Ordinateur absent (baselineExcludes); Stockage and Assurance auto don't occur
    expect(plan.map((p) => p.line.name)).toEqual([
      "Loyer",
      "Électricité",
      "Courses",
      "Carburant",
      "Téléphone",
      "Netflix",
      "Sorties",
      "Coiffeur",
      "Animaux",
      "Cadeaux",
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
      "Salaire",
      "Titres-restaurant",
      "Prêt auto",
      "Prêt étudiant",
    ]);
    for (const p of plan) expect(p.month).toBe(DEC);
  });

  it("sorts a group's lines by their order whatever order they come in", () => {
    // lines given group by group, each group's lines reversed
    const shuffled = [...ctx.lines].sort(
      (a, b) =>
        (groupOrder.get(a.groupId) ?? 0) - (groupOrder.get(b.groupId) ?? 0) ||
        b.sortOrder - a.sortOrder,
    );
    expect(
      planFor(DEC, { ...ctx, lines: shuffled }).map((p) => p.line.name),
    ).toEqual(expectedDecemberOrder);
  });

  it("orders groups by their sortOrder, not by where their lines come in the input", () => {
    const reversed = [...ctx.lines].reverse();
    expect(
      planFor(DEC, { ...ctx, lines: reversed }).map((p) => p.line.name),
    ).toEqual(expectedDecemberOrder);
    // moving the first group last moves its lines last
    const [first, ...rest] = [...ctx.groups].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    if (!first) throw new Error("no groups");
    const moved = [...rest, { ...first, sortOrder: 999 }];
    const names = planFor(DEC, { ...ctx, groups: moved }).map(
      (p) => p.line.groupId,
    );
    expect(names.at(-1)).toBe(first.id);
    expect(names[0]).not.toBe(first.id);
  });

  it("puts a line whose group is missing from ctx.groups last", () => {
    const orphan = line({ name: "Orpheline", groupId: X.groups.logement });
    const plan2 = planFor(DEC, {
      ...ctx,
      groups: ctx.groups.filter((g) => g.id !== X.groups.logement),
      lines: [orphan],
    });
    expect(plan2.map((p) => p.line.name)).toEqual(["Orpheline"]);
  });

  it("gives each line its planned amount, override, carry and due date", () => {
    expect(plan.find((p) => p.line.id === X.lines.courses)).toMatchObject({
      planned: 15500,
      override: null,
      carried: 0,
      dueDate: null,
    });
    expect(plan.find((p) => p.line.id === X.lines.cadeaux)).toMatchObject({
      planned: 12000,
      override: null,
      carried: 3000,
      dueDate: null,
    });
    expect(plan.find((p) => p.line.id === X.lines.loyer)).toMatchObject({
      planned: 78000,
      carried: 0,
      dueDate: "2026-12-05",
    });
    expect(plan.find((p) => p.line.id === X.lines.netflix)?.dueDate).toBe(
      "2026-12-15",
    );
  });

  it("counts only the line's rollover carry into this month", () => {
    const report = ctx.carried.find((c) => c.id === X.carried.reportCadeaux);
    if (!report) throw new Error("no Cadeaux carry");
    const carried = [
      ...ctx.carried,
      // into another month, and not a rollover: neither counts
      { ...report, id: X.carried.resteAout, intoMonth: JAN },
      { ...report, id: X.carried.resteAout, reason: "leftover" as const },
    ];
    const p = planFor(DEC, { ...ctx, carried }).find(
      (l) => l.line.id === X.lines.cadeaux,
    );
    expect(p?.carried).toBe(3000);
  });

  it("keeps a skipped month at 0, with its override", () => {
    const skip = { ...ctx, overrides: [override(loyer.id, DEC, 0)] };
    expect(
      planFor(DEC, skip).find((p) => p.line.id === X.lines.loyer),
    ).toMatchObject({ planned: 0, override: 0 });
    const extra = { ...ctx, overrides: [override(X.lines.courses, DEC, 2000)] };
    expect(
      planFor(DEC, extra).find((p) => p.line.id === X.lines.courses),
    ).toMatchObject({ planned: 17500, override: 2000 });
  });

  it("drops a line archived in an earlier budget month", () => {
    const lines = ctx.lines.map((l) =>
      l.id === X.lines.loyer
        ? { ...l, archivedAt: "2026-12-20T10:00:00.000Z" }
        : l,
    );
    const archived = { ...ctx, lines };
    const has = (month: MonthKey) =>
      planFor(month, archived).some((p) => p.line.id === X.lines.loyer);
    expect(has(DEC)).toBe(true);
    expect(has(JAN)).toBe(false);
  });

  it("is empty when there are no lines", () => {
    expect(planFor(DEC, { ...ctx, lines: [] })).toEqual([]);
  });
});

describe("planSummary", () => {
  it("décembre: income 2 580,00, expenses 2 027,65, margin 552,35", () => {
    // bills 1 188,48 + savings 329,17 + spending 480 + Cadeaux carry 30
    expect(planSummary(planFor(DEC, ctx))).toEqual({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
  });

  it("leaves out a bill paid from a pot (Assurance auto in juillet 2027)", () => {
    const JUL = "2027-07" as MonthKey;
    const plan = planFor(JUL, ctx);
    expect(plan.some((p) => p.line.id === X.lines.assuranceAuto)).toBe(true);
    // bills 1 188,48 + savings 129,17 (Voyage ended in juin) + spending 480
    expect(planSummary(plan)).toEqual({
      income: 258000,
      expenses: 179765,
      margin: 78235,
    });
  });

  it("is all zeros for an empty plan", () => {
    expect(planSummary([])).toEqual({ income: 0, expenses: 0, margin: 0 });
  });

  it("gives a negative margin when the plan exceeds income", () => {
    const noSalary = {
      ...ctx,
      overrides: [override(X.lines.salaire, DEC, 0)],
    };
    expect(planSummary(planFor(DEC, noSalary))).toEqual({
      income: 18000,
      expenses: 202765,
      margin: -184765,
    });
  });
});

// Owner round, Task S1.
describe("weeklyBase", () => {
  const R = [{ fromMonth: "2026-01" as MonthKey, startDay: 5 }];
  const décembre = budgetMonthRange(DEC, R);
  const courses = fixtureLine(X.lines.courses);
  const mercredis = { ...courses, weekDay: 3 };

  it("35 € on Wednesdays in décembre 2026 → 14000; on Mondays → 17500", () => {
    expect(weeklyBase({ amount: 3500, weekDay: 3 }, décembre)).toBe(14000);
    expect(weeklyBase({ amount: 3500, weekDay: 1 }, décembre)).toBe(17500);
  });

  it("a line built without the key has no day (15500), not a crash", () => {
    const { weekDay: _, ...noKey } = mercredis;
    expect(weeklyBase(noKey as unknown as typeof mercredis, décembre)).toBe(
      15500,
    );
  });

  it("no day: 35 € → 15500 and 40 € → 17714 in a 31-day month (days ÷ 7)", () => {
    expect(weeklyBase({ amount: 3500, weekDay: null }, décembre)).toBe(15500);
    expect(weeklyBase({ amount: 4000, weekDay: null }, décembre)).toBe(17714);
  });

  it("plannedAmount, Courses on Wednesdays: 14000 in 2026-12, 17500 in 2027-01; +2000 extra → 16000; −20000 → 0", () => {
    const rules = { ...ctx, rules: R };
    expect(plannedAmount(mercredis, DEC, rules)).toBe(14000);
    expect(plannedAmount(mercredis, "2027-01" as MonthKey, rules)).toBe(17500);
    const extra = { ...rules, overrides: [override(courses.id, DEC, 2000)] };
    expect(plannedAmount(mercredis, DEC, extra)).toBe(16000);
    const tooMuch = {
      ...rules,
      overrides: [override(courses.id, DEC, -20000)],
    };
    expect(plannedAmount(mercredis, DEC, tooMuch)).toBe(0);
  });

  it("plannedAmount, Courses on Wednesdays: 0 outside its start and end months", () => {
    const bounded = {
      ...mercredis,
      startMonth: "2026-12" as MonthKey,
      endMonth: "2027-01" as MonthKey,
    };
    expect(plannedAmount(bounded, "2026-11" as MonthKey, ctx)).toBe(0);
    expect(plannedAmount(bounded, DEC, ctx)).toBe(14000);
    expect(plannedAmount(bounded, "2027-01" as MonthKey, ctx)).toBe(17500);
    expect(plannedAmount(bounded, "2027-02" as MonthKey, ctx)).toBe(0);
  });

  it("the example world's Courses keeps no day: 15500, as before", () => {
    expect(courses.weekDay).toBeNull();
    expect(plannedAmount(courses, DEC, ctx)).toBe(15500);
  });
});
