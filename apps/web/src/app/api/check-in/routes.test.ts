// The check-in routes (Phase 6 plan, Task A1), called through their route
// modules: statuses and bodies that parse with the contract. The engine's
// `weekReview` is mocked (its figures are the engine lane's); the server's
// part is tested in server/services/checkin.test.ts.
import { type Db, schema } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  type IsoDate,
  type MonthInput,
  SCHEMA_MESSAGES,
  type WeekReview,
  weekReview,
} from "@pocket/shared";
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
vi.mock("@pocket/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@pocket/shared")>();
  return { ...actual, weekReview: vi.fn() };
});

const engine = vi.mocked(weekReview);

function fakeReview(
  input: MonthInput,
  week: { start: IsoDate; end: IsoDate },
): WeekReview {
  return {
    week,
    weeklyLines: [],
    spent: 18900,
    unplanned: [],
    dueNextWeek: [],
    balanceCheck: null,
    monthReminder: {
      month: input.month,
      leftToSpend: 76575,
      forecast: 50045,
      perDay: 2175,
      monthEnd: input.range.end,
    },
    lateChanges: [],
    straddle: null,
    firstWeek: null,
    doneAt: null,
  };
}

type Handler = (request: Request) => Promise<Response>;

const ROUTES = {
  checkIn: () => import("./route"),
  checkInDone: () => import("./done/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function call(
  key: Key,
  opts: { query?: string; body?: unknown; rawBody?: string } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as Record<string, Handler | undefined>;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const body =
    opts.rawBody ??
    (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  const res = await handler(
    new Request(`http://localhost:3000${route.path}${opts.query ?? ""}`, {
      method: route.method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body,
    }),
  );
  return { status: res.status, json: await res.json() };
}

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
  engine.mockReset();
  engine.mockImplementation((input, week) => fakeReview(input, week));
});

describe("GET check-in", () => {
  it("?week= any day: that week's review, parsing with the contract", async () => {
    const res = await call("checkIn", { query: "?week=2026-12-10" });
    expect(res.status).toBe(200);
    expect(apiRoutes.checkIn.response.parse(res.json)).toEqual(res.json);
    expect(res.json.week).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(res.json.doneAt).toBeNull();
  });

  it("a week that isn't a date: 400 with the schema's message", async () => {
    const res = await call("checkIn", { query: "?week=13-12-2026" });
    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ error: { code: "invalid" } });
  });
});

describe("POST check-in/done", () => {
  it("answers the stored week; a second time, the same row", async () => {
    const first = await call("checkInDone", { body: { week: "2026-12-13" } });
    expect(first.status).toBe(200);
    expect(apiRoutes.checkInDone.response.parse(first.json)).toEqual(
      first.json,
    );
    expect(first.json.week).toBe("2026-12-07");
    const again = await call("checkInDone", { body: { week: "2026-12-08" } });
    expect(again).toEqual(first);
    expect(await t.db.select().from(schema.checkIns)).toHaveLength(1);

    const review = await call("checkIn", { query: "?week=2026-12-13" });
    expect(review.json.doneAt).toBe(first.json.doneAt);
  });

  it("no week, or malformed JSON: 400", async () => {
    const missing = await call("checkInDone", { body: {} });
    expect(missing.status).toBe(400);
    const malformed = await call("checkInDone", { rawBody: "{" });
    expect(malformed.status).toBe(400);
    expect(malformed.json).toMatchObject({
      error: { message: SCHEMA_MESSAGES.invalidRequest },
    });
  });
});
