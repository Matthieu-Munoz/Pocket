import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { planFor } from "../engine/schedule";
import { exampleIds, exampleWorld as world } from "../fixtures/example-world";
import { monthInputFor } from "./month-input";
import {
  planBoard,
  planGoal,
  planHistory,
  planPocket,
  previewPlan,
} from "./plan-board";
import { TestStore } from "./testing";

const today = "2026-12-10" as IsoDate;
const dec = "2026-12" as MonthKey;
const jan = "2027-01" as MonthKey;
const feb = "2027-02" as MonthKey;
const nov = "2026-11" as MonthKey;
const ids = exampleIds.lines;
const store = () => new TestStore(world, today);
const input = (s: TestStore, month = dec) => monthInputFor(s.state, month);
const row = (s: TestStore, id: Id, month = dec) => {
  const p = planFor(month, input(s, month)).find((p) => p.line.id === id);
  if (!p) throw new Error("Missing line");
  return p;
};
describe("Plan from the local budget", () => {
  it("ties every bar to the engine and shows the actual due month", () => {
    const s = store();
    const b = planBoard(input(s), today);
    expect(b.pocket.margin).toBe(55235);
    expect(b.sections.map((section) => section.total)).toEqual([
      258000, 118848, 51000, 32917,
    ]);
    expect(b.months).toHaveLength(13);
    expect(b.months.slice(0, 4).map((m) => m.margin)).toEqual([
      55235, 58235, 59735, 55236,
    ]);
    expect(b.pocket.slices.reduce((sum, v) => sum + v.ratio, 0)).toBeCloseTo(1);
    const bars = b.sections.flatMap((section) =>
      section.clusters.flatMap((c) => c.rows),
    );
    expect(bars.some((r) => r.line.id === ids.stockageEnLigne)).toBe(false);
    const cadeaux = bars.find((r) => r.line.id === ids.cadeaux);
    expect(cadeaux).toMatchObject({ amount: 15000, carried: 3000 });
    // D9: the carry hint is said from the cents, never as the shown string.
    expect(cadeaux?.hint).toMatch(/^dont 30.€ reportés$/);
    expect(cadeaux?.spoken).not.toMatch(/€/);
    expect(cadeaux?.spoken).toContain("30 euros");
    expect(
      b.changes.find((r) => r.line.id === ids.stockageEnLigne)?.month,
    ).toBe("2027-03");
    const july = planBoard(input(s, "2027-07" as MonthKey), today);
    expect(july.sections[1]?.total).toBe(118848);
    expect(
      july.sections[1]?.clusters
        .flatMap((c) => c.rows)
        .find((r) => r.line.id === ids.assuranceAuto),
    ).toMatchObject({ amount: 35000, outline: true, ratio: 0 });
  });
  it("shows frozen figures, and never offers to change a closed month", () => {
    const s = store();
    const b = planBoard(input(s, nov), today);
    expect(b.closed).toBe(true);
    expect(b.pocket.margin).toBe(58735);
    expect(b.cover).toEqual([]);
    expect(
      s.run({
        type: "line.patch",
        id: ids.loyer,
        body: { amount: 85000 },
        scope: { month: nov, only: true },
      }),
    ).toHaveProperty("error");
  });
  it("folds only three or more lines in a section over eight", () => {
    const s = store();
    for (let i = 0; i < 3; i++)
      s.ok({
        type: "line.create",
        body: {
          name: `Bill ${i}`,
          frequency: "monthly",
          amount: 1200,
          groupId: exampleIds.groups.logement,
          kind: "bill",
          dueDay: 5,
          startMonth: dec,
        },
      });
    const bill = planBoard(input(s), today).sections[1];
    expect(
      bill?.clusters.filter((c) => c.foldable).map((c) => c.group.id),
    ).toEqual([exampleIds.groups.logement]);
  });
  it("offers only unspent funds, and a marker even if the remaining room cannot cover the gap", () => {
    const s = store();
    s.ok({ type: "line.patch", id: ids.loyer, body: { amount: 142000 } });
    const b = planBoard(input(s), today);
    expect(b.short?.margin).toBe(-8765);
    expect(b.pocket.marker).toBeCloseTo(258000 / 266765);
    for (const r of b.cover) {
      expect(r.amount - r.carried).toBeGreaterThanOrEqual(8765);
      expect(r.line.frequency).toBe("monthly");
    }
    expect(b.cover.some((r) => r.line.id === ids.voyage)).toBe(false);
  });
  it("uses only complete months and waits for a gap strictly over five percent", () => {
    const future = "2027-06-10" as IsoDate;
    const s = new TestStore(world, future);
    const line = row(s, ids.carburant).line;
    for (const month of ["01", "02", "03", "04", "05", "06"]) {
      s.ok({
        type: "transaction.upsert",
        id: `00000000-0000-4000-8000-0000000000${month}` as Id,
        body: {
          type: "expense",
          amount: month === "06" ? 30000 : 10500,
          date: `2027-${month}-10` as IsoDate,
          lineId: line.id,
          accountId: exampleIds.accounts.compteCourant,
          description: "Essence",
        },
      });
    }
    const ledger = input(s);
    const history = planHistory(ledger, line, future, 10000);
    expect(history?.months.map((m) => m.spent)).toEqual(Array(5).fill(10500));
    expect(history?.suggestion).toBeNull();
    expect(planHistory(ledger, line, future, 9900)?.suggestion).toBe(10500);
    expect(
      planHistory(ledger, { ...line, rollover: true }, future, 9900)
        ?.suggestion,
    ).toBeNull();
  });
  it("matches the goal projected in Comptes and withholds suggestions on irregular spending", () => {
    const s = store();
    const goal = planGoal(input(s), row(s, ids.voyage).line, today, 20000);
    expect(goal?.suggestion).toBe(23000);
    expect(
      planHistory(input(s), row(s, ids.cadeaux).line, today, 1000)
        ?.suggestion ?? null,
    ).toBeNull();
    expect(
      planHistory(input(s), row(s, ids.loyer).line, today, 1000),
    ).toBeNull();
  });
});
describe("Scoped edits use the same amounts in the preview and in the store", () => {
  it.each([ids.courses, ids.carburant, ids.cadeaux])(
    "only this month for %s",
    (id) => {
      const s = store();
      const before = row(s, id);
      const next = row(s, id, jan);
      const amount = before.line.amount + 500;
      const preview = previewPlan(input(s), { ...before.line, amount }, true);
      s.ok({
        type: "line.patch",
        id,
        body: { amount },
        scope: { month: dec, only: true },
      });
      expect(row(s, id).line.amount).toBe(before.line.amount);
      expect(row(s, id, jan).planned).toBe(next.planned);
      expect(planPocket(input(s))).toEqual(preview.pocket);
      expect(row(s, id).planned + before.carried).toBe(preview.amount);
    },
  );
  it.each([ids.courses, ids.carburant])(
    "keeps earlier overrides, replaces the selected one and leaves later exceptions in place for %s",
    (id) => {
      const s = store();
      for (const month of [dec, jan, feb])
        s.ok({
          type: "lineOverride.put",
          lineId: id,
          month,
          body: { amount: 1500 },
        });
      const before = row(s, id).planned;
      const draft = { ...row(s, id, jan).line, amount: 5000 };
      const preview = previewPlan(input(s, jan), draft, false);
      s.ok({
        type: "line.patch",
        id,
        body: { amount: draft.amount },
        scope: { month: jan, only: false },
      });
      expect(row(s, id).planned).toBe(before);
      expect(row(s, id, jan).override).toBeNull();
      expect(row(s, id, feb).override).toBe(1500);
      expect(planPocket(input(s, jan))).toEqual(preview.pocket);
    },
  );
  it("keeps both earlier open months unchanged when the rate starts in February", () => {
    const s = store();
    const before = [dec, jan].map((m) => row(s, ids.courses, m).planned);
    s.ok({
      type: "line.patch",
      id: ids.courses,
      body: { amount: 4200 },
      scope: { month: feb, only: false },
    });
    expect([dec, jan].map((m) => row(s, ids.courses, m).planned)).toEqual(
      before,
    );
    expect(row(s, ids.courses, feb).planned).toBe(16800);
  });
});
