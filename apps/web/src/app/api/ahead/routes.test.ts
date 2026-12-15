// GET ahead and GET ahead/year on the seed, today pinned to 10 December 2026
// (POCKET_TODAY): the figures of ahead.md § The example (the engine's Task E4
// and E5 on the same world), answers that parse with the contract, and a 400
// for a month before today's.
import type { Db } from "@pocket/db";
import { schema } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  apiRoutes,
  comingMonths,
  type Id,
  type IsoDate,
  type MonthKey,
  milestones,
  newId,
  type Timestamp,
  yearGrid,
  yearGridColumns,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { insertBaselineWorld } from "@/server/services/baseline.fixture";
import { buildMonthInput } from "../../../../../../packages/shared/src/fixtures/month-input";
import { routeCaller } from "./call.fixture";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const call = routeCaller({
  ahead: () => import("./route"),
  aheadYear: () => import("./year/route"),
});

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const TODAY = W.today as IsoDate;
const world = buildMonthInput(W, DEC);
const A = X.accounts;
const P = X.pots;

let t: TestDb;

beforeAll(async () => {
  vi.stubEnv("POCKET_TODAY", TODAY);
  t = await createTestDb();
  state.db = t.db;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

async function ahead(query: Record<string, string> = {}) {
  const res = await call("ahead", query);
  expect(res.status).toBe(200);
  return apiRoutes.ahead.response.parse(res.json);
}

const loanIn = (
  m: { loans: { accountId: Id; remaining: number }[] } | undefined,
  id: Id,
) => m?.loans.find((l) => l.accountId === id)?.remaining;
const potIn = (
  m: { pots: { potId: Id; balance: number }[] } | undefined,
  id: Id,
) => m?.pots.find((p) => p.potId === id)?.balance;

describe("GET ahead", () => {
  it("defaults to 12 months from janvier 2027, equal to the engine on the example world", async () => {
    const body = await ahead();
    expect(body.months.map((m) => m.month)[0]).toBe(JAN);
    expect(body.months).toHaveLength(12);
    expect(body).toEqual({
      months: comingMonths(world, JAN, 12, TODAY),
      milestones: milestones(world, JAN, 12, TODAY),
    });
  });

  it("ahead.md's figures: margins, Voyage, the provision, both loans and their chips", async () => {
    const { months, milestones: chips } = await ahead({ count: "13" });
    expect(months.map((m) => m.margin).slice(0, 7)).toEqual([
      58235, 59735, 55236, 58735, 58235, 58735, 78235,
    ]);
    expect(months.slice(0, 6).map((m) => potIn(m, P.voyage))).toEqual([
      182000, 202000, 222000, 242000, 262000, 282000,
    ]);
    expect(months.slice(5, 8).map((m) => potIn(m, P.provision))).toEqual([
      32087, 4, 2921,
    ]);
    expect(months.slice(0, 3).map((m) => loanIn(m, A.pretAuto))).toEqual([
      302400, 280800, 259200,
    ]);
    expect(loanIn(months[0], A.pretEtudiant)).toBe(104500);
    expect(loanIn(months[11], A.pretEtudiant)).toBe(0);
    expect(loanIn(months[12], A.pretEtudiant)).toBeUndefined();
    expect(chips.map((c) => [c.month, c.kind])).toEqual([
      ["2027-07", "potPaysBill"],
      ["2027-12", "loanEnd"],
    ]);
  });

  it("reads every payment of a loan, not only today's month: one counted in novembre lowers Prêt étudiant", async () => {
    // Dated 2 December (after the loan's starting date), it counts in
    // novembre (5 nov → 4 déc), so décembre's month input doesn't hold it.
    await t.db.insert(schema.transactions).values({
      id: newId(),
      type: "expense",
      amount: 5000,
      date: "2026-12-02" as IsoDate,
      accountId: A.compteCourant,
      lineId: X.lines.pretEtudiant,
      createdAt: "2026-12-02T10:00:00.000Z" as Timestamp,
      updatedAt: "2026-12-02T10:00:00.000Z" as Timestamp,
    });
    const { months } = await ahead({ count: "1" });
    expect(loanIn(months[0], A.pretEtudiant)).toBe(104500 - 5000);
    expect(loanIn(months[0], A.pretAuto)).toBe(302400);
  });

  it("from a later month walks the months in between: juin 2027", async () => {
    const { months } = await ahead({ from: "2027-06", count: "2" });
    expect(months.map((m) => m.month)).toEqual(["2027-06", "2027-07"]);
    expect(loanIn(months[0], A.pretAuto)).toBe(194400);
    expect(loanIn(months[0], A.pretEtudiant)).toBe(57000);
    expect(potIn(months[0], P.voyage)).toBe(282000);
  });

  it("from today's month is allowed", async () => {
    const { months } = await ahead({ from: DEC, count: "1" });
    expect(months.map((m) => m.month)).toEqual([DEC]);
  });

  it("400 invalid for a month before today's, a bad count or a bad month", async () => {
    const queries: Record<string, string>[] = [
      { from: "2026-11" },
      { from: "2026-07" },
      { count: "0" },
      { count: "-3" },
      { count: "61" },
      { count: "abc" },
      { from: "2027-13" },
    ];
    for (const query of queries) {
      const res = await call("ahead", query);
      expect(res.status, JSON.stringify(query)).toBe(400);
      expect(res.json).toMatchObject({ error: { code: "invalid" } });
    }
  });
});

describe("GET ahead/year", () => {
  async function year(query: Record<string, string> = {}) {
    const res = await call("aheadYear", query);
    expect(res.status).toBe(200);
    return apiRoutes.aheadYear.response.parse(res.json);
  }

  it("2026 (the default): juillet to novembre closed, décembre current, equal to the engine", async () => {
    const body = await year();
    expect(body.year).toBe(2026);
    expect(body.columns.map((c) => [c.month, c.status])).toEqual([
      ["2026-07", "closed"],
      ["2026-08", "closed"],
      ["2026-09", "closed"],
      ["2026-10", "closed"],
      ["2026-11", "closed"],
      ["2026-12", "current"],
    ]);
    expect(body.columns.find((c) => c.month === "2026-11")).toMatchObject({
      lateChange: -1200,
      endOfMonthActual: 12640,
    });
    expect(body).toEqual({
      year: 2026,
      columns: yearGridColumns(world, 2026, TODAY),
      rows: yearGrid(world, 2026, TODAY),
    });
  });

  it("2027: 12 future columns, planned only, equal to the engine", async () => {
    const body = await year({ year: "2027" });
    expect(body.columns).toHaveLength(12);
    expect(body.columns.every((c) => c.status === "future")).toBe(true);
    expect(body.columns[0]?.endOfMonthPlanned).toBe(58235);
    expect(body).toEqual({
      year: 2027,
      columns: yearGridColumns(world, 2027, TODAY),
      rows: yearGrid(world, 2027, TODAY),
    });
  });

  it("400 invalid for a year before the first month's or past the 12 months ahead", async () => {
    for (const y of ["2025", "2028", "x"]) {
      const res = await call("aheadYear", { year: y });
      expect(res.status, y).toBe(400);
      expect(res.json).toMatchObject({ error: { code: "invalid" } });
    }
  });
});
