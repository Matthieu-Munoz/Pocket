// The phase 3 routes (months, due, plan move, subscriptions), called through
// their route modules with today pinned to 10 December 2026 (POCKET_TODAY):
// statuses, error bodies, and answers that parse with the contract.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  ERROR_MESSAGES,
  type MonthKey,
  monthClosedMessage,
  newId,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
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
  dueValidate: () => import("../due/validate/route"),
  dueSkip: () => import("../due/skip/route"),
  planMove: () => import("../plan/move/route"),
  subscriptions: () => import("../subscriptions/route"),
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

const A = exampleIds.accounts;
const L = exampleIds.lines;
const NOV = "2026-11" as MonthKey;

describe("POST due/validate", () => {
  const body = (fields: Record<string, unknown> = {}) => ({
    lineId: L.electricite,
    month: "2026-12",
    amount: 7120,
    accountId: A.compteCourant,
    date: "2026-12-10",
    ...fields,
  });

  it("201 when it logs the item, 200 with the stored row for the same transaction id", async () => {
    const transactionId = newId();
    const first = await call("dueValidate", { body: body({ transactionId }) });
    expect(first.status).toBe(201);
    const parsed = apiRoutes.dueValidate.response.parse(first.json);
    expect(parsed.transaction).toMatchObject({
      id: transactionId,
      source: "due",
      countsFor: "2026-12",
    });
    const again = await call("dueValidate", { body: body({ transactionId }) });
    expect(again).toEqual({ status: 200, json: first.json });
  });

  it("a date after today is a 400; a closed month a 409", async () => {
    const future = await call("dueValidate", {
      body: body({ date: "2026-12-11" }),
    });
    expect(future).toEqual({
      status: 400,
      json: {
        error: { code: "invalid", message: VALIDATION_MESSAGES.futureDate },
      },
    });
    const closed = await call("dueValidate", {
      body: body({ month: "2026-11" }),
    });
    expect(closed).toEqual({
      status: 409,
      json: {
        error: { code: "conflict", message: monthClosedMessage(NOV) },
      },
    });
  });
});

describe("POST due/skip", () => {
  it("answers the override of 0 and the amount before", async () => {
    const res = await call("dueSkip", {
      body: { lineId: L.electricite, month: "2026-12" },
    });
    expect(res.status).toBe(200);
    expect(apiRoutes.dueSkip.response.parse(res.json)).toMatchObject({
      override: { lineId: L.electricite, month: "2026-12", amount: 0 },
      previous: null,
    });
  });

  it("a closed month is a 409 with the month's name", async () => {
    const res = await call("dueSkip", {
      body: { lineId: L.electricite, month: "2026-11" },
    });
    expect(res).toEqual({
      status: 409,
      json: {
        error: { code: "conflict", message: monthClosedMessage(NOV) },
      },
    });
  });
});

describe("POST plan/move", () => {
  it("writes the overrides and answers what they were before", async () => {
    const res = await call("planMove", {
      body: {
        month: "2026-12",
        fromLineId: L.coiffeur,
        toLineId: L.sorties,
        amount: 2000,
      },
    });
    expect(res.status).toBe(200);
    const parsed = apiRoutes.planMove.response.parse(res.json);
    expect(parsed.overrides.map((o) => [o.lineId, o.amount])).toEqual([
      [L.coiffeur, 500],
      [L.sorties, 8000],
    ]);
    expect(parsed.previous.map((p) => p.amount)).toEqual([null, null]);
  });

  it("from a negative hero (toLineId null) out of a savings line", async () => {
    const res = await call("planMove", {
      body: {
        month: "2026-12",
        fromLineId: L.provision,
        toLineId: null,
        amount: 1000,
      },
    });
    expect(res.status).toBe(200);
    expect(apiRoutes.planMove.response.parse(res.json).overrides).toMatchObject(
      [{ lineId: L.provision, amount: 1917 }],
    );
  });

  it("more than the source's room is a 400; a closed month a 409", async () => {
    const tooMuch = await call("planMove", {
      body: {
        month: "2026-12",
        fromLineId: L.coiffeur,
        toLineId: L.sorties,
        amount: 2501,
      },
    });
    expect(tooMuch).toEqual({
      status: 400,
      json: { error: { code: "invalid", message: ERROR_MESSAGES.invalid } },
    });
    const closed = await call("planMove", {
      body: {
        month: "2026-11",
        fromLineId: L.coiffeur,
        toLineId: L.sorties,
        amount: 500,
      },
    });
    expect(closed).toEqual({
      status: 409,
      json: {
        error: { code: "conflict", message: monthClosedMessage(NOV) },
      },
    });
  });
});

describe("GET subscriptions", () => {
  it("the running subscriptions and their totals", async () => {
    const res = await call("subscriptions");
    expect(res.status).toBe(200);
    const parsed = apiRoutes.subscriptions.response.parse(res.json);
    expect(parsed.lines).toHaveLength(3);
    expect(parsed).toMatchObject({ monthly: 3198, yearly: 38375 });
  });
});
