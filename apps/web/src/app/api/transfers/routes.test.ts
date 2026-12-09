// The transfers routes (phase 4 plan, Task A2), called through their route
// modules: statuses and bodies that parse with the contract.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  ERROR_MESSAGES,
  newId,
  POCKET_TIME_ZONE,
  todayIn,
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
  transfersPending: () => import("./pending/route"),
  transfersDone: () => import("./pending/[id]/done/route"),
  transfersUpdate: () => import("./pending/[id]/route"),
  transfersDelete: () => import("./pending/[id]/route"),
  transfersRestore: () => import("./pending/[id]/restore/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function call(
  key: Key,
  opts: { id?: string; body?: unknown } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as Record<string, Handler | undefined>;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const path = route.path.replace(":id", opts.id ?? "");
  const res = await handler(
    new Request(`http://localhost:3000${path}`, {
      method: route.method,
      headers:
        opts.body === undefined ? {} : { "Content-Type": "application/json" },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
    {
      params: Promise.resolve<Record<string, string>>(
        opts.id ? { id: opts.id } : {},
      ),
    },
  );
  return { status: res.status, json: await res.json() };
}

const billets = exampleIds.pendingTransfers.voyageBilletsDeTrain;
const today = () => todayIn(POCKET_TIME_ZONE, new Date());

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
});

describe("transfers routes", () => {
  it("GET transfers/pending: 200, the seed's one undone transfer", async () => {
    const res = await call("transfersPending");
    expect(res.status).toBe(200);
    const body = apiRoutes.transfersPending.response.parse(res.json);
    expect(body.transfers.map((p) => p.id)).toEqual([billets]);
  });

  it("POST …/done: 201, then 200 with the stored pair", async () => {
    const transactionId = newId();
    const first = await call("transfersDone", {
      id: billets,
      body: { date: today(), transactionId },
    });
    expect(first.status).toBe(201);
    const body = apiRoutes.transfersDone.response.parse(first.json);
    expect(body.transaction.id).toBe(transactionId);
    expect(body.pendingTransfer.transferTransactionId).toBe(transactionId);
    const again = await call("transfersDone", {
      id: billets,
      body: { date: today(), transactionId: newId() },
    });
    expect(again.status).toBe(200);
    expect(again.json).toEqual(first.json);
  });

  it("POST …/done: a future date is a 400; an unknown id a 404", async () => {
    const future = await call("transfersDone", {
      id: billets,
      body: { date: "2999-01-01" },
    });
    expect(future).toEqual({
      status: 400,
      json: {
        error: { code: "invalid", message: VALIDATION_MESSAGES.futureDate },
      },
    });
    const unknown = await call("transfersDone", {
      id: newId(),
      body: { date: today() },
    });
    expect(unknown.status).toBe(404);
    const notAnId = await call("transfersDone", {
      id: "nope",
      body: { date: today() },
    });
    expect(notAnId.status).toBe(404);
  });

  it("PATCH: 200 with the new amount; on a done row 409", async () => {
    const res = await call("transfersUpdate", {
      id: billets,
      body: { amount: 15000 },
    });
    expect(res.status).toBe(200);
    expect(
      apiRoutes.transfersUpdate.response.parse(res.json).pendingTransfer.amount,
    ).toBe(15000);
    const bad = await call("transfersUpdate", {
      id: billets,
      body: { amount: 0 },
    });
    expect(bad.status).toBe(400);
    await call("transfersDone", { id: billets, body: { date: today() } });
    const done = await call("transfersUpdate", {
      id: billets,
      body: { amount: 12000 },
    });
    expect(done).toEqual({
      status: 409,
      json: { error: { code: "conflict", message: ERROR_MESSAGES.invalid } },
    });
  });

  it("DELETE then POST …/restore: 200 each, the row deleted then back", async () => {
    const deleted = await call("transfersDelete", { id: billets });
    expect(deleted.status).toBe(200);
    expect(
      apiRoutes.transfersDelete.response.parse(deleted.json).pendingTransfer
        .deletedAt,
    ).not.toBeNull();
    const restored = await call("transfersRestore", { id: billets });
    expect(restored.status).toBe(200);
    expect(
      apiRoutes.transfersRestore.response.parse(restored.json).pendingTransfer
        .deletedAt,
    ).toBeNull();
  });
});
