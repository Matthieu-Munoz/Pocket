// Rapports' screen model (D14, the lock in docs/design/prototypes/rapports).
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { ReportMonth } from "../engine/rapports";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { monthInputFor } from "./month-input";
import { planPocket } from "./plan-board";
import {
  euroAverage,
  inRapports,
  plannedHabits,
  prevoirCommands,
  prevoirDraft,
  prevoirSet,
  prevoirStep,
  rapportsBarLines,
  rapportsBundle,
  rapportsOverview,
  rapportsSince,
  rapportsSinceDay,
  rapportsView,
} from "./rapports";
import { TestStore } from "./testing";

const today = W.today as IsoDate;
const m = (k: string) => k as MonthKey;

/** A month with only what the view reads. */
function month(
  key: string,
  over: Partial<ReportMonth> & { status?: ReportMonth["status"] } = {},
): ReportMonth {
  const base = {
    month: m(key),
    status: "closed" as const,
    income: 258000,
    fixed: 120000,
    everyday: 50000,
    unplanned: 30000,
    savings: 30000,
    sentToPot: 0,
    planned: {
      income: 258000,
      fixed: 120000,
      everyday: 50000,
      savings: 30000,
      margin: 58000,
    },
    lines: [],
    purchases: [],
    lateUnplanned: 0,
    ...over,
  };
  const saved = base.savings + base.sentToPot;
  const spent = base.fixed + base.everyday + base.unplanned;
  return { ...base, saved, spent, kept: base.income - spent - saved };
}

describe("rapportsBundle", () => {
  it("reads the first month on, today's month last, and the next month's margin", () => {
    const s = new TestStore(W, today);
    const b = rapportsBundle(s.state, { today });
    if (!b) throw new Error("no bundle");
    expect(b.months[0]?.month).toBe("2026-07");
    expect(b.months.at(-1)).toMatchObject({
      month: "2026-12",
      status: "current",
    });
    expect(b.nextMonth.month).toBe("2027-01");
    expect(b.nextMonth.margin).toBe(58235);
    expect(rapportsOverview(s.state, { today })).toEqual({
      ...b,
      nextMonth: { month: "2027-01" },
    });
    expect(b.surprisesLine).toBeNull();
    const view = rapportsView(b.months, null);
    expect(view.closedCount).toBe(5);
    expect(view.span).toEqual({ from: "2026-07", to: "2026-11" });
    expect(view.columns).toHaveLength(6);
  });
});

describe("what a row leads to", () => {
  const twelve = Array.from({ length: 12 }, (_, i) =>
    month(i < 6 ? `2026-${String(i + 7).padStart(2, "0")}` : `2027-0${i - 5}`),
  );
  it("all months: from the first month shown, once older ones may exist (HZ-33)", () => {
    expect(rapportsSince(twelve)).toBe("2026-07");
    expect(rapportsSince(twelve.slice(1))).toBeNull();
    expect(rapportsSince([])).toBeNull();
    // The example world's months start on the 5th.
    const { state } = new TestStore(W, today);
    expect(rapportsSinceDay(state, twelve)).toBe("2026-07-05");
    expect(rapportsSinceDay(state, [])).toBeNull();
  });

  it("a month has a column for twelve months, today's among them (HZ-76)", () => {
    const now = m("2026-12");
    expect(inRapports(now, now)).toBe(true);
    expect(inRapports(m("2026-01"), now)).toBe(true);
    expect(inRapports(m("2025-12"), now)).toBe(false);
    expect(inRapports(m("2027-01"), now)).toBe(false);
  });

  it("a planned habit names its line (HZ-44)", () => {
    const s = new TestStore(W, today);
    const b = rapportsBundle(s.state, { today });
    if (!b) throw new Error("no bundle");
    const sorties = W.lines.find((l) => l.id === X.lines.sorties);
    expect(
      plannedHabits(s.state, b).get(sorties?.name.toLowerCase() ?? ""),
    ).toMatchObject({ lineId: X.lines.sorties });
  });
});

