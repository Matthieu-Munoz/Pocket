import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  getRedirectUrl,
  getRewrittenUrl,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { config, contentSecurityPolicy, proxy, proxyDb } from "./proxy";
import { createTestAccount } from "./server/auth/testing";

const ORIGIN = "http://localhost:3000";
const global = globalThis as unknown as { db?: unknown; sessionDb?: unknown };
const saved = process.env.DATABASE_URL;

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  delete global.db;
  delete global.sessionDb;
  await t?.drop();
});

/** A request as the browser sends it, with the session cookie when given. */
function page(path: string, token?: string): NextRequest {
  return new NextRequest(
    `${ORIGIN}${path}`,
    token ? { headers: { Cookie: `pocket_session=${token}` } } : undefined,
  );
}

async function run(path: string, token?: string) {
  global.db = t.db;
  global.sessionDb = t.db;
  return proxy(page(path, token));
}

describe("proxy matcher", () => {
  it("runs on pages, not on the API, Next's assets or files", () => {
    const matches = (url: string) =>
      unstable_doesMiddlewareMatch({ config, url });
    expect(matches("/")).toBe(true);
    expect(matches("/plan")).toBe(true);
    expect(matches("/months/2026-12")).toBe(true);
    expect(matches("/add?edit=x")).toBe(true);
    expect(matches("/connexion")).toBe(true);
    expect(matches("/setup/start-day")).toBe(true);
    expect(matches("/api/auth/google/token")).toBe(false);
    expect(matches("/api/health")).toBe(false);
    expect(matches("/_next/static/chunks/app.js")).toBe(false);
    expect(matches("/_next/image")).toBe(false);
    expect(matches("/favicon.ico")).toBe(false);
    expect(matches("/icon.svg")).toBe(false);
    expect(matches("/pocket.apk")).toBe(false);
  });
});

