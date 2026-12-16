// engine-ahead lane (Phase 5), projection.ts. "Proven by", roadmap §4 Phase 5;
// figures from docs/design/screens/ahead.md#the-example (today 2026-12-10).
import { describe, expect, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { leftToSpend } from "./month";
import {
  comingMonths,
  milestones,
  yearGrid,
  yearGridColumns,
} from "./projection";
import { planFor, planSummary } from "./schedule";
import type { ComingMonth, PlanContext, YearGridRow } from "./types";

const JAN = "2027-01" as MonthKey;
const DEC = "2026-12" as MonthKey;
const TODAY = W.today as IsoDate;
const ctx = buildMonthInput(W, DEC);
const L = X.lines;
const P = X.pots;
const A = X.accounts;

const withLine = (id: Id, patch: Partial<Line>): PlanContext => ({
  ...ctx,
  lines: ctx.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
});
const potAt = (m: ComingMonth, potId: Id) =>
  m.pots.find((p) => p.potId === potId)?.balance;
const loanAt = (m: ComingMonth, accountId: Id) =>
  m.loans.find((l) => l.accountId === accountId)?.remaining;

describe("comingMonths", () => {
  const months = comingMonths(ctx, JAN, 13, TODAY);

  it("gives 13 budget months from janvier 2027 with their ranges", () => {
    expect(months.map((m) => m.month)).toEqual([
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
      "2027-07",
      "2027-08",
      "2027-09",
      "2027-10",
      "2027-11",
      "2027-12",
      "2028-01",
    ]);
    expect(months[0]?.range).toEqual({
      start: "2027-01-05",
      end: "2027-02-04",
      days: 31,
    });
  });

  it("coming months' margins: janvier 582,35 € … juillet 782,35 €, then 782,35 or 787,35 €", () => {
    expect(months.map((m) => m.margin)).toEqual([
      58235,
      59735,
      55236,
      58735,
      58235,
      58735,
      78235,
      78235,
      78735,
      78235,
      78735,
      78235,
      // janvier 2028: Prêt étudiant's last payment was in décembre 2027
      78235 + 9500,
    ]);
  });

  it("janvier's totals: _Dépenses prévues_ 1 997,65 €, Assurance auto out of the bills", () => {
    const jan = months[0];
    expect(jan?.income).toBe(258000);
    expect(jan?.bills).toBe(118848);
    expect(jan?.savings).toBe(32917);
    expect(jan?.spending).toBe(32500 + 15500);
    expect((jan?.bills ?? 0) + (jan?.savings ?? 0) + (jan?.spending ?? 0)).toBe(
      199765,
    );
    // Juillet: the 350 € bill is paid by the provision, not in the bills
    expect(months[6]?.bills).toBe(118848);
  });

  it("with Courses on Wednesdays, janvier's margin is 562,35 € (17500 for Courses)", () => {
    const [jan] = comingMonths(
      withLine(L.courses, { weekDay: 3 }),
      JAN,
      1,
      TODAY,
    );
    expect(jan?.spending).toBe(32500 + 17500);
    expect(jan?.margin).toBe(56235);
  });

  it("Voyage projects 1 820 € in janvier, +200 € a month, 2 820 € in juin, then stays", () => {
    expect(months.slice(0, 8).map((m) => potAt(m, P.voyage))).toEqual([
      182000, 202000, 222000, 242000, 262000, 282000, 282000, 282000,
    ]);
  });

  it("Épargne générale projects 4 180 € in janvier, then +100 € a month", () => {
    expect(months.slice(0, 3).map((m) => potAt(m, P.epargneGenerale))).toEqual([
      418000, 428000, 438000,
    ]);
  });

  it("Provision assurance auto: 175,02 € in janvier … 320,87 € in juin, 0,04 € in juillet, 29,21 € in août", () => {
    expect(months.slice(0, 8).map((m) => potAt(m, P.provision))).toEqual([
      17502, 20419, 23336, 26253, 29170, 32087, 4, 2921,
    ]);
  });

  it("loans: Prêt auto 3 024 € in janvier, −216 € a month; Prêt étudiant 1 045 € in janvier, 0 in décembre 2027", () => {
    expect(months.slice(0, 3).map((m) => loanAt(m, A.pretAuto))).toEqual([
      302400, 280800, 259200,
    ]);
    expect(months.map((m) => loanAt(m, A.pretEtudiant))).toEqual([
      104500,
      95000,
      85500,
      76000,
      66500,
      57000,
      47500,
      38000,
      28500,
      19000,
      9500,
      0,
      // gone the month after it ends
      undefined,
    ]);
  });

  it("an undone leftoverToPot counts in its pot from now", () => {
    const pending: PendingTransfer = {
      id: "00000000-0000-4000-8000-0000000009a1" as Id,
      kind: "leftoverToPot" as const,
      fromAccountId: A.compteCourant,
      fromPotId: null,
      toAccountId: A.livretA,
      toPotId: P.epargneGenerale,
      amount: 5000,
      sourceTransactionId: null,
      sourceMonth: "2026-11" as MonthKey,
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
      createdAt: "2026-12-05T09:00:00.000Z",
      updatedAt: "2026-12-05T09:00:00.000Z",
    };
    const [jan] = comingMonths(
      { ...ctx, pendingTransfers: [...ctx.pendingTransfers, pending] },
      JAN,
      1,
      TODAY,
    );
    expect(jan && potAt(jan, P.epargneGenerale)).toBe(418000 + 5000);
  });

  it("from any month: pots and loans start from today, the months in between walked", () => {
    const [june] = comingMonths(ctx, "2027-06" as MonthKey, 2, TODAY);
    expect(june && potAt(june, P.voyage)).toBe(282000);
    expect(june && loanAt(june, A.pretAuto)).toBe(194400);
    expect(june && loanAt(june, A.pretEtudiant)).toBe(57000);
    const [dec] = comingMonths(ctx, DEC, 2, TODAY);
    expect(dec?.month).toBe(DEC);
    expect(dec && potAt(dec, P.voyage)).toBe(162000);
  });

  it("refuses a context without today's month, and a month before it", () => {
    const { month: _m, range: _r, ...plain } = ctx;
    const noMonth: PlanContext = plain;
    expect(() =>
      comingMonths(noMonth, "2027-06" as MonthKey, 2, TODAY),
    ).toThrow(RangeError);
    expect(() => comingMonths(noMonth, DEC, 2, TODAY)).toThrow(RangeError);
    expect(() => milestones(noMonth, JAN, 13, TODAY)).toThrow(RangeError);
    expect(() => comingMonths(ctx, "2026-11" as MonthKey, 2, TODAY)).toThrow(
      RangeError,
    );
  });

  it("a pot-paid bill before the month's saving: the pot stops at 0 and the 29,13 € shortfall counts in the margin", () => {
    const short = withLine(L.assuranceAuto, { dueDay: 12 });
    const july = comingMonths(short, JAN, 8, TODAY)[6];
    // 320,87 € covers, 29,13 € in juillet's margin, then July's 29,17 € in
    expect(july?.margin).toBe(78235 - 2913);
    expect(july?.bills).toBe(118848 + 2913);
    expect(july && potAt(july, P.provision)).toBe(2917);
  });
});

describe("milestones", () => {
  const found = milestones(ctx, JAN, 13, TODAY);

  it("Prêt étudiant ends in décembre 2027: a loanEnd milestone in 2027-12", () => {
    expect(found.filter((m) => m.kind === "loanEnd")).toEqual([
      {
        month: "2027-12",
        kind: "loanEnd",
        potId: null,
        accountId: A.pretEtudiant,
        lineId: L.pretEtudiant,
        amount: null,
      },
    ]);
  });

  it("Assurance auto in juillet 2027 is a potPaysBill milestone (350 €) and stays out of the margin", () => {
    expect(found.filter((m) => m.kind === "potPaysBill")).toEqual([
      {
        month: "2027-07",
        kind: "potPaysBill",
        potId: P.provision,
        accountId: null,
        lineId: L.assuranceAuto,
        amount: 35000,
      },
    ]);
  });

  it("no potTarget for Voyage (2 820 € short of 3 000 €), none for a set-aside pot, no potShort, no overPlanned", () => {
    expect(found.filter((m) => m.kind === "potTarget")).toEqual([]);
    expect(found.filter((m) => m.kind === "potShort")).toEqual([]);
    expect(found.filter((m) => m.kind === "overPlanned")).toEqual([]);
  });

  it("potTarget in the month the pot reaches its target", () => {
    const pots = ctx.pots.map((p) =>
      p.id === P.voyage ? { ...p, targetAmount: 240000 } : p,
    );
    expect(
      milestones({ ...ctx, pots }, JAN, 13, TODAY).filter(
        (m) => m.kind === "potTarget",
      ),
    ).toEqual([
      {
        month: "2027-04",
        kind: "potTarget",
        potId: P.voyage,
        accountId: null,
        lineId: null,
        amount: 240000,
      },
    ]);
  });

  it("potShort when the bill comes before the last saving: 320,87 € covered, 29,13 € short", () => {
    const short = milestones(
      withLine(L.assuranceAuto, { dueDay: 12 }),
      JAN,
      13,
      TODAY,
    );
    expect(short.filter((m) => m.kind === "potShort")).toEqual([
      {
        month: "2027-07",
        kind: "potShort",
        potId: P.provision,
        accountId: null,
        lineId: L.assuranceAuto,
        amount: 2913,
      },
    ]);
    expect(short.filter((m) => m.kind === "potPaysBill")).toEqual([]);
  });

  it("overPlanned with its amount for a negative margin", () => {
    const override: LineOverride = {
      id: "00000000-0000-4000-8000-0000000009b1" as Id,
      lineId: L.loyer,
      month: JAN,
      amount: 78000 + 70000,
      createdAt: "2026-12-10T09:00:00.000Z",
      updatedAt: "2026-12-10T09:00:00.000Z",
    };
    const over = { ...ctx, overrides: [...ctx.overrides, override] };
    expect(comingMonths(over, JAN, 1, TODAY)[0]?.margin).toBe(58235 - 70000);
    expect(
      milestones(over, JAN, 13, TODAY).filter((m) => m.kind === "overPlanned"),
    ).toEqual([
      {
        month: JAN,
        kind: "overPlanned",
        potId: null,
        accountId: null,
        lineId: null,
        amount: 70000 - 58235,
      },
    ]);
  });
});

describe("yearGridColumns", () => {
  const cols = yearGridColumns(ctx, 2026, TODAY);

  it("2026: juillet to novembre closed, décembre current, nothing before the first month", () => {
    expect(cols.map((c) => [c.month, c.status])).toEqual([
      ["2026-07", "closed"],
      ["2026-08", "closed"],
      ["2026-09", "closed"],
      ["2026-10", "closed"],
      ["2026-11", "closed"],
      ["2026-12", "current"],
    ]);
  });

  it("year grid: novembre's Fin du mois stays the close-day leftover 126,40 €, the late 12 € being in décembre", () => {
    const nov = cols.find((c) => c.month === "2026-11");
    expect(nov?.endOfMonthActual).toBe(12640);
    expect(nov?.lateChange).toBe(-1200);
    // 2 580 − 1 188,48 − 329,17 − 475
    expect(nov?.endOfMonthPlanned).toBe(58735);
    const jul = cols.find((c) => c.month === "2026-07");
    expect(jul?.endOfMonthActual).toBe(14000);
    expect(jul?.lateChange).toBeNull();
  });

  it("décembre: _Reste à dépenser_ now over its _Marge prévue_", () => {
    const dec = cols.find((c) => c.month === DEC);
    expect(dec?.endOfMonthActual).toBe(50785);
    expect(dec?.endOfMonthActual).toBe(leftToSpend(ctx, TODAY).forecast);
    expect(dec?.endOfMonthPlanned).toBe(planSummary(planFor(DEC, ctx)).margin);
    expect(dec?.lateChange).toBeNull();
  });

  it("2027: 12 future columns with the coming months' margins", () => {
    const next = yearGridColumns(ctx, 2027, TODAY);
    expect(next).toHaveLength(12);
    expect(next.every((c) => c.status === "future")).toBe(true);
    expect(next.every((c) => c.endOfMonthActual === null)).toBe(true);
    expect(next.map((c) => c.endOfMonthPlanned)).toEqual(
      comingMonths(ctx, JAN, 12, TODAY).map((m) => m.margin),
    );
  });

  it("a past month without a close is toClose", () => {
    const open = {
      ...ctx,
      closes: ctx.closes.filter((c) => c.month !== "2026-11"),
    };
    const nov = yearGridColumns(open, 2026, TODAY).find(
      (c) => c.month === "2026-11",
    );
    expect(nov?.status).toBe("toClose");
    expect(nov?.endOfMonthActual).toBeNull();
  });
});

describe("yearGrid", () => {
  const rows = yearGrid(ctx, 2026, TODAY);
  const cell = (r: YearGridRow | undefined, month: string) =>
    r?.cells.find((c) => c.month === month);
  const lineRow = (id: Id) =>
    rows.find((r) => r.kind === "line" && r.lineId === id);
  const groupRow = (id: Id) =>
    rows.find((r) => r.kind === "group" && r.groupId === id);

  it("rows per group then its lines in plan order, hors plan last; cells juillet to décembre", () => {
    expect(rows.filter((r) => r.kind === "line").map((r) => r.lineId)).toEqual(
      planFor(DEC, ctx).map((p) => p.line.id),
    );
    expect(rows[0]).toMatchObject({
      kind: "group",
      groupId: X.groups.logement,
    });
    expect(rows[1]).toMatchObject({ kind: "line", lineId: L.loyer });
    expect(rows.at(-1)?.kind).toBe("unplanned");
    for (const r of rows) {
      expect(r.cells.map((c) => c.month)).toEqual([
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
        "2026-11",
        "2026-12",
      ]);
    }
  });

  it("closed months: actuals over the snapshot's planned", () => {
    expect(cell(lineRow(L.electricite), "2026-11")).toEqual({
      month: "2026-11",
      planned: 6800,
      actual: 7120,
    });
    expect(cell(lineRow(L.cadeaux), "2026-11")).toMatchObject({
      planned: 12000,
      actual: 9000,
    });
    // The provision's savings line starts in août
    expect(cell(lineRow(L.provision), "2026-07")).toMatchObject({
      planned: null,
      actual: null,
    });
    expect(cell(groupRow(X.groups.logement), "2026-11")).toMatchObject({
      planned: 84800,
      actual: 85120,
    });
  });

  it("novembre's hors plan includes the 12 € added after its close", () => {
    const unplanned = rows.at(-1);
    expect(cell(unplanned, "2026-11")).toEqual({
      month: "2026-11",
      planned: null,
      actual: 51205 + 1200,
    });
    const juillet = W.closes.find((c) => c.month === "2026-07")?.snapshot;
    expect(cell(unplanned, "2026-07")?.actual).toBe(juillet?.unplanned);
  });

  it("décembre: real so far over planned; a due item not yet confirmed has no real figure", () => {
    expect(cell(lineRow(L.electricite), DEC)).toMatchObject({
      planned: 6800,
      actual: null,
    });
    expect(cell(lineRow(L.salaire), DEC)).toMatchObject({
      planned: 240000,
      actual: 240000,
    });
    // Cadeaux: 120 € + the 30 € rollover carried in
    expect(cell(lineRow(L.cadeaux), DEC)?.planned).toBe(15000);
  });

  it("2027: future cells are planned only; lines occurring then show", () => {
    const next = yearGrid(ctx, 2027, TODAY);
    const row = (id: Id) =>
      next.find((r) => r.kind === "line" && r.lineId === id);
    expect(cell(row(L.courses), JAN)).toEqual({
      month: JAN,
      planned: 15500,
      actual: null,
    });
    expect(cell(row(L.stockageEnLigne), "2027-03")?.planned).toBe(2999);
    expect(cell(row(L.stockageEnLigne), "2027-04")?.planned).toBeNull();
    expect(cell(row(L.assuranceAuto), "2027-07")?.planned).toBe(35000);
    expect(next.every((r) => r.cells.every((c) => c.actual === null))).toBe(
      true,
    );
    expect(cell(next.at(-1), JAN)).toEqual({
      month: JAN,
      planned: null,
      actual: null,
    });
  });
});
