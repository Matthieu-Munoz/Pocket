// Ported from the service's settings.test.ts (setStartDay) and
// start-day-guards.test.ts (Phase 6): the seed's start day changed on
// 10 décembre 2026 from 5 to 1.
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { budgetMonthRange } from "../engine/calendar";
import { exampleWorld } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { monthToClose } from "../ui/close";
import { rulesOf } from "../views/support";
import { TestStore } from "../views/testing";
import { ledgerCalendar } from "./late-changes";

const TODAY = "2026-12-10" as IsoDate;
const JUL = "2026-07" as MonthKey;

describe("settings.startDay", () => {
  it("during setup: replaces the only rule, from the budget month today falls in", () => {
    const s = new TestStore(null, TODAY);
    expect(s.ok({ type: "settings.startDay", body: { startDay: 5 } })).toEqual({
      rules: [{ fromMonth: "2026-12", startDay: 5 }],
    });
    // Today (10 décembre) falls in the month that started 15 novembre.
    expect(s.ok({ type: "settings.startDay", body: { startDay: 15 } })).toEqual(
      { rules: [{ fromMonth: "2026-11", startDay: 15 }] },
    );
    expect(rulesOf(s.state)).toEqual([{ fromMonth: "2026-11", startDay: 15 }]);
    // One record per rule, the natural-key id; the replaced rule is a tombstone.
    expect(s.all("monthStartRule").map((r) => r.id)).toEqual([
      idFor("monthStartRule", ["2026-11"]),
    ]);
    expect(
      s.state.record("monthStartRule", idFor("monthStartRule", ["2026-12"]))
        ?.deletedAt,
    ).not.toBeNull();
    // The settings singleton is written with the first rule.
    expect(s.all("settings")).toHaveLength(1);
  });

  it("after setup: takes effect from the month after next (changeStartDay)", () => {
    const s = new TestStore(null, TODAY);
    s.ok({ type: "settings.startDay", body: { startDay: 5 } });
    s.ok({ type: "setup.patch", body: { done: true } });
    const expected = [
      { fromMonth: "2026-12", startDay: 5 },
      { fromMonth: "2027-02", startDay: 1 },
    ];
    expect(
      s.ok({ type: "settings.startDay", body: { startDay: 1 } }).rules,
    ).toEqual(expected);
    expect(rulesOf(s.state)).toEqual(expected);
    // A second change replaces the pending one.
    expect(
      s.ok({ type: "settings.startDay", body: { startDay: 10 } }).rules,
    ).toEqual([
      { fromMonth: "2026-12", startDay: 5 },
      { fromMonth: "2027-02", startDay: 10 },
    ]);
  });

  it("during a transition month: the open month keeps its dates, the new rule waits a month more", () => {
    const s = new TestStore(null, "2026-02-10" as IsoDate);
    const stamps = {
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    s.put(
      "monthStartRule",
      {
        id: idFor("monthStartRule", ["2026-01"]),
        fromMonth: "2026-01",
        startDay: 5,
        ...stamps,
      },
      {
        id: idFor("monthStartRule", ["2026-03"]),
        fromMonth: "2026-03",
        startDay: 1,
        ...stamps,
      },
    );
    s.ok({ type: "setup.patch", body: { done: true } });
    const expected = [
      { fromMonth: "2026-01", startDay: 5 },
      { fromMonth: "2026-03", startDay: 1 },
      { fromMonth: "2026-04", startDay: 15 },
    ];
    expect(
      s.ok({ type: "settings.startDay", body: { startDay: 15 } }).rules,
    ).toEqual(expected);
  });

  it("a start day outside 1–31: 400 invalid", () => {
    const s = new TestStore(null, TODAY);
    expect(
      s.run({ type: "settings.startDay", body: { startDay: 0 } }),
    ).toMatchObject({ error: "invalid" });
  });
});

describe("the seed's start day changed to 1 on 10 décembre (start-day-guards)", () => {
  const range = (s: TestStore, m: string) =>
    budgetMonthRange(m as MonthKey, rulesOf(s.state));

  it("décembre keeps 5 déc. → 4 janv.; janvier 5 → 31 janv.; février from the 1st", () => {
    const s = new TestStore(exampleWorld, TODAY);
    expect(
      s.ok({ type: "settings.startDay", body: { startDay: 1 } }).rules,
    ).toEqual([
      { fromMonth: JUL, startDay: 5 },
      { fromMonth: "2027-02", startDay: 1 },
    ]);
    expect(range(s, "2026-12")).toMatchObject({
      start: "2026-12-05",
      end: "2027-01-04",
    });
    expect(range(s, "2027-01")).toMatchObject({
      start: "2027-01-05",
      end: "2027-01-31",
    });
    expect(range(s, "2027-02")).toMatchObject({
      start: "2027-02-01",
      end: "2027-02-28",
    });
  });

  it("the first rule and every month up to décembre keep their dates; the closes are untouched", () => {
    const s = new TestStore(exampleWorld, TODAY);
    const months = [
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ];
    const before = months.map((m) => range(s, m));
    const closes = s.all("monthClose");
    s.ok({ type: "settings.startDay", body: { startDay: 1 } });
    expect(rulesOf(s.state)[0]).toEqual({ fromMonth: JUL, startDay: 5 });
    expect(months.map((m) => range(s, m))).toEqual(before);
    expect(s.all("monthClose")).toEqual(closes);
  });

  it("monthToClose stays as it was (novembre reopened)", () => {
    const s = new TestStore(exampleWorld, TODAY);
    const inJanuary = "2027-01-10" as IsoDate;
    const open = () =>
      s
        .all("monthClose")
        .filter((c) => c.month !== "2026-11")
        .map((c) => ({ month: c.month, reopenedAt: null }));
    const before = monthToClose(open(), ledgerCalendar(s.state), inJanuary);
    expect(before).toBe("2026-11");
    s.ok({ type: "settings.startDay", body: { startDay: 1 } });
    expect(monthToClose(open(), ledgerCalendar(s.state), inJanuary)).toBe(
      before,
    );
  });

  it("a second change in the same month replaces the pending rule", () => {
    const s = new TestStore(exampleWorld, TODAY);
    s.ok({ type: "settings.startDay", body: { startDay: 1 } });
    s.at("2026-12-20" as IsoDate);
    expect(
      s.ok({ type: "settings.startDay", body: { startDay: 10 } }).rules,
    ).toEqual([
      { fromMonth: JUL, startDay: 5 },
      { fromMonth: "2027-02", startDay: 10 },
    ]);
    expect(range(s, "2027-01")).toMatchObject({
      start: "2027-01-05",
      end: "2027-02-09",
    });
  });

  it("changed back to 5 before it applies: only the first rule is left", () => {
    const s = new TestStore(exampleWorld, TODAY);
    s.ok({ type: "settings.startDay", body: { startDay: 1 } });
    expect(
      s.ok({ type: "settings.startDay", body: { startDay: 5 } }).rules,
    ).toEqual([{ fromMonth: JUL, startDay: 5 }]);
  });
});
