// Ported from the service's move.test.ts: the engine's overrides written for
// the month, capped at the source's room, with what each line had before.
import { beforeEach, describe, expect, it } from "vitest";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  monthClosedMessage,
} from "../api/errors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { leftToSpend, lineProgress } from "../engine/month";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { monthInputFor } from "../views/month-input";
import { TestStore } from "../views/testing";

const L = X.lines;
const today = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const NOV = "2026-11" as MonthKey;

let s: TestStore;
beforeEach(() => {
  s = new TestStore(exampleWorld, today);
});

const move = (
  fromLineId: Id,
  toLineId: Id | null,
  amount: number,
  month: MonthKey = DEC,
) =>
  s.run({ type: "plan.move", body: { month, fromLineId, toLineId, amount } });
const ok = (
  fromLineId: Id,
  toLineId: Id | null,
  amount: number,
  month: MonthKey = DEC,
) => s.ok({ type: "plan.move", body: { month, fromLineId, toLineId, amount } });
const stored = () =>
  s
    .all("lineOverride")
    .map(({ lineId, month, amount }) => ({ lineId, month, amount }))
    .sort((a, b) =>
      a.lineId < b.lineId
        ? -1
        : a.lineId > b.lineId
          ? 1
          : a.month < b.month
            ? -1
            : 1,
    );
const figures = () => leftToSpend(monthInputFor(s.state, DEC), today);
const progress = (lineId: Id) =>
  lineProgress(monthInputFor(s.state, DEC), today).find(
    (l) => l.lineId === lineId,
  );

