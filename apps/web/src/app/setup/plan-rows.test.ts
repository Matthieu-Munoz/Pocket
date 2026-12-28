import {
  type Cents,
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  planBoard,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { marginStrip, planRows } from "./plan-rows";

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const TODAY = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;

function rowsOf(lines: Line[]) {
  const local = new TestStore({ ...exampleWorld, lines, overrides: [] }, TODAY);
  const view = buildPlanView({
    month: DEC,
    current: DEC,
    ctx: planContext({
      rules: exampleWorld.rules,
      groups: exampleWorld.groups,
      lines,
      overrides: [],
      accounts: exampleWorld.accounts,
    }),
    showNotStarted: true,
    showOffMonth: true,
  });
  const board = planBoard(monthInputFor(local.state, DEC), TODAY);
  return planRows(view, board, DEC);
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

  it.each(["every2", "every3", "every6"] as const)(
    "a line %s that doesn't fall this month says its first month",
    (frequency) => {
      expect(
        rowsOf([
          named({
            frequency,
            startMonth: DEC,
            anchorMonth: "2027-01" as MonthKey,
          }),
        ]),
      ).toMatchObject([{ note: "dès janvier", outline: true, level: 0 }]);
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
});

describe("step 3's pinned margin", () => {
  it("a dash with no line", () => {
    expect(marginStrip(0 as Cents, false)).toEqual({ text: "—", spoken: "" });
  });
  it("the margin of a full month", () => {
    const strip = marginStrip(122400 as Cents, true);
    expect(plain(strip.text)).toBe("1 224 €");
    expect(plain(strip.spoken)).toBe(
      "Marge prévue pour un mois : 1224 euros prévus.",
    );
  });
  it("below zero in words, never a minus on money", () => {
    const strip = marginStrip(-31100 as Cents, true);
    expect(plain(strip.text)).toBe("311 € de trop");
    expect(plain(strip.spoken)).toBe(
      "Marge prévue pour un mois : 311 euros de trop.",
    );
  });
});
