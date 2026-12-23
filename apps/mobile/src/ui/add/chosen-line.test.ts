// The line list opens on the line chosen now (patterns § Pickers): half open
// when the line can show in that half, else whole.
import type { Id } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { opensWhole, rowsAround, topOf } from "./chosen-line";

const line = (id: string) => ({ line: { id: id as Id } });
const sections = [
  { rows: [line("a"), line("b")] },
  { rows: [line("c"), line("d")] },
];

describe("rowsAround", () => {
  it("counts Hors plan and the groups' names as rows", () => {
    expect(rowsAround(sections, "a" as Id)).toEqual({ above: 2, below: 4 });
    expect(rowsAround(sections, "d" as Id)).toEqual({ above: 6, below: 0 });
  });
  it("Hors plan, or a line that isn't listed: nothing to bring in view", () => {
    expect(rowsAround(sections, null)).toBeNull();
    expect(rowsAround(sections, "z" as Id)).toBeNull();
  });
});

describe("opensWhole", () => {
  const window = 840;
  const opens = (above: number, below: number, fontScale = 1) =>
    opensWhole({ around: { above, below }, window, fontScale });
  it("stays half open for a line near the top, or one the list can bring there", () => {
    expect(opens(1, 40)).toBe(false);
    expect(opens(1, 0)).toBe(false);
    expect(opens(30, 40)).toBe(false);
  });
  it("opens whole for a line near the end: no scroll brings it in the top half", () => {
    expect(opens(30, 0)).toBe(true);
    expect(opens(30, 5)).toBe(true);
  });
  it("larger text pushes the first lines under the half sooner", () => {
    expect(opens(2, 5)).toBe(false);
    expect(opens(2, 5, 2)).toBe(true);
  });
  it("nothing chosen: half open", () => {
    expect(opensWhole({ around: null, window, fontScale: 1 })).toBe(false);
  });
});

it("topOf keeps the row above the chosen one in view", () => {
  expect(topOf(900)).toBe(900 - size.listTwoLine);
  expect(topOf(20)).toBe(0);
});
