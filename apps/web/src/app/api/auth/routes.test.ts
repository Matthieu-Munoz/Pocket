// The sign-in and session routes (accounts plan, Tasks A2–A4, without the
// redirect flow: both apps post Google's ID token), account deletion, and the
// per-IP and per-user limits, against a test database and a local Google key.
import type { Db } from "@pocket/db";
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  ERROR_MESSAGES,
  type SessionResponse,
  type SignInResponse,
} from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { resetGoogleKeys } from "@/server/auth/google";
import {
  googleClaims,
  jwksBody,
  signIdToken,
  TEST_ANDROID_DEBUG_ID,
  TEST_ANDROID_RELEASE_ID,
  TEST_NONCE,
  TEST_WEB_CLIENT_ID,
  testGoogleKey,
} from "@/server/auth/google-testing";
import { createTestAccount } from "@/server/auth/testing";
import { resetUserBuckets, takeToken } from "@/server/rate/user-bucket";
import { POST as meDelete } from "../me/delete/route";
import { POST as devSignIn } from "./dev/route";
import { POST as googleToken } from "./google/token/route";
import { POST as logout } from "./logout/route";
import { POST as logoutAll } from "./logout-all/route";
import { GET as session } from "./session/route";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const BASE = "http://localhost:3000";
const OWNER = "owner@example.fr";
const key = testGoogleKey("google-1");

let t: TestDb;
let ipCounter = 0;
/** A fresh IP per request, so the per-IP limit only bites where a test means it. */
const freshIp = () => `198.51.100.${++ipCounter % 250}-${ipCounter}`;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(() => {
  vi.stubEnv("GOOGLE_CLIENT_ID", TEST_WEB_CLIENT_ID);
  vi.stubEnv(
    "GOOGLE_ANDROID_CLIENT_IDS",
    `${TEST_ANDROID_RELEASE_ID}, ${TEST_ANDROID_DEBUG_ID}`,
  );
  vi.stubEnv("IP_HASH_SALT", "test-salt");
  vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", `Someone@else.fr, ${OWNER}`);
  vi.stubEnv("POCKET_MAX_USERS", "");
  vi.stubEnv("POCKET_DEV_SIGN_IN", "1");
  resetGoogleKeys();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(jwksBody(key))),
  );
  resetUserBuckets();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // A browser's fetch from the app's own page says where it came from.
      origin: BASE,
      "cf-connecting-ip": freshIp(),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const tokenRequest = (
  claims: Record<string, unknown> = {},
  headers: Record<string, string> = {},
  client: "web" | "mobile" = "mobile",
) =>
  post(
    "/api/auth/google/token",
    {
      idToken: signIdToken(
        key,
        googleClaims(new Date(), { email: OWNER, ...claims }),
      ),
      nonce: TEST_NONCE,
      client,
    },
    headers,
  );

async function count(table: string): Promise<number> {
  const [row] = await t.db.execute<{ n: number }>(
    sql.raw(`select count(*)::int as n from ${table}`),
  );
  return row?.n ?? 0;
}

async function errorOf(response: Response) {
  return ((await response.json()) as { error: { code: string } }).error;
}