describe("rapportsView", () => {
  const months = [
    month("2026-07", { sentToPot: 14000 }),
    month("2026-08"),
    month("2026-09", { unplanned: 60000 }),
    month("2026-10", {
      purchases: [5, 4, 3, 2, 1].map((i) => ({
        transactionId: `t${i}` as Id,
        name: `P${i}`,
        date: "2026-10-10" as IsoDate,
        amount: i * 1000,
      })),
      lateUnplanned: 1200,
    }),
    month("2026-11", { status: "current" }),
  ];

  it("all months: the closed months' saving, a month on average in whole euros, its share of the income", () => {
    const v = rapportsView(months, null);
    expect(v.pocket).toEqual({
      kind: "all",
      saved: 4 * 30000 + 14000,
      perMonth: euroAverage([44000, 30000, 30000, 30000], 4),
      incomeShare: Math.round((134000 / (4 * 258000)) * 100),
    });
    expect(v.columns[0]).toEqual({
      month: "2026-07",
      status: "closed",
      saved: 30000,
      sent: 14000,
      ghost: 0,
    });
    expect(v.columns[4]?.ghost).toBe(0);
    expect(v.unplanned?.marginShare).toBe(
      Math.round(((30000 * 3 + 60000) / (58000 * 4)) * 100),
    );
    expect(v.monthUnplanned).toBeNull();
  });

  it("the bars' order is the usual one and never moves while a month is read", () => {
    const all = rapportsView(months, null).bars.map((b) => b.bar);
    expect(all).toEqual(["fixed", "everyday", "unplanned", "saved"]);
    expect(rapportsView(months, m("2026-09")).bars.map((b) => b.bar)).toEqual(
      all,
    );
  });

  it("a month read: to the cent, d'habitude when more than 10 % away", () => {
    const v = rapportsView(months, m("2026-09"));
    const off = v.bars.find((b) => b.bar === "unplanned");
    expect(off).toMatchObject({ amount: 60000, usual: 37500, far: true });
    expect(v.bars.find((b) => b.bar === "fixed")?.far).toBe(false);
    expect(v.pocket).toMatchObject({ kind: "closed", month: "2026-09" });
    // 20 € more than the income, which août's leftover covered.
    expect(v.foot.kept).toEqual({
      kind: "fromBefore",
      amount: 2000,
      from: "2026-08",
    });
    // With no month before that kept something: more than the income.
    expect(
      rapportsView([month("2026-09", { unplanned: 60000 })], m("2026-09")).foot
        .kept,
    ).toEqual({ kind: "over", amount: 2000 });
  });

  it("_Pas prévu en octobre_: the four largest, then the others together, and the late part", () => {
    const v = rapportsView(months, m("2026-10"));
    expect(v.monthUnplanned?.top.map((p) => p.amount)).toEqual([
      5000, 4000, 3000, 2000,
    ]);
    expect(v.monthUnplanned?.others).toEqual({ count: 1, amount: 1000 });
    expect(v.monthUnplanned?.late).toBe(1200);
    expect(v.foot.kept).toEqual({
      kind: "kept",
      amount: 28000,
      into: "2026-11",
    });
  });

  it("a late change past the next month: its own line, and no destination on the net", () => {
    const late = (amount: number, over = {}) =>
      rapportsView(
        [
          month("2026-09"),
          {
            ...month("2026-10", over),
            lateInto: [{ month: m("2026-12"), amount }],
          },
          month("2026-11"),
        ],
        m("2026-10"),
      ).foot;
    // 280 € kept, 1,02 € of it added to décembre.
    expect(late(102)).toMatchObject({
      kept: { kind: "kept", amount: 28000, into: null },
      late: [{ month: "2026-12", amount: 102 }],
    });
    // Nothing else kept: said once, by the line.
    expect(late(102, { sentToPot: 27898 }).kept).toBeNull();
    expect(late(-1200, { sentToPot: 29200 })).toMatchObject({
      kept: null,
      late: [{ month: "2026-12", amount: -1200 }],
    });
    // Over, with a month before that kept something: septembre isn't alone.
    expect(late(-1200, { sentToPot: 30000 }).kept).toEqual({
      kind: "over",
      amount: 2000,
    });
    // All the months: what is kept goes to the month after the last one.
    expect(
      rapportsView(
        [
          {
            ...month("2026-10"),
            lateInto: [{ month: m("2026-12"), amount: 102 }],
          },
          month("2026-11"),
        ],
        null,
      ).foot,
    ).toMatchObject({ kept: { into: "2026-12" }, late: [] });
  });

  it("the month in progress: not counted, its planned saving", () => {
    const v = rapportsView(months, m("2026-11"));
    expect(v.pocket).toMatchObject({
      kind: "open",
      status: "current",
      plannedSavings: 30000,
    });
    expect(v.foot).toMatchObject({ soFar: true, kept: null });
  });

  it("first month: no closed month and nothing to close", () => {
    expect(
      rapportsView([month("2026-12", { status: "current" })], null).firstMonth,
    ).toBe(true);
    expect(
      rapportsView(
        [
          month("2026-11", { status: "toClose" }),
          month("2026-12", { status: "current" }),
        ],
        null,
      ),
    ).toMatchObject({ firstMonth: false, toClose: "2026-11" });
  });
});

