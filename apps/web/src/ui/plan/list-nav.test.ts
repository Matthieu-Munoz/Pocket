import { describe, expect, it } from "vitest";
import { focusableRowIds, neighbourAfterRemoval, nextRowId } from "./list-nav";

const ids = ["a", "b", "c"];

describe("nextRowId (patterns § List-detail, Keyboard; R32)", () => {
  it("↓ and ↑ move one row, stopping at the ends", () => {
    expect(nextRowId(ids, "a", "ArrowDown")).toBe("b");
    expect(nextRowId(ids, "c", "ArrowDown")).toBe("c");
    expect(nextRowId(ids, "b", "ArrowUp")).toBe("a");
    expect(nextRowId(ids, "a", "ArrowUp")).toBe("a");
  });

  it("Home and End jump to the first and last rows", () => {
    expect(nextRowId(ids, "b", "Home")).toBe("a");
    expect(nextRowId(ids, "b", "End")).toBe("c");
  });

  it("other keys are not list keys", () => {
    expect(nextRowId(ids, "b", "Enter")).toBeNull();
    expect(nextRowId([], null, "ArrowDown")).toBeNull();
  });

  it("from no active row, ↓ starts at the first", () => {
    expect(nextRowId(ids, null, "ArrowDown")).toBe("a");
  });
});

describe("neighbourAfterRemoval (patterns § List-detail, Rules)", () => {
  it("selects the next row, or the previous at the end", () => {
    expect(neighbourAfterRemoval(ids, "a")).toBe("b");
    expect(neighbourAfterRemoval(ids, "c")).toBe("b");
    expect(neighbourAfterRemoval(["a"], "a")).toBeNull();
    expect(neighbourAfterRemoval(ids, "z")).toBeNull();
  });
});

describe("focusableRowIds (R32 roving focus, audit P4)", () => {
  const group = (id: string, ...rows: string[]) => ({
    group: { id },
    rows: rows.map((r) => ({ line: { id: r } })),
  });
  const groups = [
    group("courses", "courses-1"),
    group("sorties", "sorties-1"),
    group("transport", "carburant", "navigo"),
  ];

  it("every row in reading order, none collapsed", () => {
    expect(focusableRowIds(groups, new Set())).toEqual([
      "courses-1",
      "sorties-1",
      "carburant",
      "navigo",
    ]);
  });

  it("a collapsed group's rows leave the order", () => {
    expect(focusableRowIds(groups, new Set(["transport"]))).toEqual([
      "courses-1",
      "sorties-1",
    ]);
  });

  // A one-row group has no chevron and always shows its row: an id left in
  // pocket.plan.collapsed (from before P4, or a month with more rows) must
  // not take it out of ↑/↓.
  it("a one-row group stays in the order even when its id is collapsed", () => {
    const ids = focusableRowIds(groups, new Set(["sorties"]));
    expect(ids).toEqual(["courses-1", "sorties-1", "carburant", "navigo"]);
    expect(nextRowId(ids, "courses-1", "ArrowDown")).toBe("sorties-1");
  });
});
