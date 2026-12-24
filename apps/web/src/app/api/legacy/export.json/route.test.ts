// GET /api/legacy/export.json (local-first plan, Task B1): the legacy owner's
// only (no session 401, anyone else 403), and Phase 6's export of the same
// tables.
import { type Db, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { apiErrorBodySchema, apiRoutes } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount } from "@/server/auth/testing";
import { insertBaselineWorld } from "@/server/services/baseline.fixture";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const OWNER = "proprietaire@example.fr";
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await insertBaselineWorld(t.db);
});
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function pin() {
  vi.stubEnv("POCKET_TODAY", "2026-12-10");
  vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", `${OWNER}, autre@example.fr`);
}

async function getLegacy(headers: Record<string, string> = {}) {
  const { GET } = await import("./route");
  return GET(
    new Request(`http://localhost:3000${apiRoutes.legacyExport.path}`, {
      method: "GET",
      headers,
    }),
  );
}

async function getPhase6() {
  const { GET } = await import("../../export.json/route");
  return GET(new Request("http://localhost:3000/api/export.json"));
}

const withoutStamp = (body: unknown) => {
  const { exportedAt: _, ...rest } = body as { exportedAt: string };
  return rest;
};

describe("GET legacy/export.json", () => {
  it("without a session: 401", async () => {
    pin();
    const res = await getLegacy();
    expect(res.status).toBe(401);
  });

  it("a signed-in user who isn't the legacy owner: 403, and no row in the body", async () => {
    pin();
    const other = await createTestAccount(t.db, { email: "autre@example.fr" });
    const res = await getLegacy(other.bearer);
    expect(res.status).toBe(403);
    const body = apiErrorBodySchema.parse(await res.json());
    expect(body.error.code).toBe("forbidden");
    expect(JSON.stringify(body)).not.toContain("transactions");
  });

  it("the owner (the allowlist's first address) gets Phase 6's export of the legacy tables", async () => {
    pin();
    const owner = await createTestAccount(t.db, {
      email: "Proprietaire@Example.fr",
      client: "mobile",
      device: { platform: "android", label: "Pixel 8" },
    });
    const res = await getLegacy(owner.bearer);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = apiRoutes.legacyExport.response.parse(await res.json());
    expect(body.transactions.length).toBeGreaterThan(0);
    const phase6 = await getPhase6();
    expect(withoutStamp(body)).toEqual(withoutStamp(await phase6.json()));
  });

  it("holds the automatic entries due by today, and writes nothing", async () => {
    vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", OWNER);
    const fresh = await createTestDb();
    const shared = state.db;
    state.db = fresh.db;
    try {
      await insertBaselineWorld(fresh.db);
      const owner = await createTestAccount(fresh.db, {
        email: OWNER,
        client: "mobile",
      });
      const rows = async () => {
        const [row] = await fresh.db.execute<{ all: string }>(
          sql`select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) as all from transactions t`,
        );
        return row?.all;
      };
      const before = await rows();
      const count = async (today: string) => {
        vi.stubEnv("POCKET_TODAY", today);
        const res = await getLegacy(owner.bearer);
        expect(res.status).toBe(200);
        const body = apiRoutes.legacyExport.response.parse(await res.json());
        return body.transactions.length;
      };
      const now = await count("2026-12-10");
      // Two months later, more entries are due.
      expect(await count("2027-02-10")).toBeGreaterThan(now);
      expect(await rows()).toBe(before);
    } finally {
      state.db = shared;
      await fresh.drop();
    }
  });

  it("POCKET_LEGACY_OWNER names the owner over the allowlist", async () => {
    pin();
    vi.stubEnv("POCKET_LEGACY_OWNER", "migration@example.fr");
    const allowlisted = await createTestAccount(t.db, { email: OWNER });
    expect((await getLegacy(allowlisted.cookie)).status).toBe(403);
    const named = await createTestAccount(t.db, {
      email: "migration@example.fr",
    });
    expect((await getLegacy(named.cookie)).status).toBe(200);
  });

  it("no owner configured: nobody gets it", async () => {
    vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", "");
    vi.stubEnv("POCKET_LEGACY_OWNER", "");
    const someone = await createTestAccount(t.db, { email: OWNER });
    expect((await getLegacy(someone.bearer)).status).toBe(403);
  });
});
