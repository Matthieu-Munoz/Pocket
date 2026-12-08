// Every Phase 1 route of the api-plan lane, called through its route module:
// it lives at the file its `apiRoutes` path names, exports exactly the
// contract's methods, answers 401 without a session, and with a session a
// happy-path call answers a body that parses with the contract's response.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type ApiRouteName, apiRoutes } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession } from "@/server/auth/sessions";

declare global {
  interface ImportMeta {
    glob<T>(pattern: string): Record<string, () => Promise<T>>;
  }
}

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
type RouteModule = Partial<Record<string, Handler>>;

const modules = import.meta.glob<RouteModule>("./**/route.ts");

/** `/api/lines/:id/overrides/:month` → `./lines/[id]/overrides/[month]/route.ts`. */
const fileOf = (path: string) =>
  `.${path.slice("/api".length).replace(/:(\w+)/g, "[$1]")}/route.ts`;

/** Ids created along the way, used by later cases. */
const ids: Record<string, string> = {};

type Case = {
  key: ApiRouteName;
  params?: () => Record<string, string>;
  query?: string;
  body?: () => unknown;
  /** Keep an id from the response for later cases. */
  keep?: (body: Record<string, unknown>) => void;
};

// In order: creates before the routes that use what they made, deletes last.
const CASES: Case[] = [
  { key: "settingsGet" },
  {
    key: "settingsPatch",
    body: () => ({ reminders: { dailyEnabled: false } }),
  },
  { key: "setupGet" },
  { key: "setupPatch", body: () => ({ step: "accounts" }) },
  { key: "settingsStartDay", body: () => ({ startDay: 5 }) },
  {
    key: "accountsCreate",
    body: () => ({
      name: "Livret A",
      kind: "savings",
      startingBalance: 420_000,
      startingDate: "2026-12-10",
    }),
    keep: (b) => {
      ids.account = b.id as string;
    },
  },
  { key: "accountsList", query: "?archived=false" },
  {
    key: "accountsPatch",
    params: () => ({ id: ids.account }),
    body: () => ({ name: "Livret A bis" }),
  },
  { key: "accountsArchive", params: () => ({ id: ids.account }) },
  { key: "accountsUnarchive", params: () => ({ id: ids.account }) },
  {
    key: "potsCreate",
    body: () => ({
      accountId: ids.account,
      name: "Vacances",
      icon: "beach_access",
      startingBalance: 85_000,
    }),
    keep: (b) => {
      ids.pot = b.id as string;
    },
  },
  { key: "potsList" },
  {
    key: "potsPatch",
    params: () => ({ id: ids.pot }),
    body: () => ({ targetAmount: 150_000, targetMonth: "2027-07" }),
  },
  { key: "potsArchive", params: () => ({ id: ids.pot }) },
  {
    key: "groupsCreate",
    body: () => ({ name: "Quotidien", icon: "shopping_cart", color: "menthe" }),
    keep: (b) => {
      ids.group = b.id as string;
    },
  },
  { key: "groupsList", query: "?archived=true" },
  {
    key: "groupsPatch",
    params: () => ({ id: ids.group }),
    body: () => ({ color: "lagon" }),
  },
  {
    key: "linesCreate",
    body: () => ({
      groupId: ids.group,
      name: "Courses",
      kind: "spending",
      amount: 3500,
      frequency: "weekly",
      startMonth: "2026-07",
    }),
    keep: (b) => {
      ids.line = b.id as string;
    },
  },
  {
    key: "lineOverridesPut",
    params: () => ({ id: ids.line, month: "2027-01" }),
    body: () => ({ amount: 0 }),
  },
  { key: "linesList" },
  {
    key: "linesPatch",
    params: () => ({ id: ids.line }),
    body: () => ({ amount: 4000 }),
  },
  {
    key: "lineOverridesDelete",
    params: () => ({ id: ids.line, month: "2027-01" }),
  },
  { key: "linesArchive", params: () => ({ id: ids.line }) },
  { key: "linesUnarchive", params: () => ({ id: ids.line }) },
  { key: "linesDelete", params: () => ({ id: ids.line }) },
  { key: "groupsArchive", params: () => ({ id: ids.group }) },
  { key: "groupsUnarchive", params: () => ({ id: ids.group }) },
  { key: "groupsDelete", params: () => ({ id: ids.group }) },
];

const DUMMY_ID = "01900000-0000-7000-8000-000000000000";

function request(c: Case, headers: Record<string, string>): Request {
  const route = apiRoutes[c.key];
  const params = c.params?.() ?? {};
  const path = route.path.replace(/:(\w+)/g, (_, k: string) => params[k] ?? "");
  const body = c.body?.();
  return new Request(`http://localhost:3000${path}${c.query ?? ""}`, {
    method: route.method,
    headers:
      body === undefined
        ? headers
        : { ...headers, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function handlerFor(key: ApiRouteName): Promise<Handler> {
  const route = apiRoutes[key];
  const load = modules[fileOf(route.path)];
  if (!load) throw new Error(`No route file for ${key}: ${fileOf(route.path)}`);
  const handler = (await load())[route.method];
  if (!handler) throw new Error(`${fileOf(route.path)} has no ${route.method}`);
  return handler;
}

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

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

describe("route files", () => {
  const keys = new Set(CASES.map((c) => c.key));

  it("covers every Phase 1 route of the lane once", () => {
    expect(keys.size).toBe(CASES.length);
    expect(keys.size).toBe(28);
  });

  it("each file exports exactly the methods the route table gives its path", async () => {
    const files = new Set([...keys].map((k) => fileOf(apiRoutes[k].path)));
    for (const file of files) {
      const load = modules[file];
      expect(load, file).toBeDefined();
      const mod = (await load?.()) ?? {};
      const exported = HTTP_METHODS.filter((m) => typeof mod[m] === "function");
      const expected = Object.values(apiRoutes)
        .filter((r) => fileOf(r.path) === file)
        .map((r) => r.method);
      expect(exported.sort(), file).toEqual([...expected].sort());
    }
  });
});

describe("without a session", () => {
  it.each(CASES.map((c) => [c.key, c] as const))(
    "%s answers 401 unauthorized",
    async (_key, c) => {
      const handler = await handlerFor(c.key);
      const params = Object.fromEntries(
        [...apiRoutes[c.key].path.matchAll(/:(\w+)/g)].map((m) => [
          m[1],
          m[1] === "month" ? "2027-01" : DUMMY_ID,
        ]),
      );
      const res = await handler(
        request(
          { ...c, params: () => params, body: c.body && (() => ({})) },
          {},
        ),
        { params: Promise.resolve(params) },
      );
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({
        error: {
          code: "unauthorized",
          message: "Ta session a expiré. Reconnecte-toi.",
        },
      });
    },
  );
});

describe("with a session, the happy path matches the contract", () => {
  // Sequential on purpose: each case may use ids an earlier one kept.
  for (const c of CASES) {
    it(`${c.key}`, async () => {
      const handler = await handlerFor(c.key);
      const params = c.params?.() ?? {};
      const res = await handler(request(c, auth), {
        params: Promise.resolve(params),
      });
      const json = await res.json();
      expect(res.ok, JSON.stringify(json)).toBe(true);
      expect(res.status).toBe(c.key.endsWith("Create") ? 201 : 200);
      const parsed = apiRoutes[c.key].response.safeParse(json);
      expect(parsed.error).toBeUndefined();
      c.keep?.(json);
    });
  }
});
