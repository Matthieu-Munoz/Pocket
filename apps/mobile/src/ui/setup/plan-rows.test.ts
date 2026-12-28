import {
  type Cents,
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  planBoard,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { buildPlanContext, planView } from "../plan/plan-data";
import { marginFigure, planRows } from "./plan-rows";

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const TODAY = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;

function rowsOf(lines: Line[]) {
  const state = stateFromWorld({ ...exampleWorld, lines, overrides: [] });
  const ctx = {
    ...buildPlanContext(
      {
        rules: exampleWorld.rules,
        groups: exampleWorld.groups,
        lines,
        overrides: [],
        setupDone: false,
      },
      TODAY,
    ),
    accounts: exampleWorld.accounts,
  };
  return planRows(
    planView(DEC, ctx, { reveal: true }),
    planBoard(monthInputFor(state, DEC), TODAY),
    DEC,
    ctx,
  );
}

const named = (over: Partial<Line>): Line => ({ ...loyer, ...over });
const id = (n: number) =>
  `01939a00-0000-7000-8000-00000000000${n}` as Line["id"];

describe("step 3's flat bars", () => {
  const rows = rowsOf([
    named({ id: id(2), name: "Loyer", amount: 78000 as Cents }),
    named({
      id: id(1),
      name: "Salaire",
      kind: "income",
      amount: 240000 as Cents,
      dueDay: 1,
      automatic: false,
    }),
    named({ id: id(3), name: "Téléphone", amount: 1600 as Cents, dueDay: 12 }),
  ]);

  it("in the order they were added, all kinds on one scale", () => {
    expect(rows.map((r) => [r.line.name, r.level])).toEqual([
      ["Salaire", 1],
      ["Loyer", 78000 / 240000],
      // Never shorter than its icon.
      ["Téléphone", 0.12],
    ]);
  });

  it("says the day after the amount", () => {
    expect(rows.map((r) => r.note)).toEqual(["le 1er", "le 5", "le 12"]);
    expect(plain(rows[1]?.spoken ?? "")).toBe("Loyer, 780 euros prévus, le 5");
  });

  it("a yearly line not due is outlined, with its month, and off the scale", () => {
    const [monthly, yearly] = rowsOf([
      named({ id: id(1) }),
      named({
        id: id(2),
        name: "Assurance auto",
        amount: 900000 as Cents,
        frequency: "yearly",
        anchorMonth: "2027-07" as MonthKey,
      }),
    ]);
    expect(monthly?.level).toBe(1);
    expect(yearly).toMatchObject({
      outline: true,
      level: 0,
      note: "en juillet",
      amount: 900000,
    });
  });

  it("a line from March: _dès mars_; a one-off in March: _en mars_", () => {
    const march = "2027-03" as MonthKey;
    expect(rowsOf([named({ startMonth: march })])[0]).toMatchObject({
      outline: true,
      note: "dès mars",
    });
    const once = named({
      frequency: "once",
      startMonth: march,
      anchorMonth: march,
    });
    const [row] = rowsOf([once]);
    expect(row?.note).toBe("en mars");
    expect(plain(row?.spoken ?? "")).toContain("en mars");
  });

  it("lines from different months are all there, each with its own", () => {
    const from = (n: number, startMonth: string) =>
      named({ id: id(n), startMonth: startMonth as MonthKey });
    expect(
      rowsOf([from(1, "2027-03"), from(2, "2027-02"), from(3, "2026-01")]).map(
        (r) => [r.line.id, r.note, r.outline],
      ),
    ).toEqual([
      [id(1), "dès mars", true],
      [id(2), "dès février", true],
      [id(3), "le 5", false],
    ]);
  });

  it.each(["every2", "every3", "every6"] as const)(
    "a line %s that doesn't fall this month is there, with its first month",
    (frequency) => {
      const [row, ...rest] = rowsOf([
        named({
          frequency,
          startMonth: DEC,
          anchorMonth: "2027-01" as MonthKey,
        }),
      ]);
      expect(rest).toEqual([]);
      expect(row).toMatchObject({
        note: "dès janvier",
        outline: true,
        level: 0,
      });
      expect(plain(row?.spoken ?? "")).toMatch(/^Loyer, .*, dès janvier$/);
      // Begun already, this month is only one it skips.
      expect(
        rowsOf([
          named({
            frequency,
            startMonth: "2026-11" as MonthKey,
            anchorMonth: "2026-11" as MonthKey,
          }),
        ]),
      ).toMatchObject([{ note: "", outline: true }]);
    },
  );

  it("one that has ended, or is archived, isn't", () => {
    expect(
      rowsOf([
        named({ id: id(1), endMonth: "2026-11" as MonthKey }),
        named({
          id: id(2),
          startMonth: "2027-03" as MonthKey,
          archivedAt: "2026-12-01T10:00:00.000Z" as Line["archivedAt"],
        }),
      ]),
    ).toEqual([]);
  });
});

describe("step 3's pinned margin", () => {
  it("a dash with no line", () => {
    expect(marginFigure(0 as Cents, false)).toEqual({ text: "—", spoken: "" });
  });
  it("the margin of a full month", () => {
    const strip = marginFigure(122400 as Cents, true);
    expect(plain(strip.text)).toBe("1 224 €");
    expect(plain(strip.spoken)).toBe(
      "Marge prévue pour un mois : 1224 euros prévus.",
    );
  });
  it("below zero in words, never a minus on money", () => {
    const strip = marginFigure(-31100 as Cents, true);
    expect(plain(strip.text)).toBe("311 € de trop");
    expect(plain(strip.spoken)).toBe(
      "Marge prévue pour un mois : 311 euros de trop.",
    );
  });
});
