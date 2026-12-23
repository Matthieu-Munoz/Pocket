import type { IsoDate, Line, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { endedLines } from "./ended-lines";

const DEC = "2026-12" as MonthKey;
const line = (id: string, fields: Partial<Line>) =>
  ({
    id,
    frequency: "monthly",
    startMonth: "2026-01",
    anchorMonth: null,
    endMonth: null,
    archivedAt: null,
    defaultAccountId: null,
    ...fields,
  }) as unknown as Line;

const calendar = {
  rules: [{ fromMonth: "2026-01" as MonthKey, startDay: 1 }],
  accounts: [],
};

describe("endedLines (PL-16)", () => {
  it("lists what ended before this month, the latest first", () => {
    const ended = endedLines(
      [
        line("endless", {}),
        line("this month", { endMonth: DEC }),
        line("june", { endMonth: "2026-06" as MonthKey }),
        line("november", { endMonth: "2026-11" as MonthKey }),
        line("archived", {
          endMonth: "2026-06" as MonthKey,
          archivedAt: "2026-07-01T00:00:00.000Z",
        }),
        line("once", {
          frequency: "once",
          anchorMonth: "2026-09" as MonthKey,
        }),
        line("once, later", {
          frequency: "once",
          anchorMonth: "2027-02" as MonthKey,
        }),
      ],
      DEC,
      "2026-12-02" as IsoDate,
      calendar,
    );
    expect(ended.map(({ line, last }) => [line.id, last])).toEqual([
      ["november", "2026-11"],
      ["once", "2026-09"],
      ["june", "2026-06"],
    ]);
  });

  it("waits for the end of the line's own month, on an account that starts later", () => {
    const november = line("november", {
      endMonth: "2026-11" as MonthKey,
      defaultAccountId: "later" as Line["defaultAccountId"],
    });
    const later = {
      ...calendar,
      accounts: [
        {
          id: "later",
          monthStart: [{ fromMonth: "2026-01" as MonthKey, startDay: 5 }],
        },
      ],
    } as unknown as Parameters<typeof endedLines>[3];
    const on = (day: string) =>
      endedLines([november], DEC, day as IsoDate, later).length;
    expect(on("2026-12-02")).toBe(0);
    expect(on("2026-12-05")).toBe(1);
  });
});
