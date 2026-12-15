// The security pass's server checks (Phase 7 plan, Task S1; audit
// docs/audits/2026-12-14-security.md). Every route file under app/api is
// found on disk, so a route added later is covered:
//
// - with no session, as production runs (`POCKET_LEGACY_READ_ONLY` on), every
//   route answers 401, a legacy write 410 `migrated`, and only the public
//   ones (health, app/release, the two sign-ins) answer otherwise; no answer
//   carries data or opens CORS;
// - no route reads a body or a query except through the zod helpers;
// - a thrown database error answers the generic 500 body, and neither the
//   body nor the log holds its SQL, params or message;
// - `GET app/release` answers the release record's own fields only.
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";
import { type Db, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { ERROR_MESSAGES } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { serviceRoute } from "@/server/api";
import { withViewer } from "@/server/auth/request";
import { signInRoute } from "@/server/auth/sign-in-route";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import { refusedLegacyRequest } from "@/server/legacy/read-only";
import { resetRelayRate } from "@/server/relay/rate";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const API = fileURLToPath(new URL("./", import.meta.url));
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

/** Answer without a session by design; everything else needs one. */
const PUBLIC = new Set([
  "GET /api/health",
  "GET /api/app/release",
  "GET /api/build-hash.txt",
  "POST /api/auth/google/token",
  "POST /api/auth/dev",
]);

/** Local-first's routes, the bridge and the public ones; the rest are the legacy domain routes. */
const NOT_LEGACY = [
  "auth/",
  "me/",
  "devices/",
  "pocket/",
  "keys/",
  "pairings/",
  "sync/changes/",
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

type Route = {
  name: string;
  rel: string;
  method: (typeof METHODS)[number];
  handler: Handler;
};

const ID = "0193a5b2-7c00-7000-8000-000000000001";
const params = () => Promise.resolve({ id: ID, month: "2026-12" });

async function allRoutes(): Promise<Route[]> {
  const out: Route[] = [];
  for (const path of routeFiles(API)) {
    const rel = relative(API, path).replace(/route\.ts$/, "");
    const mod = (await import(/* @vite-ignore */ path)) as Record<
      string,
      Handler | undefined
    >;
    for (const method of METHODS) {
      const handler = mod[method];
      if (handler) {
        out.push({
          name: `${method} /api/${rel.replace(/\/$/, "")}`,
          rel,
          method,
          handler,
        });
      }
    }
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}

const isLegacy = (rel: string) => !NOT_LEGACY.some((p) => rel.startsWith(p));

function anonymous(method: string): Request {
  const write = method !== "GET";
  return new Request(`http://localhost:3000/api/x`, {
    method,
    headers: write ? { "Content-Type": "application/json" } : {},
    body: write ? "{}" : undefined,
  });
}

let t: TestDb;
let owner: TestAccount;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
}, 60_000);
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetRelayRate();
});

/** Production's settings, as `.env.production` has them. */
function production() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
  vi.stubEnv("POCKET_TODAY", "");
  vi.stubEnv("POCKET_DEV_SIGN_IN", "");
  vi.stubEnv("IP_HASH_SALT", "sel-de-test");
  vi.stubEnv("GOOGLE_CLIENT_ID", "web-client.apps.googleusercontent.com");
  vi.stubEnv("GOOGLE_ANDROID_CLIENT_IDS", "android.apps.googleusercontent.com");
}

describe("no session, as production runs", () => {
  it("every route but the public ones answers 401 (a legacy write 410), with no data", async () => {
    production();
    const routes = await allRoutes();
    expect(routes.length).toBeGreaterThanOrEqual(80);
    const seen: string[] = [];
    for (const { name, rel, method, handler } of routes) {
      const res = await handler(anonymous(method), { params: params() });
      seen.push(name);
      expect(res.headers.get("access-control-allow-origin"), name).toBeNull();
      if (PUBLIC.has(name)) {
        expect(res.status, name).not.toBe(500);
        continue;
      }
      const legacyWrite = isLegacy(rel) && method !== "GET";
      expect(res.status, name).toBe(legacyWrite ? 410 : 401);
      const body = (await res.json()) as Record<string, unknown>;
      expect(Object.keys(body), name).toEqual(["error"]);
    }
    for (const name of PUBLIC) expect(seen).toContain(name);
  });

  it("the development sign-in is refused in production, even with its switch on", async () => {
    production();
    vi.stubEnv("POCKET_DEV_SIGN_IN", "1");
    const { POST } = await import("@/app/api/auth/dev/route");
    const res = await POST(
      new Request("http://localhost:3000/api/auth/dev", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "a@example.fr", client: "mobile" }),
      }),
    );
    expect(res.status).toBe(404);
  });
});