describe("proxy matcher: files", () => {
  const matches = (url: string) =>
    unstable_doesMiddlewareMatch({ config, url });
  const dir = (path: string) => fileURLToPath(new URL(path, import.meta.url));

  it("skips every file of public/ and every metadata file of app/", () => {
    const files = readdirSync(dir("../public"), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((e) => e.isFile() && e.name !== ".DS_Store")
      .map(
        (e) =>
          `/${relative(dir("../public"), join(e.parentPath, e.name)).split(sep).join("/")}`,
      );
    expect(files).toContain("/robots.txt");
    expect(files).toContain("/.well-known/assetlinks.json");
    const metadata = readdirSync(dir("./app"))
      .filter((name) => /\.(png|ico|svg)$/.test(name))
      .map((name) => `/${name}`);
    expect(metadata.length).toBeGreaterThanOrEqual(3);
    for (const path of [...files, ...metadata, "/manifest.webmanifest"]) {
      expect(matches(path), path).toBe(false);
      // The file alone: a name beside it, or under it, is a page's.
      for (const other of [`${path}x`, `${path}/x`, `/x${path}`])
        expect(matches(other), other).toBe(true);
    }
  });

  it("runs on every page of app/, and gives each the policy", async () => {
    const { token } = await createTestAccount(t.db);
    const pages = readdirSync(dir("./app"), {
      recursive: true,
      encoding: "utf8",
    })
      .filter((file) => /(^|\/)page\.tsx$/.test(file) && !/@|\(\./.test(file))
      .map((file) => `/${file.replace(/\(app\)\/|\/?page\.tsx$/g, "")}`)
      .map((path) => path.replace(/\[\w+\]/, "2026-11"));
    expect(pages).toContain("/plan");
    for (const path of pages) {
      expect(matches(path), path).toBe(true);
      // The sign-in sends a signed-in visitor on.
      const res = await run(path, path === "/connexion" ? undefined : token);
      expect(res.headers.get("content-security-policy"), path).toContain(
        "default-src 'self'",
      );
    }
  });

  it("runs on any other path with a dot: a page, with the policy", () => {
    for (const path of [
      "/plan.html",
      "/nimporte.quoi",
      "/months/2026-12.x",
      "/pocket.apk.old",
      "/x/pocket.apk",
      "/emoji/x/y.webp",
      "/emoji/1f17f.webp",
      "/emoji/LICENSE.md",
    ]) {
      expect(matches(path), path).toBe(true);
    }
  });
});

describe("proxy: the signed-out state (sign-in.md § Entry points)", () => {
  it("sends a page without a session cookie to /connexion?next=<path>", async () => {
    const res = await run("/plan?month=2026-12");
    expect(res.status).toBe(307);
    expect(getRedirectUrl(res)).toBe(
      `${ORIGIN}/connexion?next=%2Fplan%3Fmonth%3D2026-12`,
    );
    expect(getRedirectUrl(await run("/"))).toBe(`${ORIGIN}/connexion?next=%2F`);
  });

  it("keeps the search and the records' ids out of next", async () => {
    expect(
      getRedirectUrl(await run("/activity?q=loyer&line=abc&month=2026-12")),
    ).toBe(
      `${ORIGIN}/connexion?next=%2Factivity%3Fmonth%3D2026-12#line=abc&q=loyer`,
    );
  });

  it("hands what a link from before names to the sign-in's fragment, never to next", async () => {
    const id = "01939a00-0000-7000-8000-0000000000aa";
    for (const [link, next, records] of [
      [`/accounts/pots/${id}`, "/accounts", `#pot=${id}`],
      [`/accounts/${id}`, "/accounts", `#account=${id}`],
      [`/accounts/loans/${id}`, "/accounts", `#loan=${id}`],
      [`/subscriptions?open=${id}`, "/subscriptions", `#open=${id}`],
      ["/activity?q=loyer", "/activity", "#q=loyer"],
      ["/plan?month=2026-12&all=1", "/plan?month=2026-12&all=1", ""],
    ] as const)
      expect(getRedirectUrl(await run(link)), link).toBe(
        `${ORIGIN}/connexion?next=${encodeURIComponent(next)}${records}`,
      );
  });

  it("names the screen alone from the unlock page, the setup and a session that ended", async () => {
    const id = "01939a00-0000-7000-8000-0000000000aa";
    const next = async (path: string, token?: string) =>
      new URL(getRedirectUrl(await run(path, token)) ?? "").search;
    expect(await next(`/unlock?line=${id}&etat=${id}`)).toBe("?next=%2Funlock");
    expect(await next(`/setup/groups?group=${id}`)).toBe(
      "?next=%2Fsetup%2Fgroups",
    );
    expect(await next(`/accounts/pots/${id}`, "not-a-live-token")).toBe(
      "?next=%2Faccounts&expired=1",
    );
    expect(await next(`/plan?line=${id}&month=2026-12`, "not-live")).toBe(
      "?next=%2Fplan%3Fmonth%3D2026-12&expired=1",
    );
  });

  it("sends a signed-in visitor of /connexion to a page only, never to a file or the API", async () => {
    const { token } = await createTestAccount(t.db);
    for (const next of ["/pocket.apk", "/pocket.apk/", "/api/export.zip"]) {
      const res = await run(
        `/connexion?next=${encodeURIComponent(next)}`,
        token,
      );
      expect(getRedirectUrl(res), next).toBe(`${ORIGIN}/`);
    }
  });

  it("lets a live session through", async () => {
    const { token } = await createTestAccount(t.db);
    const res = await run("/plan", token);
    expect(getRedirectUrl(res)).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a dead or expired session to /connexion with the expired note, and clears the cookie", async () => {
    const dead = await run("/plan", "not-a-live-token");
    expect(getRedirectUrl(dead)).toBe(
      `${ORIGIN}/connexion?next=%2Fplan&expired=1`,
    );
    expect(dead.headers.get("set-cookie")).toMatch(
      /pocket_session=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i,
    );

    const old = await createTestAccount(t.db, {
      now: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
    });
    expect(getRedirectUrl(await run("/activity", old.token))).toBe(
      `${ORIGIN}/connexion?next=%2Factivity&expired=1`,
    );
  });

  it("sends a removed device's session to the revoked page, clears the cookie, and lets that page open without one", async () => {
    const { token, deviceId } = await createTestAccount(t.db, {
      client: "web",
      device: { platform: "web", label: "Firefox sur Mac" },
    });
    // As revokeDevice leaves it: the session gone, its hash kept.
    await t.db.execute(
      sql`insert into revoked_sessions (token_hash, device_id, expires_at)
        select token_hash, device_id, expires_at from sessions where device_id = ${deviceId}`,
    );
    await t.db
      .delete(schema.sessions)
      .where(sql`${schema.sessions.deviceId} = ${deviceId}`);
    const removed = await run("/plan", token);
    expect(getRedirectUrl(removed)).toBe(`${ORIGIN}/unlock?etat=retire`);
    expect(removed.headers.get("set-cookie")).toMatch(
      /pocket_session=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i,
    );
    const shown = await run("/unlock?etat=retire");
    expect(getRedirectUrl(shown)).toBeNull();
    // Any other /unlock still asks for a session.
    expect(getRedirectUrl(await run("/unlock"))).toBe(
      `${ORIGIN}/connexion?next=%2Funlock`,
    );
  });

  it("refuses a session whose user has no Pocket (as withViewer does)", async () => {
    const { token, userId } = await createTestAccount(t.db);
    await t.db
      .delete(schema.pocketMembers)
      .where(sql`${schema.pocketMembers.userId} = ${userId}`);
    expect(getRedirectUrl(await run("/plan", token))).toBe(
      `${ORIGIN}/connexion?next=%2Fplan&expired=1`,
    );
  });

  it("leaves the public pages open", async () => {
    for (const path of [
      "/connexion?next=%2Fplan",
      "/confidentialite",
      "/compte/supprimer",
      "/appareil",
    ]) {
      const res = await run(path);
      expect(getRedirectUrl(res), path).toBeNull();
      expect(res.headers.get("x-middleware-next"), path).toBe("1");
    }
  });

  it("sends a signed-in visitor of /connexion on to next, never off the site", async () => {
    const { token } = await createTestAccount(t.db);
    expect(getRedirectUrl(await run("/connexion?next=%2Fplan", token))).toBe(
      `${ORIGIN}/plan`,
    );
    expect(
      getRedirectUrl(await run("/connexion?next=%2F%2Fevil.example", token)),
    ).toBe(`${ORIGIN}/`);
    // A dead cookie on /connexion stays there (and isn't marked expired twice).
    expect(getRedirectUrl(await run("/connexion", "dead"))).toBeNull();
  });
});

describe("proxy: a database error in the session lookup (security, reviewer nit)", () => {
  it("is logged with its name and code only, never the query or its params (the token's hash)", async () => {
    const token = "a-session-token";
    const hash = createHash("sha256").update(token).digest("hex");
    const failure = Object.assign(
      new Error(
        `Failed query: select "id" from "sessions" where "token_hash" = $1\nparams: ${hash}`,
      ),
      {
        cause: Object.assign(new Error(`terminating ${hash}`), {
          code: "57P01",
        }),
      },
    );
    const chain = {
      from: () => chain,
      innerJoin: () => chain,
      where: () => chain,
      limit: () => Promise.reject(failure),
    };
    global.db = {};
    global.sessionDb = { select: () => chain };
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const thrown = await proxy(page("/plan", token)).then(
        () => null,
        (error: unknown) => error,
      );
      expect(thrown).toBeInstanceOf(Error);
      const told = [
        String((thrown as Error).message),
        String((thrown as Error).stack),
        JSON.stringify((thrown as Error & { cause?: unknown }).cause ?? null),
        ...logged.mock.calls.flat().map(String),
      ].join("\n");
      expect(told).not.toContain(hash);
      expect(told).not.toContain("Failed query");
      expect(logged.mock.calls.flat().join(" ")).toMatch(/Error code=57P01/);
    } finally {
      logged.mockRestore();
      delete global.db;
      delete global.sessionDb;
    }
  });
});

describe("proxy: /add?edit= (add.md § Routes)", () => {
  it("answers an edit Add can't open with the not-found page, once signed in", async () => {
    const { token } = await createTestAccount(t.db);
    const res = await run("/add?edit=not-an-id", token);
    expect(getRewrittenUrl(res)).toBe(`${ORIGIN}/add/introuvable`);
  });

  it("lets any id through: the browser's store knows the transactions, the server doesn't", async () => {
    const { token } = await createTestAccount(t.db);
    const res = await run(
      "/add?edit=00000000-0000-4000-8000-0000000000ff",
      token,
    );
    expect(getRewrittenUrl(res)).toBeNull();
    expect(getRedirectUrl(res)).toBeNull();
  });

  it("asks for a session first", async () => {
    expect(getRedirectUrl(await run("/add?edit=not-an-id"))).toBe(
      `${ORIGIN}/connexion?next=%2Fadd#edit=not-an-id`,
    );
  });
});

describe("the pools, when a page comes before any API call", () => {
  it("reads its session on the reserved pool, the one the API then uses", async () => {
    const { token } = await createTestAccount(t.db);
    delete global.db;
    delete global.sessionDb;
    process.env.DATABASE_URL = t.url;
    try {
      expect(getRedirectUrl(await proxy(page("/plan", token)))).toBeNull();
      const pools = global as { db: Db; sessionDb: Db };
      const { db, sessionDb } = pools;
      expect(sessionDb).not.toBe(db);
      expect(sessionDb.$client.options.max).toBe(3);
      const { sessionPool } = await import("./server/pools");
      const { getDb } = await import("./server/db");
      expect(getDb()).toBe(db);
      expect(sessionPool(getDb())).toBe(sessionDb);
      await Promise.all([db.$client.end(), sessionDb.$client.end()]);
    } finally {
      process.env.DATABASE_URL = saved;
      delete global.db;
      delete global.sessionDb;
    }
  });
});

describe("proxyDb", () => {
  afterEach(() => {
    process.env.DATABASE_URL = saved;
    delete global.db;
  });

  it("says which variable is missing", () => {
    delete global.db;
    delete process.env.DATABASE_URL;
    expect(() => proxyDb()).toThrow(
      "Missing environment variable DATABASE_URL",
    );
  });

  it("shares the app's one pool (getDb's globalThis.db)", () => {
    const pool = { pool: true };
    global.db = pool;
    expect(proxyDb()).toBe(pool);
    delete global.db;
    process.env.DATABASE_URL = "postgres://u:p@127.0.0.1:1/x";
    const made = proxyDb();
    expect(global.db).toBe(made);
  });
});

// ---- The Content Security Policy (Phase 7, S2; local-first design §10) ----

/** The policy's directives, by name. */
function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([name, ...values]) => [name as string, values]),
  );
}

