// Before setup's start day there are no `month_start_rules`, so no budget
// month (hardening plan, Decisions: before the start day). Writes that need
// one answer 409 `setupNotStarted`; bootstrap answers an empty bundle.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  CONFLICT_MESSAGES,
  type MonthKey,
  newId,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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
  transactionsUpsert: () => import("./transactions/[id]/route"),
  transactionsList: () => import("./transactions/route"),
  setupBeforePocket: () => import("./setup/before-pocket/route"),
  bootstrap: () => import("./bootstrap/route"),
  sync: () => import("./sync/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function call(
  key: Key,
  opts: { id?: string; query?: string; body?: unknown } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as Record<string, Handler | undefined>;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const path = route.path.replace(":id", opts.id ?? "");
  const res = await handler(
    new Request(`http://localhost:3000${path}${opts.query ?? ""}`, {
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

const account = exampleWorld.accounts[0];
if (!account) throw new Error("No example account");

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  // An account but no start day yet.
  await t.db.insert(schema.accounts).values(account);
});
afterAll(async () => {
  await t?.drop();
});

const today = () => todayIn(POCKET_TIME_ZONE, new Date());
const notStarted = {
  error: { code: "conflict", message: CONFLICT_MESSAGES.setupNotStarted },
};
const expense = {
  type: "expense",
  amount: 1290,
  date: today(),
  accountId: account.id,
  lineId: null,
};

describe("before the start day", () => {
  it("PUT transactions/:id answers 409 setupNotStarted", async () => {
    const res = await call("transactionsUpsert", {
      id: newId(),
      body: expense,
    });
    expect(res).toEqual({ status: 409, json: notStarted });
  });

  it("GET transactions?month=… answers 409 setupNotStarted", async () => {
    const res = await call("transactionsList", { query: "?month=2026-12" });
    expect(res).toEqual({ status: 409, json: notStarted });
  });

  it("POST setup/before-pocket answers 409 setupNotStarted", async () => {
    const res = await call("setupBeforePocket", {
      body: { lines: [], spent: [{ lineId: null, amount: 1000 }] },
    });
    expect(res).toEqual({ status: 409, json: notStarted });
  });

  it("a synced upsert is rejected with the same conflict", async () => {
    const opId = newId();
    const res = await call("sync", {
      body: { ops: [{ opId, kind: "tx.upsert", id: newId(), body: expense }] },
    });
    expect(res).toEqual({
      status: 200,
      json: {
        results: [
          {
            opId,
            status: "rejected",
            code: "conflict",
            reason: CONFLICT_MESSAGES.setupNotStarted,
          },
        ],
      },
    });
  });

  it("GET bootstrap answers a normal bundle with no months and no transactions", async () => {
    const res = await call("bootstrap");
    expect(res.status).toBe(200);
    const b = apiRoutes.bootstrap.response.parse(res.json);
    expect(b.months).toEqual([]);
    expect(b.transactions).toEqual([]);
    expect(b.rules).toEqual([]);
    expect(b.accounts.map((a) => a.id)).toEqual([account.id]);
  });
});

describe("then the start day is chosen", () => {
  it("[upsert X, delete X] sent before setup: neither is recorded, and the resend after setup ends with X deleted", async () => {
    const id = newId();
    const ops = [
      { opId: newId(), kind: "tx.upsert", id, body: expense },
      { opId: newId(), kind: "tx.delete", id },
    ];
    const before = await call("sync", { body: { ops } });
    expect(before.json.results).toEqual(
      ops.map((op) => ({
        opId: op.opId,
        status: "rejected",
        code: "conflict",
        reason: CONFLICT_MESSAGES.setupNotStarted,
      })),
    );

    await t.db
      .insert(schema.monthStartRules)
      .values({ fromMonth: "2026-01" as MonthKey, startDay: 1 });
    try {
      const after = await call("sync", { body: { ops } });
      expect(after.json.results).toEqual(
        ops.map((op) => ({ opId: op.opId, status: "ok" })),
      );
      const [row] = await t.db
        .select()
        .from(schema.transactions)
        .where(sql`${schema.transactions.id} = ${id}`);
      expect(row?.deletedAt).not.toBeNull();
    } finally {
      await t.db.delete(schema.monthStartRules);
    }
  });

  it("a synced op rejected with setupNotStarted isn't recorded: the same op resent after setup is applied", async () => {
    const opId = newId();
    const id = newId();
    const ops = [{ opId, kind: "tx.upsert", id, body: expense }];
    const before = await call("sync", { body: { ops } });
    expect(before.json.results).toEqual([
      {
        opId,
        status: "rejected",
        code: "conflict",
        reason: CONFLICT_MESSAGES.setupNotStarted,
      },
    ]);
    expect(
      await t.db
        .select()
        .from(schema.syncOps)
        .where(sql`${schema.syncOps.opId} = ${opId}`),
    ).toEqual([]);

    await t.db
      .insert(schema.monthStartRules)
      .values({ fromMonth: "2026-01" as MonthKey, startDay: 1 });

    const after = await call("sync", { body: { ops } });
    expect(after).toEqual({
      status: 200,
      json: { results: [{ opId, status: "ok" }] },
    });
    const [row] = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.id} = ${id}`);
    expect(row).toMatchObject({ amount: 1290, clientOpId: opId });
  });
});
