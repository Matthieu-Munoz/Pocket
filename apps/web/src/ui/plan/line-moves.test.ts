import type { Line } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { lineMovePatches, lineNeighbour } from "./line-moves";

const line = (id: string, sortOrder: number) =>
  ({ id, groupId: "g", sortOrder }) as unknown as Line;

const order = (lines: Line[], patches: { id: string; sortOrder: number }[]) =>
  lines
    .map((l) => ({ ...l, ...patches.find((p) => p.id === l.id) }))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => l.id);

describe("moving a line among those drawn beside it (plan B3)", () => {
  const first = line("first", 0);
  const yearly = line("yearly", 1);
  const last = line("last", 2);
  const all = [first, yearly, last];
  /** The month doesn't show the yearly one. */
  const drawn = [first, last];

  it("steps past the line drawn next, not the hidden one between them", () => {
    expect(order(all, lineMovePatches(all, drawn, first, 1))).toEqual([
      "last",
      "yearly",
      "first",
    ]);
    expect(order(all, lineMovePatches(all, drawn, last, -1))).toEqual([
      "last",
      "yearly",
      "first",
    ]);
  });

  it("has nowhere to go at an edge, or when the month doesn't draw it", () => {
    expect(lineNeighbour(drawn, first, -1)).toBeNull();
    expect(lineNeighbour(drawn, last, 1)).toBeNull();
    expect(lineNeighbour(drawn, yearly, 1)).toBeNull();
    expect(lineMovePatches(all, drawn, last, 1)).toEqual([]);
  });

  it("numbers the group again when both hold one place", () => {
    const tied = [line("a", 3), line("b", 3), line("c", 3)];
    expect(
      order(tied, lineMovePatches(tied, tied, tied[0] as Line, 1)),
    ).toEqual(["b", "a", "c"]);
  });
});
