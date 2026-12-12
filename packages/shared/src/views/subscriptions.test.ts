// Ported from the service's subscriptions.test.ts, over the local state.
import { describe, expect, it } from "vitest";
import { subscriptionsResponseSchema } from "../api/months";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { subscriptionsOf } from "./services";
import { subscriptionsBundle } from "./subscriptions";
import { TestStore } from "./testing";

const L = X.lines;
const today = "2026-12-10" as IsoDate;
const line = (s: TestStore, id: string) => {
  const row = s.state.get("line", id as never);
  if (!row) throw new Error(id);
  return row;
};

describe("subscriptionsOf (listSubscriptions)", () => {
  it("the example's three lines and their totals", () => {
    const res = subscriptionsOf(new TestStore(W, today).state, today);
    if (!res) throw new Error("none");
    expect(subscriptionsResponseSchema.parse(res)).toEqual(res);
    expect(res.lines.map((l) => l.id).sort()).toEqual(
      [L.telephone, L.netflix, L.stockageEnLigne].sort(),
    );
    expect(res.monthly).toBe(3198);
    expect(res.yearly).toBe(38375);
  });

  it("overrides don't change the totals", () => {
    const s = new TestStore(W, today);
    s.ok({
      type: "lineOverride.put",
      lineId: L.netflix,
      month: "2026-12" as MonthKey,
      body: { amount: 1599 },
    });
    expect(subscriptionsOf(s.state, today)?.yearly).toBe(38375);
  });

  it("archived and ended lines are left out", () => {
    const s = new TestStore(W, today);
    s.put("line", {
      ...line(s, L.netflix),
      archivedAt: "2026-12-01T10:00:00.000Z",
    });
    s.put("line", { ...line(s, L.telephone), endMonth: "2026-11" as MonthKey });
    const res = subscriptionsOf(s.state, today);
    expect(res?.lines.map((l) => l.id)).toEqual([L.stockageEnLigne]);
    expect(res?.yearly).toBe(38375 - 12 * 1349 - 12 * 1599);
  });

  it("before setup's start day: nothing to list", () => {
    const s = new TestStore(null, today);
    expect(subscriptionsOf(s.state, today)).toBeNull();
    expect(subscriptionsBundle(s.state, { today })).toEqual({ kind: "none" });
  });
});
