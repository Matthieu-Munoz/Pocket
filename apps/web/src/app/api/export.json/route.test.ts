// GET /api/export.json and GET /api/export.zip through their route handlers,
// today pinned (POCKET_TODAY): the file names carry it, the JSON parses with
// the contract and the zip holds the CSV files. The content is tested in
// services/export.test.ts.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { apiRoutes, CSV_FILES } from "@pocket/shared";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { insertBaselineWorld } from "@/server/services/baseline.fixture";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

let t: TestDb;

beforeAll(async () => {
  vi.stubEnv("POCKET_TODAY", "2026-12-10");
  t = await createTestDb();
  state.db = t.db;
  await insertBaselineWorld(t.db);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.drop();
});

const get = async (key: "exportJson" | "exportZip") => {
  const mod =
    key === "exportJson"
      ? await import("./route")
      : await import("../export.zip/route");
  return mod.GET(
    new Request(`http://localhost:3000${apiRoutes[key].path}`, {
      method: "GET",
    }),
  );
};

describe("the exports asked for from another site", () => {
  const from = (site: string) =>
    new Request("http://localhost:3000/api/export", {
      headers: { "Sec-Fetch-Site": site },
    });

  it("answer 403 before the session or the database is read, the same for everyone", async () => {
    const held = state.db;
    state.db = undefined;
    vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
    try {
      for (const mod of [
        await import("./route"),
        await import("../export.zip/route"),
        await import("../legacy/export.json/route"),
      ]) {
        const res = await mod.GET(from("cross-site"));
        expect(res.status).toBe(403);
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        expect(res.headers.get("Content-Disposition")).toBeNull();
      }
    } finally {
      state.db = held;
      vi.stubEnv("POCKET_LEGACY_READ_ONLY", "0");
    }
  });

  it("answer the app's own pages and a typed address", async () => {
    const { GET } = await import("./route");
    for (const site of ["same-origin", "none"]) {
      expect((await GET(from(site))).status, site).toBe(200);
    }
  });
});

describe("GET /api/export.json", () => {
  it("downloads pocket-export-2026-12-10.json, parsing with the contract", async () => {
    const res = await get("exportJson");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pocket-export-2026-12-10.json"',
    );
    const body = apiRoutes.exportJson.response.parse(await res.json());
    expect(body.transactions.length).toBeGreaterThan(0);
  });
});

describe("GET /api/export.zip", () => {
  it("downloads pocket-export-2026-12-10.zip with the CSV files", async () => {
    const res = await get("exportZip");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/zip");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pocket-export-2026-12-10.zip"',
    );
    const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(Object.keys(zip).sort()).toEqual([...CSV_FILES].sort());
  });
});
