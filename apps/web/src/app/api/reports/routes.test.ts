// GET reports/monthly and GET reports/groups on the seed, today pinned to 10
// December 2026 (POCKET_TODAY): reports.md § The example to the cent, the
// engine's figures for one month's groups, answers that parse with the
// contract.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  apiRoutes,
  closePreview,
  type MonthKey,
  plannedByGroup,
  spendingByGroup,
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
import { routeCaller } from "../ahead/call.fixture";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const call = routeCaller({
  reportsMonthly: () => import("./monthly/route"),
  reportsGroups: () => import("./groups/route"),
});

const NOV = "2026-11" as MonthKey;
const DEC = "2026-12" as MonthKey;

let t: TestDb;

beforeAll(async () => {
  vi.stubEnv("POCKET_TODAY", W.today);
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

describe("GET reports/monthly", () => {
  async function monthly(query: Record<string, string> = {}) {
    const res = await call("reportsMonthly", query);
    expect(res.status).toBe(200);
    return apiRoutes.reportsMonthly.response.parse(res.json);
  }

  it("defaults to the last 6 months to today's: reports.md's table, juillet → décembre", async () => {
    const { months } = await monthly();
    expect(
      months.map((m) => [
        m.month,
        m.income,
        m.spending,
        m.saved,
        m.leftover,
        m.lateChange,
        m.current,
      ]),
    ).toEqual([
      ["2026-07", 258000, 214000, 44000, 14000, null, false],
      ["2026-08", 258000, 206283, 32917, 18800, null, false],
      ["2026-09", 258000, 234383, 42417, 9500, null, false],
      ["2026-10", 258000, 201983, 56017, 23100, null, false],
      ["2026-11", 258000, 210643, 45557, 12640, -1200, false],
      ["2026-12", 258000, 129070, 30000, null, null, true],
    ]);
  });

  it("a range from and to; one starting before the first month starts at it", async () => {
    const one = await monthly({ from: NOV, to: NOV });
    expect(one.months.map((m) => m.month)).toEqual([NOV]);
    const early = await monthly({ from: "2025-01", to: "2026-08" });
    expect(early.months.map((m) => m.month)).toEqual(["2026-07", "2026-08"]);
  });

  it("400 invalid for from after to, or a month after today's", async () => {
    const queries: Record<string, string>[] = [
      { from: DEC, to: NOV },
      { to: "2027-01" },
      { from: "2026-13" },
    ];
    for (const query of queries) {
      const res = await call("reportsMonthly", query);
      expect(res.status, JSON.stringify(query)).toBe(400);
      expect(res.json).toMatchObject({ error: { code: "invalid" } });
    }
  });
});

describe("GET reports/groups", () => {
  async function groups(query: Record<string, string> = {}) {
    const res = await call("reportsGroups", query);
    expect(res.status).toBe(200);
    return apiRoutes.reportsGroups.response.parse(res.json);
  }

  function engineFigures(month: MonthKey) {
    const input = buildMonthInput(W, month);
    const planned = new Map(
      plannedByGroup(input).map((g) => [g.groupId, g.amount]),
    );
    return {
      month,
      groups: spendingByGroup(input).map((g) => ({
        groupId: g.groupId,
        amount: g.amount,
        planned: planned.get(g.groupId) ?? 0,
      })),
      unplanned: closePreview(input, []).unplanned,
    };
  }

  it("novembre, closed: each group's real and plan from its snapshot, hors plan with the late 12 € (2 106,43 € sur 1 663,48 €)", async () => {
    const body = await groups({ month: NOV });
    const snapshot = W.closes.find((c) => c.month === NOV)?.snapshot;
    expect(body.month).toBe(NOV);
    // Real and planned from the snapshot's lines, not from today's rows.
    expect(body.groups).toContainEqual({
      groupId: X.groups.logement,
      amount: 85120,
      planned: 84800,
    });
    expect(body.groups).toContainEqual({
      groupId: X.groups.courses,
      amount: 14130,
      planned: 15000,
    });
    expect(body.groups.reduce((a, g) => a + g.amount, 0)).toBe(
      (snapshot?.bills ?? 0) + (snapshot?.spending ?? 0),
    );
    expect(body.groups.reduce((a, g) => a + g.planned, 0)).toBe(166348);
    // The snapshot's hors plan (512,05 €) plus the late 12 €, as report 1.
    expect(body.unplanned).toBe(51205 + 1200);
    expect(body.unplanned + body.groups.reduce((a, g) => a + g.amount, 0)).toBe(
      210643,
    );
    expect(body.groups.map((g) => g.groupId)).not.toContain(X.groups.revenus);
    // Groups in plan order.
    expect(body.groups[0]?.groupId).toBe(X.groups.logement);
    expect(body.groups[1]?.groupId).toBe(X.groups.courses);
  });

  it("defaults to the last ended month (novembre)", async () => {
    const body = await groups();
    expect(body.month).toBe(NOV);
  });

  it("décembre, the current month: real so far against the plan", async () => {
    expect(await groups({ month: DEC })).toEqual(engineFigures(DEC));
  });

  it("404 before the first month, 400 for a month after today's", async () => {
    expect((await call("reportsGroups", { month: "2026-06" })).status).toBe(
      404,
    );
    const later = await call("reportsGroups", { month: "2027-01" });
    expect(later.status).toBe(400);
    expect(later.json).toMatchObject({ error: { code: "invalid" } });
  });
});
