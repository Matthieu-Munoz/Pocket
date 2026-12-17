// Ported from the service's subscriptions.test.ts, over the local state.
import { describe, expect, it } from "vitest";
import { subscriptionsResponseSchema } from "../api/months";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { subscriptionRows, subscriptionsNote } from "../ui/subscriptions";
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

// The voucher card goes from the budget's 5th to the 2nd in janvier, so
// décembre has no 3rd left: Netflix, due on the 3rd until décembre, is paid
// once more on 3 January (plan, Task M1b).
describe("a subscription whose last payment moved past its end month", () => {
  const JAN = "2027-01" as MonthKey;
  const inJanuary = "2027-01-06" as IsoDate;
  const world = (startDay: number | null) => {
    const own = ownMonthWorld(startDay, JAN);
    return {
      ...own,
      lines: own.lines.map((l) =>
        l.id === L.netflix
          ? {
              ...l,
              defaultAccountId: X.accounts.carteTitresRestaurant,
              dueDay: 3,
              endMonth: "2026-12" as MonthKey,
            }
          : l,
      ),
    };
  };
  const page = (startDay: number | null, on: IsoDate) => {
    const { state } = new TestStore(world(startDay), on);
    const bundle = subscriptionsBundle(state, { today: on });
    if (bundle.kind !== "list") throw new Error("none");
    const { month, response, calendar, overrides } = bundle;
    const ctx = { ...calendar, current: month, overrides };
    return {
      response,
      rows: subscriptionRows(response.lines, month, ctx),
      note: subscriptionsNote(response.lines, month, ctx),
    };
  };
  const ids = (rows: { lineId: string }[]) => rows.map((r) => r.lineId).sort();

  it("the response and the rows both list it, as the total counts it", () => {
    const { response, rows, note } = page(2, inJanuary);
    const all = [L.telephone, L.netflix, L.stockageEnLigne].sort();
    expect(response.yearly).toBe(12 * 1599 + 2999 + 1349);
    expect(response.lines.map((l) => l.id).sort()).toEqual(all);
    expect(ids(rows)).toEqual(all);
    // Its end, on the row and in the note, is the month it is last paid in.
    expect(rows.find((r) => r.lineId === L.netflix)?.summary).toContain(
      "jusqu’à janvier",
    );
    expect(note?.withEnds).toBe(
      "Calculé sur les 12 prochains mois (Netflix jusqu’à janvier)",
    );
  });

  it("from février it is ended in both", () => {
    const { response, rows } = page(2, "2027-02-06" as IsoDate);
    expect(response.yearly).toBe(12 * 1599 + 2999);
    expect(response.lines.map((l) => l.id)).not.toContain(L.netflix);
    expect(ids(rows)).not.toContain(L.netflix);
  });

  it("with no account setting it ended with décembre", () => {
    const { response, rows } = page(null, inJanuary);
    expect(response.lines.map((l) => l.id)).not.toContain(L.netflix);
    expect(ids(rows)).not.toContain(L.netflix);
  });
});

it("sorts the next payments by actual date, skipping a zero and using the next override", () => {
  const s = new TestStore(W, today);
  for (const [month, amount] of [
    ["2026-12", 0],
    ["2027-01", 1900],
  ] as const)
    s.ok({
      type: "lineOverride.put",
      lineId: L.telephone,
      month: month as MonthKey,
      body: { amount },
    });
  const b = subscriptionsBundle(s.state, { today });
  if (b.kind !== "list") throw new Error("none");
  const rows = subscriptionRows(b.response.lines, b.month, {
    ...b.calendar,
    current: b.month,
    today,
    overrides: b.paymentOverrides ?? b.overrides,
  });
  expect(rows.map((r) => [r.lineId, r.next])).toEqual([
    [L.netflix, { date: "2026-12-15", amount: 1349 }],
    [L.telephone, { date: "2027-01-12", amount: 1900 }],
    [
      L.stockageEnLigne,
      { date: expect.stringMatching(/^2027-03/), amount: 2999 },
    ],
  ]);
});
