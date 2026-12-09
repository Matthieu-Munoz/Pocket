// The api-transactions routes (phase 2 plan, Tasks T2 to T5), called through
// their route modules: statuses and bodies that parse with the contract.
import { type Db, schema } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  newId,
  POCKET_TIME_ZONE,
  todayIn,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { insertExampleWorld } from "@/server/services/transactions.fixture";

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
  transactionsList: () => import("./route"),
  transactionsUpsert: () => import("./[id]/route"),
  transactionsDelete: () => import("./[id]/route"),
  transactionsRestore: () => import("./[id]/restore/route"),
  tagsList: () => import("../tags/route"),
  setupBeforePocket: () => import("../setup/before-pocket/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;
type Key = keyof typeof ROUTES;

async function handler(key: Key): Promise<Handler> {
  const mod = (await ROUTES[key]()) as Record<string, Handler | undefined>;
  const h = mod[apiRoutes[key].method];
  if (!h) throw new Error(`${key}: no ${apiRoutes[key].method}`);
  return h;
}

async function call(
  key: Key,
  opts: {
    id?: string;
    query?: string;
    body?: unknown;
  } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const path = route.path.replace(":id", opts.id ?? "");
  const res = await (await handler(key))(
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

const A = exampleIds.accounts;
const L = exampleIds.lines;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await insertExampleWorld(t.db);
  // Links made now must sort after the fixture's (dated 8 Dec 2026 20:14 UTC).
  await t.db
    .update(schema.transactionTags)
    .set({ createdAt: "2026-01-01T00:00:00.000Z" });
});
afterAll(async () => {
  await t?.drop();
});

const today = () => todayIn(POCKET_TIME_ZONE, new Date());
const expense = (fields: Record<string, unknown> = {}) => ({
  type: "expense",
  amount: 1290,
  date: today(),
  accountId: A.compteCourant,
  lineId: L.animaux,
  description: "Croquettes",
  tags: ["Chat"],
  ...fields,
});

describe("transactions", () => {
  const id = newId();

  it("PUT answers 201 on the first write, 200 after, with the same row", async () => {
    const first = await call("transactionsUpsert", { id, body: expense() });
    expect(first.status).toBe(201);
    expect(apiRoutes.transactionsUpsert.response.parse(first.json)).toEqual(
      first.json,
    );
    const second = await call("transactionsUpsert", { id, body: expense() });
    expect(second.status).toBe(200);
    expect(second.json).toEqual(first.json);
  });

  it("PUT refuses a future date and an unknown account", async () => {
    const future = await call("transactionsUpsert", {
      id: newId(),
      body: expense({ date: "2999-01-01" }),
    });
    expect(future.status).toBe(400);
    expect(future.json).toEqual({
      error: { code: "invalid", message: VALIDATION_MESSAGES.futureDate },
    });
    const unknown = await call("transactionsUpsert", {
      id: newId(),
      body: expense({ accountId: newId() }),
    });
    expect(unknown.status).toBe(404);
    expect((unknown.json.error as { code: string }).code).toBe("not_found");
    const badId = await call("transactionsUpsert", {
      id: "not-a-uuid",
      body: expense(),
    });
    expect(badId.status).toBe(404);
  });

  it("GET lists and searches", async () => {
    const all = await call("transactionsList", { query: "?q=croquettes" });
    expect(all.status).toBe(200);
    const parsed = apiRoutes.transactionsList.response.parse(all.json);
    expect(parsed.transactions.map((tx) => tx.id)).toContain(id);
    const flags = await call("transactionsList", {
      query: "?month=2026-12&deleted=true&unplanned=false&limit=2",
    });
    expect(flags.status).toBe(200);
    expect(flags.json.transactions).toHaveLength(2);
    expect(flags.json.nextCursor).toEqual(expect.any(String));
    const bad = await call("transactionsList", { query: "?cursor=nope" });
    expect(bad.status).toBe(400);
  });

  it("DELETE is soft, restore brings it back", async () => {
    const del = await call("transactionsDelete", { id });
    expect(del.status).toBe(200);
    const deleted = apiRoutes.transactionsDelete.response.parse(del.json);
    expect(deleted.transaction.deletedAt).not.toBeNull();

    const listed = await call("transactionsList", { query: "?q=croquettes" });
    expect(
      (listed.json.transactions as { id: string }[]).map((tx) => tx.id),
    ).not.toContain(id);

    const res = await call("transactionsRestore", { id });
    expect(res.status).toBe(200);
    const restored = apiRoutes.transactionsRestore.response.parse(res.json);
    expect(restored.transaction.deletedAt).toBeNull();
    expect(restored.transaction.tags).toEqual(["Chat"]);

    expect((await call("transactionsDelete", { id: newId() })).status).toBe(
      404,
    );
  });
});

describe("crafted input answers 400, not 500", () => {
  const cursor = (parts: unknown[]) =>
    Buffer.from(JSON.stringify(parts)).toString("base64url");

  it("a cursor whose id isn't a UUID or whose date doesn't exist", async () => {
    for (const parts of [
      ["2026-12-01", "2026-12-01T08:00:00.000Z", "not-a-uuid"],
      ["2026-13-45", "2026-12-01T08:00:00.000Z", newId()],
      ["2026-12-01", "2026-12-01T08:00:00.000Z", 42],
      ["2026-12-01", "2026-02-30T08:00:00.000000Z", newId()],
      ["2026-12-01", "Tue, 01 Dec 2026 08:00:00 GMT", newId()],
    ]) {
      const res = await call("transactionsList", {
        query: `?month=2026-12&cursor=${cursor(parts)}`,
      });
      expect(res.status, JSON.stringify(parts)).toBe(400);
      expect(res.json).toEqual({
        error: { code: "invalid", message: ERROR_MESSAGES.invalid },
      });
    }
  });

  it("a search with U+0000", async () => {
    const res = await call("transactionsList", {
      query: `?q=${encodeURIComponent("chat\u0000")}`,
    });
    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ error: { code: "invalid" } });
  });
});

