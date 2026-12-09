// The phase 3 routes (months, due, plan move, subscriptions), called through
// their route modules with today pinned to 10 December 2026 (POCKET_TODAY):
// statuses, error bodies, and answers that parse with the contract.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type ApiRouteName, apiRoutes, ERROR_MESSAGES } from "@pocket/shared";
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

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const ROUTES = {
  monthsList: () => import("./route"),
  monthSummary: () => import("./[month]/summary/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function call(
  key: Key,
  opts: { params?: Record<string, string>; body?: unknown } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as unknown as Record<
    string,
    Handler | undefined
  >;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const params = opts.params ?? {};
  const path = route.path.replace(/:(\w+)/g, (_, name) => params[name] ?? "");
  const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
  const res = await handler(
    new Request(`http://localhost:3000${path}`, {
      method: route.method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body,
    }),
    { params: Promise.resolve(params) },
  );
  return { status: res.status, json: await res.json() };
}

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

describe("GET months", () => {
  it("lists the budget months with the current one", async () => {
    const res = await call("monthsList");
    expect(res.status).toBe(200);
    const list = apiRoutes.monthsList.response.parse(res.json);
    expect(list.months.find((m) => m.current)?.month).toBe("2026-12");
  });
});

describe("GET months/:month/summary", () => {
  it("answers the Home bundle, read with today pinned", async () => {
    const res = await call("monthSummary", { params: { month: "2026-12" } });
    expect(res.status).toBe(200);
    const summary = apiRoutes.monthSummary.response.parse(res.json);
    expect(summary.today).toBe("2026-12-10");
    expect(summary.figures.leftToSpend).toBe(78565);
  });

  it("a month before the first budget month is a 404; a malformed one a 400", async () => {
    const before = await call("monthSummary", { params: { month: "2026-06" } });
    expect(before).toEqual({
      status: 404,
      json: { error: { code: "not_found", message: ERROR_MESSAGES.not_found } },
    });
    const malformed = await call("monthSummary", {
      params: { month: "décembre" },
    });
    expect(malformed.status).toBe(400);
    expect(malformed.json).toMatchObject({ error: { code: "invalid" } });
  });
});