describe("POST /api/auth/google/token", () => {
  it("signs the phone in: a token in the body, no cookie, and the session works", async () => {
    const response = await googleToken(
      tokenRequest({ sub: "google-sub-owner" }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    const body = (await response.json()) as SignInResponse;
    expect(body).toMatchObject({
      client: "mobile",
      token: expect.any(String),
      user: { email: OWNER, name: "Matthieu" },
      deletionCancelled: false,
    });

    const me = await session(
      new Request(`${BASE}/api/auth/session`, {
        headers: { Authorization: `Bearer ${body.token}` },
      }),
    );
    expect(me.status).toBe(200);
    expect((await me.json()) as SessionResponse).toEqual({
      client: "mobile",
      expiresAt: body.expiresAt,
      user: body.user,
      deviceId: null,
    });
  });

  it("signs the web in: aud and azp both the web client id, the cookie set, no token in the body", async () => {
    const response = await googleToken(
      tokenRequest(
        {
          sub: "google-sub-owner",
          aud: TEST_WEB_CLIENT_ID,
          azp: TEST_WEB_CLIENT_ID,
        },
        {},
        "web",
      ),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as SignInResponse;
    expect(body).toMatchObject({
      client: "web",
      user: { email: OWNER },
      deletionCancelled: false,
    });
    expect(body.token).toBeUndefined();
    expect(response.headers.get("set-cookie") ?? "").toMatch(
      /^pocket_session=[^;]+; HttpOnly; Secure; SameSite=Lax; Path=\/; /,
    );
  });

  it("refuses a web sign-in whose azp is a phone's client id", async () => {
    for (const azp of [TEST_ANDROID_RELEASE_ID, TEST_ANDROID_DEBUG_ID]) {
      const refused = await googleToken(
        tokenRequest({ sub: "google-sub-owner", azp }, {}, "web"),
      );
      expect(refused.status).toBe(401);
    }
  });

  it("accepts the Android debug client and refuses any other authorized party", async () => {
    const debug = await googleToken(
      tokenRequest({ sub: "google-sub-owner", azp: TEST_ANDROID_DEBUG_ID }),
    );
    expect(debug.status).toBe(200);

    for (const azp of [
      TEST_WEB_CLIENT_ID,
      "other.apps.googleusercontent.com",
    ]) {
      const refused = await googleToken(
        tokenRequest({ sub: "google-sub-owner", azp }),
      );
      expect(refused.status).toBe(401);
      expect(await errorOf(refused)).toEqual({
        code: "unauthorized",
        message: ERROR_MESSAGES.unauthorized,
      });
    }
  });

  it("refuses a phone token whose aud is an Android client id: aud is the web client id", async () => {
    for (const aud of [TEST_ANDROID_RELEASE_ID, TEST_ANDROID_DEBUG_ID]) {
      const refused = await googleToken(
        tokenRequest({ sub: "google-sub-owner", aud, azp: aud }),
      );
      expect(refused.status).toBe(401);
      expect((await errorOf(refused)).code).toBe("unauthorized");
    }
  });

  it("refuses an email outside the allowlist with not_allowed, storing nothing but the attempt", async () => {
    const users = await count("users");
    const attempts = await count("auth_attempts");
    const response = await googleToken(
      tokenRequest({
        sub: "google-sub-stranger",
        email: "stranger@example.fr",
      }),
    );
    expect(response.status).toBe(403);
    expect(await errorOf(response)).toEqual({
      code: "not_allowed",
      message: "Pocket n’accepte pas encore de nouveaux comptes.",
    });
    expect(await count("users")).toBe(users);
    expect(await count("identities")).toBe(users);
    expect(await count("auth_attempts")).toBe(attempts + 1);
    const [last] = await t.db
      .select()
      .from(schema.authAttempts)
      .orderBy(sql`${schema.authAttempts.at} desc`)
      .limit(1);
    expect(last?.ok).toBe(false);
  });

  it("answers full at POCKET_MAX_USERS", async () => {
    vi.stubEnv("POCKET_MAX_USERS", String(await count("users")));
    const response = await googleToken(
      tokenRequest({ sub: "google-sub-new", email: "someone@else.fr" }),
    );
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("full");
  });

  it("refuses a bad body with 400 and a bad token with 401", async () => {
    const bad = await googleToken(
      post("/api/auth/google/token", { idToken: "x", client: "mobile" }),
    );
    expect(bad.status).toBe(400);
    expect((await errorOf(bad)).code).toBe("invalid");

    const expired = await googleToken(
      tokenRequest({ exp: Math.floor(Date.now() / 1000) - 1 }),
    );
    expect(expired.status).toBe(401);
  });

  it("answers server when Google's keys can't be fetched", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => {
      log.mockRestore();
    });
    const response = await googleToken(tokenRequest());
    expect(response.status).toBe(500);
    expect((await errorOf(response)).code).toBe("server");
    expect(log).toHaveBeenCalledOnce();
    expect(typeof log.mock.calls[0]?.[0]).toBe("string");
    expect(log.mock.calls[0]?.[0]).not.toContain("fetch failed");
  });

  it("refuses the 21st attempt from one IP in 15 minutes with 429 and Retry-After", async () => {
    const ip = { "cf-connecting-ip": "203.0.113.99" };
    for (let i = 0; i < 20; i++) {
      const response = await googleToken(
        tokenRequest({ email: "stranger@example.fr" }, ip),
      );
      expect(response.status).toBe(403);
    }
    const refused = await googleToken(tokenRequest({}, ip));
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(890);
    expect(await errorOf(refused)).toEqual({
      code: "rate_limited",
      message: "Trop d’essais. Réessaie dans 15 minutes.",
    });
    // The dev sign-in shares the limit; another IP doesn't.
    const dev = await devSignIn(
      post("/api/auth/dev", { email: "dev@pocket.test", client: "web" }, ip),
    );
    expect(dev.status).toBe(429);
    expect((await googleToken(tokenRequest())).status).toBe(200);
  });
});

describe("one stalled sign-in", () => {
  it("doesn't hold back another IP's sign-in while its body trickles in", async () => {
    let stall: ReadableStreamDefaultController<Uint8Array> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        stall = controller;
        controller.enqueue(new TextEncoder().encode("{"));
      },
    });
    const slow = devSignIn(
      new Request(`${BASE}/api/auth/dev`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": "1000",
          "cf-connecting-ip": "203.0.113.50",
        },
        body,
        duplex: "half",
      } as RequestInit),
    );
    try {
      const owner = await Promise.race([
        googleToken(tokenRequest({ sub: "google-sub-owner" })),
        new Promise<"blocked">((resolve) =>
          setTimeout(() => resolve("blocked"), 2000),
        ),
      ]);
      expect(owner).not.toBe("blocked");
      expect((owner as Response).status).toBe(200);
    } finally {
      stall?.error(new Error("the client went away"));
      await slow.catch(() => {});
    }
  });
});

