// The api-sync routes (phase 2 plan, Tasks S2 to S4), called through their
// route modules: statuses and bodies that parse with the contract.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  ERROR_MESSAGES,
  newId,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
  sync: () => import("./route"),
  bootstrap: () => import("../bootstrap/route"),
  accountsCorrect: () => import("../accounts/[id]/correct/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function call(
  key: Key,
  opts: { id?: string; body?: unknown; rawBody?: string } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as Record<string, Handler | undefined>;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const path = route.path.replace(":id", opts.id ?? "");
  const body =
    opts.rawBody ??
    (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  const res = await handler(
    new Request(`http://localhost:3000${path}`, {
      method: route.method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body,
    }),
    {
      params: Promise.resolve<Record<string, string>>(
        opts.id ? { id: opts.id } : {},
      ),
    },
  );
  return { status: res.status, json: await res.json() };
}

const A = exampleIds.accounts;
const L = exampleIds.lines;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await insertBaselineWorld(t.db);
});
afterAll(async () => {
  await t?.drop();
});

const today = () => todayIn(POCKET_TIME_ZONE, new Date());

describe("POST sync", () => {
  it("applies the ops and answers one result each, the same when resent", async () => {
    const id = newId();
    const ops = [
      {
        opId: newId(),
        kind: "tx.upsert",
        id,
        body: {
          type: "expense",
          amount: 1290,
          date: today(),
          accountId: A.compteCourant,
          lineId: L.animaux,
        },
      },
      { opId: newId(), kind: "tx.delete", id: newId() },
      // A kind the server doesn't know (due.* are applied since phase 3,
      // transfer.done since phase 4).
      {
        opId: newId(),
        kind: "transfer.teleport",
        id: newId(),
        body: { date: today() },
      },
    ];
    const first = await call("sync", { body: { ops } });
    expect(first.status).toBe(200);
    expect(apiRoutes.sync.response.parse(first.json)).toEqual(first.json);
    expect(first.json.results).toEqual([
      { opId: ops[0]?.opId, status: "ok" },
      {
        opId: ops[1]?.opId,
        status: "rejected",
        code: "not_found",
        reason: ERROR_MESSAGES.not_found,
      },
      {
        opId: ops[2]?.opId,
        status: "rejected",
        code: "invalid",
        reason: "unsupported",
      },
    ]);
    const again = await call("sync", { body: { ops } });
    expect(again).toEqual(first);
  });

  it("a body that isn't a batch, or an op without an id, is a 400", async () => {
    const malformed = await call("sync", { rawBody: "{" });
    expect(malformed.status).toBe(400);
    const noOpId = await call("sync", {
      body: { ops: [{ kind: "tx.delete", id: newId() }] },
    });
    expect(noOpId.status).toBe(400);
    expect(noOpId.json).toMatchObject({ error: { code: "invalid" } });
    const noOps = await call("sync", { body: {} });
    expect(noOps.status).toBe(400);
  });

  it("a batch of 100 ops is applied; 101 is a 400 and nothing is written", async () => {
    const op = () => ({ opId: newId(), kind: "tx.delete", id: newId() });
    const hundred = await call("sync", {
      body: { ops: Array.from({ length: 100 }, op) },
    });
    expect(hundred.status).toBe(200);
    expect(hundred.json.results).toHaveLength(100);

    const id = newId();
    const tooMany = await call("sync", {
      body: {
        ops: [
          {
            opId: newId(),
            kind: "tx.upsert",
            id,
            body: {
              type: "expense",
              amount: 1290,
              date: today(),
              accountId: A.compteCourant,
            },
          },
          ...Array.from({ length: 100 }, op),
        ],
      },
    });
    expect(tooMany.status).toBe(400);
    expect(tooMany.json).toEqual({
      error: { code: "invalid", message: ERROR_MESSAGES.invalid },
    });
    const listed = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.id} = ${id}`);
    expect(listed).toEqual([]);
  });
});

describe("GET bootstrap", () => {
  it("answers the cache bundle for today", async () => {
    const res = await call("bootstrap");
    expect(res.status).toBe(200);
    const b = apiRoutes.bootstrap.response.parse(res.json);
    expect(b).toEqual(res.json);
    expect(b.today).toBe(today());
    expect(b.months).toHaveLength(13);
    expect(b.accounts.find((a) => a.id === A.compteCourant)?.balance).toEqual(
      expect.any(Number),
    );
  });
});

describe("POST accounts/:id/correct", () => {
  it("answers the adjustment and the account's new balance; the same balance answers null", async () => {
    const before = await call("bootstrap");
    const balance = (
      before.json.accounts as { id: string; balance: number }[]
    ).find((a) => a.id === A.especes)?.balance as number;

    const res = await call("accountsCorrect", {
      id: A.especes,
      body: { balance: balance - 500 },
    });
    expect(res.status).toBe(200);
    const parsed = apiRoutes.accountsCorrect.response.parse(res.json);
    expect(parsed).toEqual(res.json);
    expect(parsed.transaction).toMatchObject({
      type: "adjustment",
      amount: -500,
      date: today(),
      accountId: A.especes,
    });
    expect(parsed.account.balance).toBe(balance - 500);

    const same = await call("accountsCorrect", {
      id: A.especes,
      body: { balance: balance - 500 },
    });
    expect(same.status).toBe(200);
    expect(same.json.transaction).toBeNull();
  });

  it("an unknown account is a 404, a bad body a 400", async () => {
    const unknown = await call("accountsCorrect", {
      id: newId(),
      body: { balance: 100 },
    });
    expect(unknown.status).toBe(404);
    expect(unknown.json).toEqual({
      error: { code: "not_found", message: ERROR_MESSAGES.not_found },
    });
    const bad = await call("accountsCorrect", {
      id: A.especes,
      body: { balance: "cent" },
    });
    expect(bad.status).toBe(400);
  });
});
