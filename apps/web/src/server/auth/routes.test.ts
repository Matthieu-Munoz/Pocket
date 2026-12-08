// The three auth route handlers, called directly with Request objects.
import type { Db } from "@pocket/db";
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  loginResponseSchema,
  okSchema,
  sessionResponseSchema,
} from "@pocket/shared";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as session } from "@/app/api/auth/session/route";
import { hashPassword } from "./password";
import { hashToken } from "./sessions";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const PASSWORD = "correct horse battery";
const BASE = "http://localhost:3000/api/auth";
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.stubEnv("POCKET_PASSWORD_HASH", await hashPassword(PASSWORD));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.loginAttempts}`);
  await t.db.execute(sql`delete from ${schema.sessions}`);
});

function loginRequest(body: unknown) {
  return new Request(`${BASE}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe("POST /api/auth/login", () => {
  it("web: 200 and an HttpOnly, Secure, SameSite=Lax session cookie, no token in the body", async () => {
    const res = await login(
      loginRequest({ password: PASSWORD, client: "web" }),
    );
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^pocket_session=[\w-]{43};/);
    expect(cookie).toContain("; HttpOnly");
    expect(cookie).toContain("; Secure");
    expect(cookie).toContain("; SameSite=Lax");
    expect(cookie).toContain("; Path=/");
    const body = loginResponseSchema.parse(await res.json());
    expect(body.client).toBe("web");
    expect(body.token).toBeUndefined();

    const token = /^pocket_session=([^;]+)/.exec(cookie)?.[1] ?? "";
    const rows = await t.db.select().from(schema.sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      client: "web",
      tokenHash: hashToken(token),
    });
  });

  it("mobile: { token }, which then opens GET /api/auth/session as Bearer", async () => {
    const res = await login(
      loginRequest({ password: PASSWORD, client: "mobile" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();
    const body = loginResponseSchema.parse(await res.json());
    expect(body.client).toBe("mobile");
    expect(body.token).toEqual(expect.any(String));

    const check = await session(
      new Request(`${BASE}/session`, { headers: bearer(body.token ?? "") }),
    );
    expect(check.status).toBe(200);
    const s = sessionResponseSchema.parse(await check.json());
    expect(s).toEqual({ client: "mobile", expiresAt: body.expiresAt });
  });

  it("wrong password: 401 bad_password with the French message", async () => {
    const res = await login(loginRequest({ password: "nope", client: "web" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "bad_password", message: "Mot de passe incorrect" },
    });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await t.db.select().from(schema.sessions)).toHaveLength(0);
  });

  it("5 failures then the right password: 429 rate_limited with Retry-After ≤ 300", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await login(
        loginRequest({ password: "nope", client: "web" }),
      );
      expect(res.status).toBe(401);
    }
    const res = await login(
      loginRequest({ password: PASSWORD, client: "web" }),
    );
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(300);
    expect(await res.json()).toEqual({
      error: {
        code: "rate_limited",
        message: "Trop d’essais. Réessaie dans 5 minutes.",
      },
    });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await t.db.select().from(schema.sessions)).toHaveLength(0);
  });

  it("parallel wrong guesses cannot all slip past the limit", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        login(loginRequest({ password: "nope", client: "web" })),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429, 429, 429]);
  });

  it("a malformed body is 400 invalid and does not count as an attempt", async () => {
    for (const body of [
      "{not json",
      { password: PASSWORD },
      { client: "web" },
    ]) {
      const res = await login(loginRequest(body));
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid");
    }
    const empty = await login(loginRequest({ password: "", client: "web" }));
    expect(await empty.json()).toEqual({
      error: { code: "invalid", message: "Indique ton mot de passe" },
    });
    expect(await t.db.select().from(schema.loginAttempts)).toHaveLength(0);
  });

  it("no POCKET_PASSWORD_HASH on the server: 500, never a session", async () => {
    vi.stubEnv("POCKET_PASSWORD_HASH", "");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await login(
        loginRequest({ password: PASSWORD, client: "web" }),
      );
      expect(res.status).toBe(500);
      expect((await res.json()).error.code).toBe("server");
    } finally {
      spy.mockRestore();
      vi.stubEnv("POCKET_PASSWORD_HASH", await hashPassword(PASSWORD));
    }
  });
});

describe("GET /api/auth/session", () => {
  it("web: the cookie opens the session", async () => {
    const res = await login(
      loginRequest({ password: PASSWORD, client: "web" }),
    );
    const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0];
    const check = await session(
      new Request(`${BASE}/session`, { headers: { Cookie: `a=b; ${cookie}` } }),
    );
    expect(check.status).toBe(200);
    expect((await check.json()).client).toBe("web");
  });

  it("no session, unknown token or expired session: 401 unauthorized", async () => {
    const unauthorized = {
      error: {
        code: "unauthorized",
        message: "Ta session a expiré. Reconnecte-toi.",
      },
    };
    const none = await session(new Request(`${BASE}/session`));
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual(unauthorized);

    const unknown = await session(
      new Request(`${BASE}/session`, { headers: bearer("made-up") }),
    );
    expect(unknown.status).toBe(401);

    const res = await login(
      loginRequest({ password: PASSWORD, client: "mobile" }),
    );
    const { token } = loginResponseSchema.parse(await res.json());
    await t.db
      .update(schema.sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) });
    const expired = await session(
      new Request(`${BASE}/session`, { headers: bearer(token ?? "") }),
    );
    expect(expired.status).toBe(401);
    expect(await expired.json()).toEqual(unauthorized);
  });
});

describe("POST /api/auth/logout", () => {
  it("deletes the session row and clears the cookie", async () => {
    const res = await login(
      loginRequest({ password: PASSWORD, client: "web" }),
    );
    const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0];
    expect(await t.db.select().from(schema.sessions)).toHaveLength(1);

    const out = await logout(
      new Request(`${BASE}/logout`, {
        method: "POST",
        headers: { Cookie: cookie },
      }),
    );
    expect(out.status).toBe(200);
    expect(okSchema.parse(await out.json())).toEqual({ ok: true });
    expect(out.headers.get("set-cookie")).toMatch(
      /^pocket_session=;.*Max-Age=0/,
    );
    expect(await t.db.select().from(schema.sessions)).toHaveLength(0);

    const after = await session(
      new Request(`${BASE}/session`, { headers: { Cookie: cookie } }),
    );
    expect(after.status).toBe(401);
  });

  it("mobile: the Bearer token's session is deleted", async () => {
    const res = await login(
      loginRequest({ password: PASSWORD, client: "mobile" }),
    );
    const { token } = loginResponseSchema.parse(await res.json());
    const out = await logout(
      new Request(`${BASE}/logout`, {
        method: "POST",
        headers: bearer(token ?? ""),
      }),
    );
    expect(out.status).toBe(200);
    expect(await t.db.select().from(schema.sessions)).toHaveLength(0);
  });

  it("without a session: 401", async () => {
    const out = await logout(new Request(`${BASE}/logout`, { method: "POST" }));
    expect(out.status).toBe(401);
  });
});