describe("POST /api/auth/dev", () => {
  it("is 404 without POCKET_DEV_SIGN_IN", async () => {
    vi.stubEnv("POCKET_DEV_SIGN_IN", "");
    const response = await devSignIn(
      post("/api/auth/dev", { email: "dev@pocket.test", client: "web" }),
    );
    expect(response.status).toBe(404);
  });

  it("is 404 in production even with the flag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const users = await count("users");
    const response = await devSignIn(
      post("/api/auth/dev", { email: "dev@pocket.test", client: "mobile" }),
    );
    expect(response.status).toBe(404);
    expect(await count("users")).toBe(users);
  });

  it("signs the web in with the session cookie and no token, the phone with a token", async () => {
    const web = await devSignIn(
      post("/api/auth/dev", { email: "dev@pocket.test", client: "web" }),
    );
    expect(web.status).toBe(200);
    const webBody = (await web.json()) as SignInResponse;
    expect(webBody.token).toBeUndefined();
    expect(webBody.user.email).toBe("dev@pocket.test");
    const cookie = web.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(
      /^pocket_session=[^;]+; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=34560000$/,
    );

    const phone = await devSignIn(
      post("/api/auth/dev", { email: "dev@pocket.test", client: "mobile" }),
    );
    const phoneBody = (await phone.json()) as SignInResponse;
    expect(phoneBody.token).toEqual(expect.any(String));
    expect(phoneBody.user.id).toBe(webBody.user.id);
  });
});

