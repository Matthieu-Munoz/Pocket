import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readToken, requireSession, withSession } from "./request";
import { createSession } from "./sessions";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const URL_ = "http://localhost:3000/api/anything";
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
});
afterAll(async () => {
  await t?.drop();
});

describe("readToken", () => {
  it("reads the Bearer token, else the pocket_session cookie", () => {
    const req = (headers: Record<string, string>) =>
      new Request(URL_, { headers });
    expect(readToken(req({ Authorization: "Bearer abc" }))).toBe("abc");
    expect(readToken(req({ Authorization: "bearer  abc " }))).toBe("abc");
    expect(readToken(req({ Cookie: "x=1; pocket_session=def; y=2" }))).toBe(
      "def",
    );
    expect(
      readToken(
        req({ Authorization: "Bearer abc", Cookie: "pocket_session=def" }),
      ),
    ).toBe("abc");
    expect(readToken(req({ Cookie: "not_pocket_session=def" }))).toBeNull();
    expect(readToken(req({ Authorization: "Basic abc" }))).toBeNull();
    expect(readToken(req({ Authorization: "Bearer " }))).toBeNull();
    expect(readToken(req({}))).toBeNull();
  });
});

describe("requireSession", () => {
  it("returns the session for a valid token", async () => {
    const { token } = await createSession(t.db, "mobile");
    const session = await requireSession(
      new Request(URL_, { headers: { Authorization: `Bearer ${token}` } }),
    );
    expect(session.client).toBe("mobile");
  });

  it("throws a 401 Response otherwise", async () => {
    const thrown = await requireSession(new Request(URL_)).catch((e) => e);
    expect(thrown).toBeInstanceOf(Response);
    expect(thrown.status).toBe(401);
    expect(await thrown.json()).toEqual({
      error: {
        code: "unauthorized",
        message: "Ta session a expiré. Reconnecte-toi.",
      },
    });
  });
});

// Next 16 turns only redirect / notFound-style errors thrown from a route
// handler into responses; any other throw, a Response included, becomes a 500.
// So routes wrap their handler with withSession, which returns the 401 instead.
describe("withSession", () => {
  const ctx = { params: Promise.resolve({ id: "42" }) };

  it("returns (never throws) the 401 when there is no session", async () => {
    const handler = vi.fn(() => Response.json({ ok: true }));
    const GET = withSession(handler);
    const res = await GET(new Request(URL_), ctx);
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: "unauthorized",
        message: "Ta session a expiré. Reconnecte-toi.",
      },
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns the 401 for an unknown token", async () => {
    const GET = withSession(() => Response.json({ ok: true }));
    const res = await GET(
      new Request(URL_, { headers: { Authorization: "Bearer nope" } }),
      ctx,
    );
    expect(res.status).toBe(401);
  });

  it("calls the handler with the request, the session and the route context", async () => {
    const { token } = await createSession(t.db, "web");
    const GET = withSession(
      async (
        request: Request,
        session,
        context: { params: Promise<{ id: string }> },
      ) => {
        const { id } = await context.params;
        return Response.json({ id, client: session.client, url: request.url });
      },
    );
    const res = await GET(
      new Request(URL_, { headers: { Cookie: `pocket_session=${token}` } }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "42", client: "web", url: URL_ });
  });

  it("returns a Response the handler throws, and rethrows anything else", async () => {
    const { token } = await createSession(t.db, "mobile");
    const authed = () =>
      new Request(URL_, { headers: { Authorization: `Bearer ${token}` } });

    const thrownResponse = withSession(() => {
      throw Response.json(
        { error: { code: "x", message: "y" } },
        { status: 409 },
      );
    });
    expect((await thrownResponse(authed(), ctx)).status).toBe(409);

    const boom = new Error("boom");
    const thrownError = withSession(() => {
      throw boom;
    });
    await expect(thrownError(authed(), ctx)).rejects.toBe(boom);
  });
});