describe("automatic entries", () => {
  it("restoring a deleted automatic entry while another is live is a 409", async () => {
    const deleted = newId();
    const entry = {
      type: "expense" as const,
      amount: 6800,
      date: "2026-11-05",
      countsFor: "2026-11",
      accountId: A.compteCourant,
      lineId: L.electricite,
      source: "automatic" as const,
      occurrenceMonth: "2026-11",
    } as const;
    await t.db.insert(schema.transactions).values([
      { ...entry, id: deleted, deletedAt: "2026-11-06T08:00:00.000Z" },
      { ...entry, id: newId() },
    ] as (typeof schema.transactions.$inferInsert)[]);
    const res = await call("transactionsRestore", { id: deleted });
    expect(res).toEqual({
      status: 409,
      json: {
        error: {
          code: "conflict",
          message: CONFLICT_MESSAGES.automaticEntryExists,
        },
      },
    });
  });
});

describe("tags", () => {
  it("GET tags answers the tags, last used first", async () => {
    const { status, json } = await call("tagsList");
    expect(status).toBe(200);
    const { tags } = apiRoutes.tagsList.response.parse(json);
    expect(tags.map((tag) => tag.name)).toEqual(["Chat", "Anniversaire Léa"]);
  });
});

describe("setup/before-pocket", () => {
  it("creates the before-Pocket entries", async () => {
    const { status, json } = await call("setupBeforePocket", {
      body: {
        lines: [{ lineId: L.salaire, amount: 240_000 }],
        spent: [{ lineId: null, amount: 27_670 }],
      },
    });
    expect(status).toBe(200);
    const { transactions } = apiRoutes.setupBeforePocket.response.parse(json);
    expect(transactions).toHaveLength(2);
    expect(transactions.every((tx) => tx.beforePocket)).toBe(true);
  });
});