describe("plan.move", () => {
  it("20 € from Coiffeur to Sorties: the two overrides, nothing before, the overspend covered: 20 € more to spend", () => {
    const before = figures();
    const res = ok(L.coiffeur, L.sorties, 2000);
    expect(res.overrides).toEqual([
      expect.objectContaining({ lineId: L.coiffeur, month: DEC, amount: 500 }),
      expect.objectContaining({ lineId: L.sorties, month: DEC, amount: 8000 }),
    ]);
    expect(res.previous).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: null },
      { lineId: L.sorties, month: DEC, amount: null },
    ]);
    // Nothing more is available, but Sorties is no longer 20 € over.
    expect(figures()).toMatchObject({
      leftToSpend: before.leftToSpend,
      forecast: before.forecast + 2000,
    });
    expect(progress(L.sorties)).toMatchObject({ planned: 8000, over: 0 });
  });

  it("undo through lineOverride.put / .delete with previous puts back exactly what was there", () => {
    const initial = stored();
    ok(L.coiffeur, L.sorties, 2000);
    const first = stored();
    const second = ok(L.coiffeur, L.sorties, 300);
    const undo = (previous: typeof second.previous) => {
      for (const p of previous) {
        if (p.amount === null) {
          s.ok({
            type: "lineOverride.delete",
            lineId: p.lineId,
            month: p.month,
          });
        } else {
          s.ok({
            type: "lineOverride.put",
            lineId: p.lineId,
            month: p.month,
            body: { amount: p.amount },
          });
        }
      }
    };
    undo(second.previous);
    expect(stored()).toEqual(first);
    s = new TestStore(exampleWorld, today);
    const only = ok(L.coiffeur, L.sorties, 2000);
    undo(only.previous);
    expect(stored()).toEqual(initial);
  });

  it("again on top: the overrides are adjusted, not duplicated, and previous holds them", () => {
    const initial = stored().length;
    ok(L.coiffeur, L.sorties, 2000);
    const res = ok(L.coiffeur, L.sorties, 300);
    expect(res.overrides.map((o) => [o.lineId, o.amount])).toEqual([
      [L.coiffeur, 200],
      [L.sorties, 8300],
    ]);
    expect(res.previous).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: 500 },
      { lineId: L.sorties, month: DEC, amount: 8000 },
    ]);
    expect(stored()).toHaveLength(initial + 2);
  });

  it("into Courses (weekly): an extra for the month, the weekly amount untouched", () => {
    const res = ok(L.cadeaux, L.courses, 2000);
    expect(res.overrides.map((o) => [o.lineId, o.amount])).toEqual([
      [L.cadeaux, 10000],
      [L.courses, 2000],
    ]);
    expect(s.get("line", L.courses)?.amount).toBe(3500);
    expect(progress(L.courses)).toMatchObject({
      planned: 17500,
      week: { planned: 5500 },
    });
  });

  it("from a savings line with no target: only its override; what is available rises by it", () => {
    const before = figures();
    const res = ok(L.provision, null, 2917);
    expect(res.overrides).toEqual([
      expect.objectContaining({ lineId: L.provision, month: DEC, amount: 0 }),
    ]);
    expect(res.previous).toEqual([
      { lineId: L.provision, month: DEC, amount: null },
    ]);
    expect(figures().leftToSpend).toBe(before.leftToSpend + 2917);
  });

  it("a short month takes from a line with room: the forecast rises by the amount, and the undo gives it back exactly", () => {
    const initial = stored();
    const before = figures();
    const res = ok(L.cadeaux, null, 5215);
    expect(res.overrides).toEqual([
      expect.objectContaining({ lineId: L.cadeaux, month: DEC, amount: 6785 }),
    ]);
    expect(figures()).toMatchObject({
      leftToSpend: before.leftToSpend,
      forecast: before.forecast + 5215,
    });
    for (const p of res.previous) {
      expect(p).toEqual({ lineId: L.cadeaux, month: DEC, amount: null });
      s.ok({ type: "lineOverride.delete", lineId: p.lineId, month: p.month });
    }
    expect(stored()).toEqual(initial);
    expect(figures()).toEqual(before);
  });

  it("between two lines with room, nothing moves but the two plans", () => {
    const before = figures();
    ok(L.cadeaux, L.carburant, 2000);
    expect(figures()).toEqual(before);
    expect(progress(L.carburant)?.planned).toBe(10000);
  });

  it("a short month: a bill, an overspent line, or more than the room are refused; so is a closed month", () => {
    const initial = stored();
    for (const [from, amount] of [
      [L.electricite, 500],
      [L.sorties, 500],
      [L.cadeaux, 10501],
    ] as const) {
      expect(move(from, null, amount), from).toMatchObject({
        error: "invalid",
      });
    }
    expect(move(L.cadeaux, null, 500, NOV)).toMatchObject({
      error: "conflict",
    });
    expect(stored()).toEqual(initial);
  });

  it("above the source's room: 400, nothing written", () => {
    const initial = stored();
    expect(move(L.coiffeur, L.sorties, 2501)).toEqual({
      error: "invalid",
      message: ERROR_MESSAGES.invalid,
    });
    expect(stored()).toEqual(initial);
    ok(L.coiffeur, L.sorties, 2500);
  });

  it("a bill as source or target, or a line to itself: 400", () => {
    const initial = stored();
    for (const [from, to] of [
      [L.electricite, L.sorties],
      [L.sorties, L.sorties],
      [L.coiffeur, L.electricite],
    ] as const) {
      expect(move(from, to, 500), `${from} → ${to}`).toMatchObject({
        error: "invalid",
      });
    }
    expect(stored()).toEqual(initial);
  });

  it("an unknown line: 404", () => {
    expect(
      move(L.coiffeur, "0193a5b2-7c00-7000-8000-00000000dead" as Id, 500),
    ).toMatchObject({
      error: "not_found",
    });
  });

  it("a closed month refuses: 409 with the month's name", () => {
    expect(move(L.coiffeur, L.sorties, 500, NOV)).toEqual({
      error: "conflict",
      message: monthClosedMessage(NOV),
    });
  });

  it("a future month can move (a plan edit)", () => {
    const res = ok(L.coiffeur, L.sorties, 500, "2027-01" as MonthKey);
    expect(res.overrides.map((o) => o.month)).toEqual(["2027-01", "2027-01"]);
  });

  it("before setup's start day: 409 setupNotStarted", () => {
    for (const r of s.all("monthStartRule")) {
      s.apply([{ kind: "monthStartRule", id: r.id, data: null }]);
    }
    expect(move(L.coiffeur, L.sorties, 500)).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.setupNotStarted,
    });
  });
});
