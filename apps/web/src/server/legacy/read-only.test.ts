// The 410 guard (local-first plan, Task B1): with `POCKET_LEGACY_READ_ONLY`
// on, every write handler of every legacy domain route answers 410
// `migrated` before it reads its body or the database; reads stay open, and
// off (the default) nothing changes. The routes are found on disk, so a
// route added later is covered without editing this test.
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { apiErrorBodySchema, ERROR_MESSAGES } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { refusedLegacyWrite } from "./read-only";

vi.mock("@/server/db", () => ({
  getDb: () => {
    throw new Error("the guard answers before any database read");
  },
}));

const API = fileURLToPath(new URL("../../app/api/", import.meta.url));
const WRITES = ["POST", "PATCH", "PUT", "DELETE"] as const;

/**
 * The local-first routes (session, relay, keys, pairing) and the bridge
 * itself: not legacy domain routes. `sync` has its own rule (sync.test.ts).
 */
const NOT_LEGACY = [
  "auth/",
  "me/",
  "devices/",
  "pocket/",
  "keys/",
  "pairings/",
  "sync/changes/",
  "legacy/",
  "sync/",
];

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return routeFiles(path);
    return e.name === "route.ts" ? [path] : [];
  });
}

const legacyRoutes = routeFiles(API)
  .map((path) => ({ path, rel: relative(API, path).replace(/route\.ts$/, "") }))
  .filter(({ rel }) => !NOT_LEGACY.some((p) => rel.startsWith(p)))
  .sort((a, b) => (a.rel < b.rel ? -1 : 1));

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const ID = "0193a5b2-7c00-7000-8000-000000000001";
const params = Promise.resolve({ id: ID, month: "2026-12" });

async function writeHandlers(): Promise<[string, Handler][]> {
  const out: [string, Handler][] = [];
  for (const { path, rel } of legacyRoutes) {
    const mod = (await import(path)) as Record<string, Handler | undefined>;
    for (const method of WRITES) {
      const handler = mod[method];
      if (handler) out.push([`${method} /api/${rel}`, handler]);
    }
  }
  return out;
}

const request = (method: string, path = "/api/x") =>
  new Request(`http://localhost:3000${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: ["GET", "HEAD", "OPTIONS"].includes(method) ? undefined : "{}",
  });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POCKET_LEGACY_READ_ONLY=1", () => {
  it("every legacy domain write route answers 410 migrated", async () => {
    vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
    const handlers = await writeHandlers();
    // The 40 write handlers of Phases 1–6, POST sync apart.
    expect(handlers.length).toBeGreaterThanOrEqual(40);
    for (const [name, handler] of handlers) {
      const method = name.split(" ")[0] as string;
      const res = await handler(request(method), { params });
      expect(res.status, name).toBe(410);
      expect(apiErrorBodySchema.parse(await res.json()), name).toEqual({
        error: { code: "migrated", message: ERROR_MESSAGES.migrated },
      });
    }
  });

  it("reads pass the guard", () => {
    vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      expect(refusedLegacyWrite(request(method)), method).toBeNull();
    }
    expect(refusedLegacyWrite(request("POST"))?.status).toBe(410);
  });
});

describe("off (unset, empty, 0 or false)", () => {
  it("a domain write route runs as before: its body is read and checked", async () => {
    for (const value of [undefined, "", "0", "false"]) {
      if (value === undefined) vi.unstubAllEnvs();
      else vi.stubEnv("POCKET_LEGACY_READ_ONLY", value);
      expect(refusedLegacyWrite(request("POST")), String(value)).toBeNull();
      const { POST } = (await import("../../app/api/accounts/route")) as {
        POST: (r: Request) => Promise<Response>;
      };
      // `{}` fails the account's schema: a 400 from the handler, not a 410.
      const res = await POST(request("POST", "/api/accounts"));
      expect(res.status, String(value)).toBe(400);
    }
  });
});
