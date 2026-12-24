// Plan's data path on the local store (what /plan renders), on the example
// world with today pinned to 10 December 2026: the receipt, an open month's
// rollover line carrying what the last close sent on (plan.md § Data; spec
// 02-concepts § Rollover), a closed month from its snapshot, and the line
// the URL selects.
import type { IsoDate, MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { planScreenData } from "./plan-data";

const L = exampleIds.lines;
const G = exampleIds.groups;
const state = stateFromWorld(exampleWorld);
const today = "2026-12-10" as IsoDate;
const read = (params: Parameters<typeof planScreenData>[1]["params"] = {}) =>
  planScreenData(state, { today, params });

describe("planScreenData", () => {
  it("opens on the budget month with the receipt 2 580 / 2 027,65 / 552,35 €", () => {
    const data = read();
    expect(data.month).toBe("2026-12");
    expect(data.current).toBe("2026-12");
    expect(data.view.summary).toEqual({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
    expect(data.setupStep).toBeNull();
    expect(data.selection).toBeNull();
  });

  it("an open month's rollover line carries novembre's 30 € (décembre)", () => {
    const { view } = read({ month: "2026-12" });
    const group = view.groups.find((g) => g.group.id === G.cadeaux);
    const row = group?.rows.find((r) => r.line.id === L.cadeaux);
    expect(row).toMatchObject({ amount: 15000, carried: 3000 });
    expect(group?.total).toBe(15000);
  });

  it("a month nothing was carried into plans the line alone (janvier)", () => {
    const { view, month } = read({ month: "2027-01" });
    expect(month).toBe("2027-01");
    const row = view.groups
      .flatMap((g) => g.rows)
      .find((r) => r.line.id === L.cadeaux);
    expect(row).toMatchObject({ amount: 12000, carried: 0 });
  });

  it("a closed month is marked closed, a bad month param falls back to today's", () => {
    const data = read({ month: "2026-11" });
    expect(data.closedMonths).toContain("2026-11" as MonthKey);
    expect(read({ month: "nope" }).month).toBe("2026-12");
  });

  it("selects the URL's line with its operations, or a new line in a group", () => {
    const data = read({ line: L.courses });
    expect(data.selection).toMatchObject({
      kind: "line",
      line: { id: L.courses },
    });
    if (data.selection?.kind !== "line") throw new Error("no line");
    expect(data.selection.transactionCount).toBeGreaterThan(0);
    expect(read({ line: "new", group: G.cadeaux }).selection).toEqual({
      kind: "new",
      groupId: G.cadeaux,
    });
    expect(read({ line: "not-an-id" }).selection).toBeNull();
  });

  it("Dupliquer: a new line that starts from another", () => {
    const { selection } = read({
      line: "new",
      group: G.cadeaux,
      from: L.courses,
    });
    expect(selection).toMatchObject({
      kind: "new",
      groupId: G.cadeaux,
      from: { id: L.courses },
    });
    expect(read({ line: "new", from: "gone" }).selection).not.toHaveProperty(
      "from",
    );
  });

  it("keeps a closed month's pocket while editing from the current month", () => {
    const past = read({ month: "2026-11", line: L.cadeaux });
    expect(past.board.closed).toBe(true);
    expect(past.board.pocket.margin).toBe(58735);
    expect(past.input.month).toBe("2026-12");
    const future = read({ month: "2027-07", line: L.cadeaux });
    expect(future.input.month).toBe("2027-07");
    expect(future.board.months).toHaveLength(13);
    expect(future.board.months[0]?.month).toBe("2026-12");
  });

  it("keeps the explicit kind selected in Ligne, when adding a line", () => {
    expect(read({ line: "new", kind: "savings" }).newKind).toBe("savings");
    expect(read({ line: "new", kind: "undated" }).newKind).toBe("undated");
    expect(read({ line: "new", kind: "other" }).newKind).toBeUndefined();
  });

  it("reads ?all=1 and ?archived=1", () => {
    expect(read({ all: "1", archived: "1" })).toMatchObject({
      showNotStarted: true,
      archivedView: true,
    });
  });
});
it("prefills only a new savings line from a live pot in Comptes", () => {
  const pot = exampleIds.pots.voyage;
  const params = { line: "new", kind: "savings", pot };
  expect(read(params).selection).toMatchObject({
    kind: "new",
    groupId: G.epargne,
    savings: {
      potId: pot,
      name: "Voyage",
      kind: "savings",
      subscription: false,
    },
  });
  expect(read({ ...params, line: L.courses }).selection?.kind).toBe("line");
  expect(read({ ...params, pot: "invalid" }).selection).not.toHaveProperty(
    "savings",
  );
});
