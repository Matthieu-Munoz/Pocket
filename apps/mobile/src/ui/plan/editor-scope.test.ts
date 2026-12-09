import type { Cents, Id, Line, LineOverride, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  amountScopeDefault,
  dropsOverrides,
  lineOverridesOf,
  overrideAmountLabel,
  overrideDefaultMonth,
  scopedSave,
} from "./editor-scope";
import { emptyLineForm, type LineForm } from "./line-form";

const m = (key: string) => key as MonthKey;
const G = "00000000-0000-4000-8000-0000000000g1" as Id;
const base: LineForm = {
  ...emptyLineForm({ groupId: G, kind: "bill", startMonth: m("2026-12") }),
  name: "Loyer",
  amount: 78000 as Cents,
  dueDay: "5",
};

describe("amountScopeDefault (patterns § Editing plan amounts from a month)", () => {
  it("the current month: all months", () => {
    expect(
      amountScopeDefault({
        frequency: "monthly",
        month: m("2026-12"),
        current: m("2026-12"),
        closed: false,
      }),
    ).toBe("all");
  });

  it("another month: this month only", () => {
    expect(
      amountScopeDefault({
        frequency: "monthly",
        month: m("2027-02"),
        current: m("2026-12"),
        closed: false,
      }),
    ).toBe("month");
    expect(
      amountScopeDefault({
        frequency: "yearly",
        month: m("2026-11"),
        current: m("2026-12"),
        closed: false,
      }),
    ).toBe("month");
  });

  it("a closed month offers neither", () => {
    expect(
      amountScopeDefault({
        frequency: "monthly",
        month: m("2026-11"),
        current: m("2026-12"),
        closed: true,
      }),
    ).toBeNull();
  });

  it("a weekly line has no scope: its month change is an extra (Changer pour un mois)", () => {
    expect(
      amountScopeDefault({
        frequency: "weekly",
        month: m("2027-01"),
        current: m("2026-12"),
        closed: false,
      }),
    ).toBeNull();
  });
});

describe("scopedSave", () => {
  it("all months: the line takes every change", () => {
    const now = { ...base, amount: 80000 as Cents, name: "Loyer T3" };
    const save = scopedSave(base, now, "all", m("2027-01"));
    expect(save.body.amount).toBe(80000);
    expect(save.body.name).toBe("Loyer T3");
    expect(save.patchLine).toBe(true);
    expect(save.override).toBeNull();
  });

  it("this month only: an override for the month, the line keeps its amount", () => {
    const now = { ...base, amount: 82000 as Cents };
    const save = scopedSave(base, now, "month", m("2027-07"));
    expect(save.override).toEqual({ month: m("2027-07"), amount: 82000 });
    expect(save.body.amount).toBe(78000);
    // Nothing else changed: the line isn't written.
    expect(save.patchLine).toBe(false);
  });

  it("this month only with other changes: both", () => {
    const now = { ...base, amount: 82000 as Cents, dueDay: "6" };
    const save = scopedSave(base, now, "month", m("2027-07"));
    expect(save.override).toEqual({ month: m("2027-07"), amount: 82000 });
    expect(save.body).toMatchObject({ amount: 78000, dueDay: 6 });
    expect(save.patchLine).toBe(true);
  });

  it("this month only, amount unchanged: no override", () => {
    const now = { ...base, name: "Loyer T3" };
    const save = scopedSave(base, now, "month", m("2027-07"));
    expect(save.override).toBeNull();
    expect(save.patchLine).toBe(true);
  });

  it("no scope (new line, weekly, closed month): the line as typed", () => {
    const now = { ...base, amount: 82000 as Cents };
    const save = scopedSave(base, now, null, m("2027-07"));
    expect(save.override).toBeNull();
    expect(save.body.amount).toBe(82000);
  });
});

describe("dropsOverrides (switching to or from weekly drops them)", () => {
  const spending = { ...base, kind: "spending" as const, dueDay: "" };
  it("to weekly", () => {
    expect(dropsOverrides(spending, { ...spending, frequency: "weekly" })).toBe(
      true,
    );
  });
  it("from weekly", () => {
    const weekly = { ...spending, frequency: "weekly" as const };
    expect(dropsOverrides(weekly, { ...weekly, frequency: "monthly" })).toBe(
      true,
    );
  });
  it("between other frequencies, or weekly kept", () => {
    expect(dropsOverrides(base, { ...base, frequency: "yearly" })).toBe(false);
    const weekly = { ...spending, frequency: "weekly" as const };
    expect(dropsOverrides(weekly, { ...weekly, amount: 4000 as Cents })).toBe(
      false,
    );
  });
});

describe("overrides of a line", () => {
  const line = { id: "l1" as Id } as Line;
  const o = (lineId: string, month: string, amount: number): LineOverride =>
    ({
      id: `${lineId}-${month}` as Id,
      lineId: lineId as Id,
      month: month as MonthKey,
      amount: amount as Cents,
    }) as LineOverride;

  it("lists the line's overrides, oldest first", () => {
    const list = lineOverridesOf(line.id, [
      o("l1", m("2027-07"), 82000),
      o("l2", m("2027-01"), 1),
      o("l1", m("2026-12"), 0),
    ]);
    expect(list.map((x) => x.month)).toEqual([m("2026-12"), m("2027-07")]);
  });

  it("_Changer pour un mois_ opens on the month shown, the current one for a past month", () => {
    expect(overrideDefaultMonth(m("2027-02"), m("2026-12"))).toBe(m("2027-02"));
    expect(overrideDefaultMonth(m("2026-10"), m("2026-12"))).toBe(m("2026-12"));
  });

  it("labels the field _Montant différent pour [mois]_", () => {
    expect(overrideAmountLabel(m("2027-07"), m("2026-12"))).toBe(
      "Montant différent pour juillet 2027",
    );
    expect(overrideAmountLabel(m("2026-12"), m("2026-12"))).toBe(
      "Montant différent pour décembre",
    );
  });
});
