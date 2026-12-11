// Plan's data path (load-plan.ts, what /plan renders), on the stored example
// world with today pinned to 10 December 2026: an open month's rollover lines
// carry what the last close sent on, as on Android Plan and Home (plan.md
// § Data; spec 02-concepts § Rollover).
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { MonthKey } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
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
import { loadPlanData, loadPlanView } from "./load-plan";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));
// Request-time marker only; there is no request here.
vi.mock("next/cache", () => ({ io: async () => {} }));

const L = exampleIds.lines;
const G = exampleIds.groups;

let t: TestDb;

beforeAll(async () => {
  vi.stubEnv("POCKET_TODAY", "2026-12-10");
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

async function viewOf(month: MonthKey) {
  const data = await loadPlanData();
  return loadPlanView(data, month, { showNotStarted: false });
}

describe("loadPlanView", () => {
  it("an open month's rollover line carries novembre's 30 € (décembre)", async () => {
    const view = await viewOf("2026-12" as MonthKey);
    const group = view.groups.find((g) => g.group.id === G.cadeaux);
    const row = group?.rows.find((r) => r.line.id === L.cadeaux);
    expect(row).toMatchObject({ amount: 15000, carried: 3000 });
    expect(group?.total).toBe(15000);
    // _Dépenses prévues_ 2 027,65 €, _Marge prévue_ 552,35 €.
    expect(view.summary).toMatchObject({ expenses: 202765, margin: 55235 });
  });

  it("a month nothing was carried into plans the line alone (janvier)", async () => {
    const view = await viewOf("2027-01" as MonthKey);
    const row = view.groups
      .flatMap((g) => g.rows)
      .find((r) => r.line.id === L.cadeaux);
    expect(row).toMatchObject({ amount: 12000, carried: 0 });
  });
});