describe("proxy: the Content Security Policy", () => {
  it("every page answer carries one, with a fresh nonce, and hands it to Next's render", async () => {
    const { token } = await createTestAccount(t.db);
    const nonces = new Set<string>();
    for (const res of [
      await run("/plan", token),
      await run("/plan", token),
      await run("/connexion"),
      await run("/add?edit=not-an-id", token),
    ]) {
      const policy = res.headers.get("content-security-policy") ?? "";
      const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(policy)?.[1];
      expect(nonce).toBeDefined();
      nonces.add(nonce ?? "");
      // Next reads the nonce off the request's own header.
      expect(
        res.headers.get("x-middleware-request-content-security-policy"),
      ).toBe(policy);
    }
    expect(nonces.size).toBe(4);
  });

  it("is strict: scripts from the site, the nonce or React's one inline hash; no inline, no eval, no frames", () => {
    vi.stubEnv("NODE_ENV", "production");
    const d = directives(contentSecurityPolicy("bm9uY2U=", "/plan"));
    const script = d.get("script-src") ?? [];
    expect(script.slice(0, 2)).toEqual(["'self'", "'nonce-bm9uY2U='"]);
    expect(script.filter((s) => s.startsWith("'sha256-"))).toHaveLength(1);
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
    expect(script.some((s) => s.startsWith("http"))).toBe(false);
    expect(d.get("default-src")).toEqual(["'self'"]);
    expect(d.get("object-src")).toEqual(["'none'"]);
    expect(d.get("base-uri")).toEqual(["'self'"]);
    expect(d.get("form-action")).toEqual(["'self'"]);
    expect(d.get("frame-ancestors")).toEqual(["'none'"]);
    expect(d.get("frame-src")).toEqual(["'none'"]);
    expect(d.get("connect-src")).toEqual(["'self'"]);
    vi.unstubAllEnvs();
  });

  it("names Google Identity Services on /connexion only", () => {
    vi.stubEnv("NODE_ENV", "production");
    const signIn = directives(contentSecurityPolicy("bg==", "/connexion"));
    expect(signIn.get("script-src")).toContain(
      "https://accounts.google.com/gsi/client",
    );
    expect(signIn.get("frame-src")).toEqual([
      "https://accounts.google.com/gsi/",
    ]);
    expect(signIn.get("connect-src")).toContain(
      "https://accounts.google.com/gsi/",
    );
    for (const path of ["/", "/settings", "/unlock", "/confidentialite"]) {
      expect(contentSecurityPolicy("bg==", path)).not.toContain(
        "accounts.google.com",
      );
    }
    vi.unstubAllEnvs();
  });

  it("names no Google Fonts host: the icon font is the site's own (ledger S6)", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const path of ["/", "/plan", "/connexion", "/settings"]) {
      const d = directives(contentSecurityPolicy("bg==", path));
      expect(d.get("font-src"), path).toEqual(["'self'"]);
      expect(d.get("style-src"), path).not.toContain(
        "https://fonts.googleapis.com",
      );
      const policy = contentSecurityPolicy("bg==", path);
      expect(policy, path).not.toContain("fonts.googleapis.com");
      expect(policy, path).not.toContain("fonts.gstatic.com");
    }
    vi.unstubAllEnvs();
  });

  it("allows eval in development only (React's dev tools)", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(contentSecurityPolicy("bg==", "/")).toContain("'unsafe-eval'");
    vi.unstubAllEnvs();
  });
});