describe("rapportsBarLines", () => {
  it("each line with its months, its average and its plan when it differs", () => {
    const line = (real: number, planned: number) => ({
      lineId: "l1" as Id,
      kind: "spending" as const,
      bar: "everyday" as const,
      planned,
      real,
    });
    const months = [
      month("2026-09", { lines: [line(15500, 15500)] }),
      month("2026-10", { lines: [line(14130, 15000)] }),
    ];
    expect(rapportsBarLines(months, "everyday", null)).toEqual([
      {
        lineId: "l1",
        months: [
          { month: "2026-09", real: 15500, planned: 15500 },
          { month: "2026-10", real: 14130, planned: 15000 },
        ],
        amount: euroAverage([15500, 14130], 2),
        planned: euroAverage([15500, 15000], 2),
      },
    ]);
    expect(
      rapportsBarLines(months, "everyday", m("2026-09"))[0]?.planned,
    ).toBeNull();
  });
});

describe("Prévoir", () => {
  it("− and + by the step, held at one step and within the margin", () => {
    const d = prevoirDraft({ step: 1000 }, 44000, 58235);
    expect(d).toMatchObject({
      canLess: true,
      canMore: true,
      marginAfter: 14235,
    });
    expect(prevoirStep(d, "more").amount).toBe(45000);
    expect(
      prevoirStep(prevoirDraft({ step: 1000 }, 1000, 58235), "less").amount,
    ).toBe(1000);
    expect(prevoirDraft({ step: 1000 }, 58000, 58235).canMore).toBe(false);
  });

  it("Prévoir: a typed amount, to the cent, with the margin it leaves", () => {
    const d = prevoirDraft({ step: 1000 }, 44000, 58235, 5000);
    expect(prevoirSet(d, 43750)).toEqual({
      amount: 43750,
      step: 1000,
      canLess: true,
      canMore: true,
      marginBefore: 58235,
      marginAfter: 19485,
      replacing: 5000,
    });
    expect(prevoirStep(prevoirSet(d, 43750), "more").amount).toBe(44750);
    // Past the margin it is shown, not changed: the person typed it.
    expect(prevoirSet(d, 70000)).toMatchObject({
      amount: 70000,
      canMore: false,
      marginAfter: -6765,
    });
    expect(prevoirSet(d, 500).canLess).toBe(false);
    for (const bad of [0, -100, 12.5, Number.NaN])
      expect(prevoirSet(d, bad)).toEqual(d);
  });

  it("Achats ponctuels: a surprises line from the next month; undone, it goes", () => {
    const s = new TestStore(W, today);
    const b = rapportsBundle(s.state, { today });
    if (!b) throw new Error("no bundle");
    const id = "01939a00-0000-7000-8000-0000000007aa" as Id;
    const { write, undo } = prevoirCommands(b, {
      habit: { kind: "oneOff", name: null },
      name: "Achats ponctuels",
      amount: 44000,
      groupId: X.groups.courses,
      id,
    });
    s.ok(write as never);
    expect(s.get("line", id)).toMatchObject({
      name: "Achats ponctuels",
      amount: 44000,
      kind: "spending",
      frequency: "monthly",
      startMonth: "2027-01",
      catchesUnplanned: true,
    });
    s.ok(undo as never);
    expect(s.get("line", id)).toBeNull();
  });

  it.each(["2026-12", "2026-11"])(
    "restarts Imprévus ending in %s without filling a gap or changing earlier budgets on undo",
    (endMonth) => {
      const s = new TestStore(W, today);
      const id = s.ctx.newId();
      s.ok({
        type: "line.create",
        body: {
          id,
          groupId: X.groups.courses,
          name: "Imprévus",
          kind: "spending",
          amount: 4100,
          frequency: "monthly",
          startMonth: "2026-11",
          endMonth,
          catchesUnplanned: true,
        },
      });
      const b = rapportsBundle(s.state, { today });
      if (!b) throw new Error("Missing bundle");
      const { write, undo } = prevoirCommands(b, {
        habit: { kind: "oneOff", name: null },
        name: "Imprévus",
        amount: 6000,
        groupId: X.groups.courses,
        id: s.ctx.newId(),
      });
      const decemberMargin = () =>
        planPocket(monthInputFor(s.state, m("2026-12"))).margin;
      const december = decemberMargin();
      expect(b.nextMonth.margin).toBe(58235);
      s.ok(write as never);
      expect(rapportsBundle(s.state, { today })?.nextMonth.margin).toBe(52235);
      expect(decemberMargin()).toBe(december);
      s.ok(undo as never);
      expect(decemberMargin()).toBe(december);
      expect(s.get("line", id)?.endMonth).toBe(endMonth);
      expect(rapportsBundle(s.state, { today })?.nextMonth.margin).toBe(58235);
      expect(
        s.state.all("lineOverride").filter((o) => o.lineId === id),
      ).toEqual([]);
    },
  );

  it("with a surprises line already: its amount changes from the next month, and back", () => {
    const s = new TestStore(W, today);
    const id = "01939a00-0000-7000-8000-0000000007ab" as Id;
    s.ok({
      type: "line.create",
      body: {
        id,
        groupId: X.groups.courses,
        name: "Achats ponctuels",
        kind: "spending",
        amount: 30000,
        frequency: "monthly",
        startMonth: "2026-12",
        catchesUnplanned: true,
      },
    });
    const b = rapportsBundle(s.state, { today });
    if (!b) throw new Error("no bundle");
    expect(b.surprisesLine).toEqual({ id, amount: 30000 });
    const { write, undo } = prevoirCommands(b, {
      habit: { kind: "oneOff", name: null },
      name: "Achats ponctuels",
      amount: 44000,
      groupId: X.groups.courses,
      id: "01939a00-0000-7000-8000-0000000007ac" as Id,
    });
    expect(write).toMatchObject({
      type: "line.patch",
      id,
      body: { amount: 44000 },
    });
    s.ok(write as never);
    expect(s.get("line", id)?.amount).toBe(44000);
    s.ok(undo as never);
    expect(s.get("line", id)?.amount).toBe(30000);
    expect(s.state.all("lineOverride").filter((o) => o.lineId === id)).toEqual(
      [],
    );
    const draft = prevoirDraft({ step: 1000 }, 44000, 28235, 30000);
    expect(draft).toMatchObject({
      marginBefore: 28235,
      marginAfter: 14235,
      canMore: true,
    });
    expect(prevoirStep(draft, "more").marginAfter).toBe(13235);
  });

  it("uses the actual next-month exception and restores it on undo", () => {
    const s = new TestStore(W, today);
    const id = "01939a00-0000-7000-8000-0000000007ab" as Id;
    const next = m("2027-01");
    s.ok({
      type: "line.create",
      body: {
        id,
        groupId: X.groups.courses,
        name: "Imprévus",
        kind: "spending",
        amount: 30000,
        frequency: "monthly",
        startMonth: m("2026-12"),
        catchesUnplanned: true,
      },
    });
    s.ok({
      type: "lineOverride.put",
      lineId: id,
      month: next,
      body: { amount: 6000 },
    });
    const b = rapportsBundle(s.state, { today });
    if (!b) throw new Error("Missing bundle");
    const { write, undo } = prevoirCommands(b, {
      habit: { kind: "oneOff", name: null },
      name: "Imprévus",
      amount: 44000,
      groupId: X.groups.courses,
      id,
    });
    s.ok(write as never);
    s.ok(undo as never);
    expect(
      s.state
        .all("lineOverride")
        .find((o) => o.lineId === id && o.month === next)?.amount,
    ).toBe(6000);
    expect(b.nextMonth.margin).toBe(52235);
    expect(b.surprisesLine?.override).toBe(6000);
    expect(rapportsBundle(s.state, { today })?.nextMonth.margin).toBe(52235);
  });

  it("a habit: an ordinary spending line named after it", () => {
    const b = {
      nextMonth: { month: m("2027-01"), margin: 58235 },
      surprisesLine: null,
    };
    const { write } = prevoirCommands(b, {
      habit: { kind: "recurring", name: "Pharmacie" },
      name: "ignored",
      amount: 2500,
      groupId: X.groups.courses,
      id: "x" as Id,
    });
    expect(write).toMatchObject({
      type: "line.create",
      body: { name: "Pharmacie", amount: 2500 },
    });
    expect((write as { body: object }).body).not.toHaveProperty(
      "catchesUnplanned",
    );
  });
});