describe("a sign-in that sets the web cookie (login CSRF)", () => {
  const devWeb = { email: "dev@pocket.test", client: "web" };
  const webToken = (headers: Record<string, string>) =>
    tokenRequest(
      {
        sub: "google-sub-owner",
        aud: TEST_WEB_CLIENT_ID,
        azp: TEST_WEB_CLIENT_ID,
      },
      headers,
      "web",
    );
  /** A request without the Origin header `post` adds. */
  function bare(body: string, headers: Record<string, string>): Request {
    return new Request(`${BASE}/api/auth/dev`, {
      method: "POST",
      headers: { "cf-connecting-ip": freshIp(), ...headers },
      body,
    });
  }

  it("refuses another site's Origin with forbidden, and signs no one in", async () => {
    const sessions = await count("sessions");
    const dev = await devSignIn(
      post("/api/auth/dev", devWeb, { origin: "https://evil.example" }),
    );
    expect(dev.status).toBe(403);
    expect(await errorOf(dev)).toMatchObject({ code: "forbidden" });
    expect(dev.headers.get("set-cookie")).toBeNull();
    const google = await googleToken(
      webToken({ origin: "https://evil.example" }),
    );
    expect(google.status).toBe(403);
    expect(google.headers.get("set-cookie")).toBeNull();
    expect(await count("sessions")).toBe(sessions);
  });

  it("counts nothing for another site's posts: the address still signs in", async () => {
    const ip = { "cf-connecting-ip": "203.0.113.55" };
    const before = await count("auth_attempts");
    for (let i = 0; i < 21; i++) {
      const res = await googleToken(
        post("/api/auth/google/token", undefined, {
          ...ip,
          origin: "https://other.example",
          "content-type": "text/plain",
        }),
      );
      expect(res.status).toBe(403);
    }
    expect(await count("auth_attempts")).toBe(before);
    expect((await googleToken(tokenRequest({}, ip))).status).toBe(200);
  });

  it("refuses a form's Content-Type, even when the body is JSON", async () => {
    for (const type of [
      "text/plain",
      "application/x-www-form-urlencoded",
      "multipart/form-data; boundary=x",
    ]) {
      const response = await devSignIn(
        post("/api/auth/dev", devWeb, { "content-type": type }),
      );
      expect(response.status).toBe(403);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  it("without an Origin, refuses unless Sec-Fetch-Site is same-origin or none", async () => {
    const body = JSON.stringify(devWeb);
    const json = { "content-type": "application/json" };
    for (const site of [undefined, "cross-site", "same-site"]) {
      const headers: Record<string, string> = site
        ? { ...json, "sec-fetch-site": site }
        : json;
      const response = await devSignIn(bare(body, headers));
      expect(response.status).toBe(403);
    }
    for (const site of ["same-origin", "none"]) {
      const response = await devSignIn(
        bare(body, { ...json, "sec-fetch-site": site }),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("set-cookie")).toMatch(/^pocket_session=/);
    }
  });

  it("accepts the app's own origin with a JSON body", async () => {
    const dev = await devSignIn(
      post("/api/auth/dev", devWeb, {
        "content-type": "application/json; charset=utf-8",
      }),
    );
    expect(dev.status).toBe(200);
    expect(dev.headers.get("set-cookie")).toMatch(/^pocket_session=/);
    const google = await googleToken(webToken({}));
    expect(google.status).toBe(200);
    expect(google.headers.get("set-cookie")).toMatch(/^pocket_session=/);
  });

  it("leaves the phone alone: no Origin, no Sec-Fetch-Site, a bearer token in the body", async () => {
    const response = await devSignIn(
      bare(JSON.stringify({ email: "dev@pocket.test", client: "mobile" }), {
        "content-type": "application/json",
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(((await response.json()) as SignInResponse).token).toEqual(
      expect.any(String),
    );
  });
});

describe("sessions: GET session, logout, logout-all", () => {
  it("answers 401 without a session", async () => {
    const response = await session(new Request(`${BASE}/api/auth/session`));
    expect(response.status).toBe(401);
  });

  it("logout deletes this session only and clears the cookie", async () => {
    const a = await createTestAccount(t.db);
    const other = await createTestAccount(t.db, { email: "x@example.fr" });
    const response = await logout(
      post("/api/auth/logout", undefined, a.cookie),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(
      /^pocket_session=; .*Max-Age=0$/,
    );
    const again = await session(
      new Request(`${BASE}/api/auth/session`, { headers: a.cookie }),
    );
    expect(again.status).toBe(401);
    const second = await logout(post("/api/auth/logout", undefined, a.cookie));
    expect(second.status).toBe(401);
    expect(second.headers.get("set-cookie")).toMatch(/Max-Age=0$/);
    const still = await session(
      new Request(`${BASE}/api/auth/session`, { headers: other.bearer }),
    );
    expect(still.status).toBe(200);
  });

  it("logout refuses a cookie write from another origin", async () => {
    const a = await createTestAccount(t.db);
    const response = await logout(
      post("/api/auth/logout", undefined, {
        ...a.cookie,
        Origin: "https://evil.example",
      }),
    );
    expect(response.status).toBe(403);
  });

  it("logout-all deletes every session of the user", async () => {
    const first = await googleToken(tokenRequest({ sub: "google-sub-all" }));
    const { token: one } = (await first.json()) as SignInResponse;
    const second = await googleToken(tokenRequest({ sub: "google-sub-all" }));
    const { token: two } = (await second.json()) as SignInResponse;
    const response = await logoutAll(
      post("/api/auth/logout-all", undefined, {
        Authorization: `Bearer ${one}`,
      }),
    );
    expect(response.status).toBe(200);
    for (const token of [one, two]) {
      const check = await session(
        new Request(`${BASE}/api/auth/session`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      );
      expect(check.status).toBe(401);
    }
  });
});

describe("POST /api/me/delete", () => {
  it("is for the Pocket the page names only", async () => {
    const signed = await googleToken(tokenRequest({ sub: "delete-named" }));
    const body = (await signed.json()) as SignInResponse;
    const ask = (pocket: string) =>
      meDelete(
        post("/api/me/delete", undefined, {
          Authorization: `Bearer ${body.token}`,
          "X-Pocket-Id": pocket,
        }),
      );
    const other = await ask("0193a5b2-7c00-7000-8000-00000000dead");
    expect(other.status).toBe(409);
    expect(other.headers.has("set-cookie")).toBe(false);
    expect((await other.json()).error.code).toBe("wrong_pocket");
    const [user] = await t.db
      .select({ deletion: schema.users.deletionRequestedAt })
      .from(schema.users)
      .where(sql`${schema.users.id} = ${body.user.id}`);
    expect(user?.deletion).toBeNull();
    const [pocket] = await t.db
      .select({ id: schema.pocketMembers.pocketId })
      .from(schema.pocketMembers)
      .where(sql`${schema.pocketMembers.userId} = ${body.user.id}`);
    expect((await ask(pocket?.id as string)).status).toBe(200);
  });

  it("rolls back the deletion request if session invalidation fails", async () => {
    const signIn = async () => {
      const result = await googleToken(
        tokenRequest({ sub: "delete-interrupted" }),
      );
      expect(result.status).toBe(200);
      return (await result.json()) as SignInResponse;
    };
    const first = await signIn();
    const second = await signIn();
    const auth = (body: SignInResponse) => ({
      Authorization: `Bearer ${body.token}`,
    });
    const status = async (body: SignInResponse) =>
      (
        await session(
          new Request(`${BASE}/api/auth/session`, { headers: auth(body) }),
        )
      ).status;
    const request = () =>
      meDelete(post("/api/me/delete", undefined, auth(first)));

    // A real database constraint interrupts the second write. The session
    // table stays readable, so the first write cannot fail from our setup.
    await t.db.execute(
      sql`CREATE TABLE held_session (session_id uuid REFERENCES sessions(id))`,
    );
    try {
      await t.db.execute(sql`INSERT INTO held_session
        SELECT id FROM sessions WHERE user_id = ${first.user.id} LIMIT 1`);
      const failed = await request();
      expect(failed.status).toBe(500);
      expect(failed.headers.has("set-cookie")).toBe(false);
      expect(await status(first)).toBe(200);
      expect(await status(second)).toBe(200);
      const [user] = await t.db
        .select({ deletion: schema.users.deletionRequestedAt })
        .from(schema.users)
        .where(sql`${schema.users.id} = ${first.user.id}`);
      expect(user?.deletion).toBeNull();
    } finally {
      await t.db.execute(sql`DROP TABLE held_session`);
    }

    expect((await request()).status).toBe(200);
    expect(await status(first)).toBe(401);
    expect(await status(second)).toBe(401);
  });

  it("marks the deletion, signs every device out, and signing back in cancels it", async () => {
    const first = await googleToken(
      tokenRequest({ sub: "google-sub-leaving" }),
    );
    const body = (await first.json()) as SignInResponse;
    const bearer = { Authorization: `Bearer ${body.token}` };

    const response = await meDelete(post("/api/me/delete", undefined, bearer));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("set-cookie")).toMatch(/Max-Age=0$/);

    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(sql`${schema.users.id} = ${body.user.id}`);
    expect(user?.deletionRequestedAt).toBeInstanceOf(Date);
    const old = await session(
      new Request(`${BASE}/api/auth/session`, { headers: bearer }),
    );
    expect(old.status).toBe(401);

    const back = await googleToken(tokenRequest({ sub: "google-sub-leaving" }));
    expect(((await back.json()) as SignInResponse).deletionCancelled).toBe(
      true,
    );
  });
});

describe("the per-user limit in withViewer", () => {
  it("answers 429 once the user's 300 requests a minute are spent", async () => {
    const a = await createTestAccount(t.db);
    // The bucket refills a token every 200 ms: on a loaded machine the two
    // requests below can take that long, so the clock stands still here.
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    for (let i = 0; i < 299; i++) takeToken(a.userId);
    const last = await session(
      new Request(`${BASE}/api/auth/session`, { headers: a.bearer }),
    );
    expect(last.status).toBe(200);
    const refused = await session(
      new Request(`${BASE}/api/auth/session`, { headers: a.bearer }),
    );
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("1");
    expect((await errorOf(refused)).code).toBe("rate_limited");
  });
});
