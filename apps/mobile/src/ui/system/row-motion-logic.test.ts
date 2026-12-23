import { describe, expect, it } from "vitest";
import { rowsAfter, rowsAtRest, withoutRow } from "./row-motion-logic";

const show = (state: ReturnType<typeof rowsAtRest>) =>
  state.rows.map(
    (r) =>
      `${r.present ? "" : "-"}${r.key}${r.entrance === "still" ? "" : `:${r.entrance}`}`,
  );
const at = (...keys: string[]) => rowsAtRest(keys, "dec");

describe("rowsAfter", () => {
  it("is the same state when the rows are the same", () => {
    const state = at("a", "b");
    expect(rowsAfter(state, ["a", "b"], "dec", true)).toBe(state);
  });

  it("opens a row the person added, fades in one a sync brought", () => {
    expect(show(rowsAfter(at("a"), ["b", "a"], "dec", true))).toEqual([
      "b:opens",
      "a",
    ]);
    expect(show(rowsAfter(at("a"), ["a", "b"], "dec", false))).toEqual([
      "a",
      "b:fades",
    ]);
  });

  it("keeps a removed row where it was until it is gone", () => {
    const left = rowsAfter(at("a", "b", "c"), ["a", "c"], "dec", true);
    expect(show(left)).toEqual(["a", "-b", "c"]);
    expect(left.rows[1]?.own).toBe(true);
    expect(show(withoutRow(left, "b"))).toEqual(["a", "c"]);
  });

  it("keeps the first, the last and neighbours in their order", () => {
    expect(
      show(rowsAfter(at("a", "b", "c", "d"), ["c"], "dec", false)),
    ).toEqual(["-a", "-b", "c", "-d"]);
    expect(show(rowsAfter(at("a", "b"), [], "dec", false))).toEqual([
      "-a",
      "-b",
    ]);
  });

  it("undone on its way out, the same row comes back", () => {
    const left = rowsAfter(at("a", "b"), ["a"], "dec", true);
    const back = rowsAfter(left, ["a", "b"], "dec", true);
    expect(show(back)).toEqual(["a", "b"]);
    // Gone already: it is an insertion.
    expect(
      show(rowsAfter(withoutRow(left, "b"), ["a", "b"], "dec", true)),
    ).toEqual(["a", "b:opens"]);
  });

  it("a row that ended its exit after coming back stays", () => {
    const left = rowsAfter(at("a", "b"), ["a"], "dec", true);
    const back = rowsAfter(left, ["a", "b"], "dec", true);
    expect(withoutRow(back, "b")).toBe(back);
  });

  it("another month or filter is other rows: nothing plays, nothing is kept", () => {
    const next = rowsAfter(at("a", "b"), ["b", "c"], "jan", true);
    expect(show(next)).toEqual(["b", "c"]);
  });

  it("takes a new order at once", () => {
    expect(show(rowsAfter(at("a", "b"), ["b", "a"], "dec", true))).toEqual([
      "b",
      "a",
    ]);
  });
});