describe("bodies and queries go through zod", () => {
  it("no route reads its request except through parseJson, parseQuery or validate", () => {
    const raw =
      /\brequest\.(json|text|formData|arrayBuffer|blob)\(|\.searchParams\b|\bnextUrl\b/;
    for (const path of routeFiles(API)) {
      const source = readFileSync(path, "utf8");
      expect(raw.test(source), relative(API, path)).toBe(false);
    }
  });
});

describe("an unexpected error", () => {
  /** A real database error whose SQL carries a marker in its params. */
  async function databaseError(marker: string): Promise<unknown> {
    return t.db
      .execute(sql`select * from no_such_table where label = ${marker}`)
      .then(
        () => null,
        (e: unknown) => e,
      );
  }

  function spyOnConsole(): string[] {
    const lines: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => inspect(a, { depth: 10 })).join(" "));
      });
    }
    return lines;
  }

  async function expectGeneric(res: Response, lines: string[], marker: string) {
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      error: { code: "server", message: ERROR_MESSAGES.server },
    });
    for (const out of [text, lines.join("\n")]) {
      expect(out).not.toContain(marker);
      expect(out).not.toContain("no_such_table");
      expect(out).not.toContain("params:");
    }
    expect(lines.join("\n")).toContain("42P01");
  }

  it("in a legacy route (serviceRoute): the generic 500, no SQL in the body or the log", async () => {
    const lines = spyOnConsole();
    const marker = "MONTANT-12345";
    const error = await databaseError(marker);
    const route = serviceRoute(
      async () => {
        throw error;
      },
      { legacyReadOnly: "public" },
    );
    await expectGeneric(
      await route(new Request("http://localhost:3000/api/x")),
      lines,
      marker,
    );
  });

  it("in a local-first route (withViewer): the same", async () => {
    const lines = spyOnConsole();
    const marker = "JETON-67890";
    const error = await databaseError(marker);
    const route = withViewer(async () => {
      throw error;
    });
    await expectGeneric(
      await route(
        new Request("http://localhost:3000/api/x", { headers: owner.bearer }),
      ),
      lines,
      marker,
    );
  });

  /** A database whose every query fails with `error`. */
  function failingDb(error: unknown): Db {
    const chain: unknown = new Proxy(() => {}, {
      get: (_, key) =>
        key === "then"
          ? (_ok: unknown, fail: (e: unknown) => unknown) => fail(error)
          : chain,
      apply: () => chain,
    });
    return chain as Db;
  }

  it("in the sign-in (serverError): the same, the identity's email never logged", async () => {
    production();
    const lines = spyOnConsole();
    const marker = "personne@exemple.fr";
    const error = await databaseError(marker);
    const res = await signInRoute(
      new Request("http://localhost:3000/api/auth/google/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client: "mobile" }),
      }),
      async () => {
        throw error;
      },
    );
    await expectGeneric(res, lines, marker);
  });

  it("in a legacy read's session check (refusedLegacyRequest): the same", async () => {
    production();
    const lines = spyOnConsole();
    const marker = "SESSION-24680";
    const error = await databaseError(marker);
    state.db = failingDb(error);
    try {
      const refused = await refusedLegacyRequest(
        new Request("http://localhost:3000/api/accounts", {
          headers: owner.bearer,
        }),
      );
      await expectGeneric(refused as Response, lines, marker);
    } finally {
      state.db = t.db;
    }
  });
});

describe("GET app/release", () => {
  it("answers the release record's own fields only", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pocket-release-"));
    writeFileSync(
      join(dir, "pocket.apk.json"),
      JSON.stringify({
        versionCode: 1461,
        versionName: "0.9.0",
        commit: "0da9b433",
        sha256: "a".repeat(64),
        size: 123,
        publishedAt: "2026-12-14T21:00:00.000Z",
        signingKey: "secret",
        path: "/opt/pocket-apk/pocket.apk",
      }),
    );
    vi.stubEnv("POCKET_APK_FILE", join(dir, "pocket.apk"));
    const { GET } = await import("@/app/api/app/release/route");
    const res = await GET(new Request("http://localhost:3000/api/app/release"));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(Object.keys(JSON.parse(text)).sort()).toEqual([
      "commit",
      "publishedAt",
      "sha256",
      "size",
      "versionCode",
      "versionName",
    ]);
    expect(text).not.toContain("secret");
    expect(text).not.toContain("/opt/");
  });
});
