// A retried create is idempotent (phase 2 plan, Task T6 and Decisions):
// POST accounts|pots|groups|lines twice with the same id answers 201, then
// 200 with the stored row, never a 500; also when both arrive at once.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type ApiRouteName, apiRoutes, newId } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession } from "@/server/auth/sessions";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

type Handler = (request: Request) => Promise<Response>;

const ROUTES = {
  accountsCreate: () => import("@/app/api/accounts/route"),
  potsCreate: () => import("@/app/api/pots/route"),
  groupsCreate: () => import("@/app/api/groups/route"),
  linesCreate: () => import("@/app/api/lines/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<{ POST: unknown }>>>;
type Key = keyof typeof ROUTES;

let t: TestDb;
let auth: Record<string, string>;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  const { token } = await createSession(t.db, "mobile");
  auth = { Authorization: `Bearer ${token}` };
});
afterAll(async () => {
  await t?.drop();
});

async function post(
  key: Key,
  body: Record<string, unknown>,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const { POST } = (await ROUTES[key]()) as { POST: Handler };
  const res = await POST(
    new Request(`http://localhost:3000${apiRoutes[key].path}`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: await res.json() };
}

const ids = {
  courant: newId(),
  livret: newId(),
  pot: newId(),
  group: newId(),
  line: newId(),
};

const bodies: Record<Key, () => Record<string, unknown>> = {
  accountsCreate: () => ({
    id: ids.livret,
    name: "Livret A",
    kind: "savings",
    startingBalance: 420_000,
    startingDate: "2026-12-10",
  }),
  potsCreate: () => ({
    id: ids.pot,
    accountId: ids.livret,
    name: "Vacances",
    icon: "beach_access",
    startingBalance: 85_000,
  }),
  groupsCreate: () => ({
    id: ids.group,
    name: "Quotidien",
    icon: "shopping_cart",
    color: "menthe",
  }),
  linesCreate: () => ({
    id: ids.line,
    groupId: ids.group,
    name: "Courses",
    kind: "spending",
    amount: 3500,
    frequency: "weekly",
    startMonth: "2026-07",
  }),
};

describe("a create sent twice with the same id", () => {
  // In order: the pot needs the account, the line the group.
  for (const key of Object.keys(bodies) as Key[]) {
    it(`${key}: 201, then 200 with the stored row`, async () => {
      const first = await post(key, bodies[key]());
      expect(first.status).toBe(201);
      // The retry may differ (a stale form): the stored row wins.
      const second = await post(key, { ...bodies[key](), name: "Autre nom" });
      expect(second.status).toBe(200);
      expect(second.json).toEqual(first.json);
      expect(apiRoutes[key].response.parse(second.json)).toEqual(second.json);
    });
  }

  it("a retried line create doesn't shift its siblings", async () => {
    const before = await t.db
      .select({ id: schema.lines.id, sortOrder: schema.lines.sortOrder })
      .from(schema.lines)
      .orderBy(schema.lines.sortOrder);
    await post("linesCreate", bodies.linesCreate());
    const after = await t.db
      .select({ id: schema.lines.id, sortOrder: schema.lines.sortOrder })
      .from(schema.lines)
      .orderBy(schema.lines.sortOrder);
    expect(after).toEqual(before);
  });

  it("an account retried keeps the default account as it was", async () => {
    await post("accountsCreate", {
      id: ids.courant,
      name: "Compte courant",
      kind: "current",
      startingBalance: 0,
      startingDate: "2026-12-10",
    });
    const [settings] = await t.db.select().from(schema.settings);
    // The first account created (Livret A) is the default; nothing moved it.
    expect(settings?.defaultAccountId).toBe(ids.livret);
  });
});

describe("the same create twice at once", () => {
  it.each([
    [
      "groupsCreate",
      () => ({ ...bodies.groupsCreate(), id: newId(), name: "Sorties" }),
    ],
    [
      "linesCreate",
      () => ({ ...bodies.linesCreate(), id: newId(), name: "Marché" }),
    ],
    [
      "accountsCreate",
      () => ({ ...bodies.accountsCreate(), id: newId(), name: "Espèces" }),
    ],
  ] as const)("%s: one 201, one 200, one row", async (key, make) => {
    const body = make();
    const results = await Promise.all([post(key, body), post(key, body)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(results[0]?.json).toEqual(results[1]?.json);
    const table = {
      groupsCreate: schema.groups,
      linesCreate: schema.lines,
      accountsCreate: schema.accounts,
    }[key];
    const rows = await t.db
      .select({ id: table.id })
      .from(table)
      .where(sql`${table.id} = ${body.id as string}`);
    expect(rows).toHaveLength(1);
  });
});
