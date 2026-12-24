import type { Line, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { laterLines } from "./later-lines";

const DEC = "2026-12" as MonthKey;
const line = (id: string, over: Partial<Line> = {}) =>
  ({
    id,
    sortOrder: 0,
    frequency: "monthly",
    startMonth: "2027-03",
    archivedAt: null,
    ...over,
  }) as unknown as Line;
const ids = (lines: Line[]) =>
  laterLines(lines, DEC)?.lines.map((l) => l.line.id as string);

describe("laterLines (PL-15)", () => {
  it("gives them all, the next to start first, and counts those of the first month", () => {
    const lines = [
      line("b", { sortOrder: 2 }),
      line("a", { sortOrder: 1 }),
      line("after", { startMonth: "2027-05" as MonthKey }),
      line("now", { startMonth: DEC }),
    ];
    expect(laterLines(lines, DEC)).toMatchObject({ from: "2027-03", count: 2 });
    expect(ids(lines)).toEqual(["a", "b", "after"]);
    expect(laterLines(lines, DEC)?.lines.at(-1)?.from).toBe("2027-05");
  });

  it("reads a one-off by its own month", () => {
    const once = line("once", {
      frequency: "once",
      startMonth: DEC,
      anchorMonth: "2027-02" as MonthKey,
    });
    expect(ids([line("a"), once])).toEqual(["once", "a"]);
    expect(laterLines([line("a"), once], DEC)?.from).toBe("2027-02");
  });

  it("is null with none, an archived one apart", () => {
    expect(
      laterLines([line("x", { archivedAt: "2026-12-01" as never })], DEC),
    ).toBeNull();
  });
});
