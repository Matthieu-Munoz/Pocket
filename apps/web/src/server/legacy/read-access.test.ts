// The legacy reads need the legacy owner (Phase 7 plan, Task K3): with
// `POCKET_LEGACY_READ_ONLY` on, every `GET` of every legacy domain route
// answers 401 with no session and 403 to a signed-in user who isn't the
// legacy owner; the owner reads as before (the phone's migration check signs
// in first: rehearsal.test.ts). `health` and `app/release` stay public. The
// routes are found on disk, so a route added later is covered.
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const API = fileURLToPath(new URL("../../app/api/", import.meta.url));
const OWNER = "proprietaire@example.fr";

/** Not legacy domain routes: local-first's, the bridge, and the public ones. */
const NOT_LEGACY = [
  "auth/",
  "me/",
  "devices/",
  "pocket/",
  "keys/",
  "pairings/",
  "sync/",
  "legacy/",
  "health/",
  "app/",
  "build-hash.txt/",
];

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return routeFiles(path);
    return e.name === "route.ts" ? [path] : [];
  });
}

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const ID = "0193a5b2-7c00-7000-8000-000000000001";
const params = () => Promise.resolve({ id: ID, month: "2026-12" });

async function readHandlers(): Promise<[string, Handler][]> {
  const out: [string, Handler][] = [];
  const files = routeFiles(API)
    .map((path) => ({
      path,
      rel: relative(API, path).replace(/route\.ts$/, ""),
    }))
    .filter(({ rel }) => !NOT_LEGACY.some((p) => rel.startsWith(p)));
  for (const { path, rel } of files) {
    const mod = (await import(path)) as Record<string, Handler | undefined>;
    const handler = mod.GET;
    if (handler) out.push([`GET /api/${rel}`, handler]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

const get = (headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/x", { method: "GET", headers });

let t: TestDb;
let owner: TestAccount;
let stranger: TestAccount;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  owner = await createTestAccount(t.db, { email: OWNER, client: "mobile" });
  stranger = await createTestAccount(t.db, {
    email: "quelquun@example.fr",
    client: "mobile",
  });
}, 60_000);
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function on() {
  vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
  vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", OWNER);
  vi.stubEnv("POCKET_TODAY", "2026-12-15");
}

describe("POCKET_LEGACY_READ_ONLY=1: the legacy reads", () => {
  it("answer 401 with no session", async () => {
    on();
    const handlers = await readHandlers();
    expect(handlers.length).toBeGreaterThanOrEqual(20);
    for (const [name, handler] of handlers) {
      const res = await handler(get(), { params: params() });
      expect(res.status, name).toBe(401);
    }
  });

  it("answer 403 to a signed-in user who isn't the legacy owner", async () => {
    on();
    for (const [name, handler] of await readHandlers()) {
      const res = await handler(get(stranger.bearer), { params: params() });
      expect(res.status, name).toBe(403);
    }
  });

  it("answer the legacy owner as before", async () => {
    on();
    for (const [name, handler] of await readHandlers()) {
      const res = await handler(get(owner.bearer), { params: params() });
      expect([401, 403], name).not.toContain(res.status);
    }
  });

  it("health and app/release stay public", async () => {
    on();
    const health = (await import("@/app/api/health/route")) as {
      GET: Handler;
    };
    expect((await health.GET(get(), { params: params() })).status).toBe(200);
    const release = (await import("@/app/api/app/release/route")) as {
      GET: Handler;
    };
    const res = await release.GET(get(), { params: params() });
    expect([200, 404]).toContain(res.status);
  });
});

describe("off", () => {
  it("a legacy read runs with no session, as before", async () => {
    vi.stubEnv("POCKET_TODAY", "2026-12-15");
    const { GET } = (await import("@/app/api/accounts/route")) as {
      GET: Handler;
    };
    expect((await GET(get(), { params: params() })).status).toBe(200);
  });
});
