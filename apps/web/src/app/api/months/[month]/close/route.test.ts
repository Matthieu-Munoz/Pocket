// The close routes (Phase 5, Task A1 and A3), called through their route
// modules with today pinned to 10 December 2026: statuses, error bodies, and
// answers that parse with the contract.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type ApiRouteName, apiRoutes } from "@pocket/shared";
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
import { insertWorldWithNovembre } from "@/server/services/close.fixture";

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
  closePreview: () => import("./route"),
  closeMonth: () => import("./route"),
  reopenMonth: () => import("../reopen/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function call(
  key: Key,
  month: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as unknown as Record<
    string,
    Handler | undefined
  >;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const path = route.path.replace(":month", month);
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const res = await handler(
    new Request(`http://localhost:3000${path}`, {
      method: route.method,
      headers:
        payload === undefined ? {} : { "Content-Type": "application/json" },
      body: payload,
    }),
    { params: Promise.resolve({ month }) },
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
  await insertWorldWithNovembre(t.db, "beforeClose");
});

const voyage = {
  leftoverChoice: { kind: "pot", potId: exampleIds.pots.voyage },
};

describe("months/:month/close and reopen", () => {
  it("GET answers the preview, POST the close (twice the same), reopen the reopened close", async () => {
    const preview = await call("closePreview", "2026-11");
    expect(preview.status).toBe(200);
    expect(
      apiRoutes.closePreview.response.parse(preview.json).unresolved,
    ).toHaveLength(1);

    const closed = await call("closeMonth", "2026-11", voyage);
    expect(closed.status).toBe(200);
    const response = apiRoutes.closeMonth.response.parse(closed.json);
    expect(response.pendingTransfer?.amount).toBe(19760);
    expect((await call("closeMonth", "2026-11", voyage)).json).toEqual(
      closed.json,
    );

    const reopened = await call("reopenMonth", "2026-11");
    expect(reopened.status).toBe(200);
    expect(
      apiRoutes.reopenMonth.response.parse(reopened.json).close.reopenedAt,
    ).not.toBeNull();
  });

  it("out of order or not over: 409 with the sentence", async () => {
    expect(await call("closePreview", "2026-12")).toEqual({
      status: 409,
      json: {
        error: {
          code: "conflict",
          message: "Décembre se termine le 4 janvier.",
        },
      },
    });
    expect(await call("reopenMonth", "2026-09")).toEqual({
      status: 409,
      json: {
        error: { code: "conflict", message: "Rouvre d’abord octobre." },
      },
    });
  });

  it("a malformed body is a 400; a month before the first one a 404", async () => {
    const bad = await call("closeMonth", "2026-11", { leftoverChoice: 3 });
    expect(bad.status).toBe(400);
    const before = await call("closePreview", "2026-06");
    expect(before.status).toBe(404);
  });
});
