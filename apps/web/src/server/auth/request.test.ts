// withViewer: the session, the viewer, the body cap and the errors every
// local-first route shares (accounts plan, Task O3; restored from 8b5fddf).
import type { Db } from "@pocket/db";
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { notFound } from "@/server/api";
import {
  clearedSessionCookie,
  readToken,
  requireViewer,
  sessionCookie,
  withViewer,
} from "./request";
import { hashToken } from "./sessions";
import { createTestAccount, type TestAccount } from "./testing";
import type { Viewer } from "./viewer";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const URL_ = "http://localhost:3000/api/anything";
const EXPIRED = {
  error: {
    code: "unauthorized",
    message:
      "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
  },
};
let t: TestDb;
let a: TestAccount;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  a = await createTestAccount(t.db, { client: "mobile" });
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

describe("requireViewer", () => {
  it("returns the viewer for a valid token", async () => {
    const viewer = await requireViewer(
      new Request(URL_, { headers: a.bearer }),
    );
    expect(viewer).toEqual({
      userId: a.userId,
      pocketId: a.pocketId,
      sessionId: a.sessionId,
      deviceId: null,
    });
  });

  it("throws the 401 Response otherwise", async () => {
    const thrown = await requireViewer(new Request(URL_)).catch((e) => e);
    expect(thrown).toBeInstanceOf(Response);
    expect(thrown.status).toBe(401);
    expect(await thrown.json()).toEqual(EXPIRED);
  });
});

// Next 16 turns only redirect / notFound-style errors thrown from a route
// handler into responses; any other throw, a Response included, becomes a 500.
describe("withViewer", () => {
  const ctx = { params: Promise.resolve({ id: "42" }) };

  it("answers 401 (never throws) without a session, and never calls the handler", async () => {
    const handler = vi.fn(() => Response.json({ ok: true }));
    const GET = withViewer(handler);
    const res = await GET(new Request(URL_), ctx);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(EXPIRED);
    const unknown = await GET(
      new Request(URL_, { headers: { Authorization: "Bearer nope" } }),
      ctx,
    );
    expect(unknown.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("calls the handler with the request, the viewer and the route context", async () => {
    const b = await createTestAccount(t.db, {
      device: { platform: "web", label: "Firefox sur Mac" },
    });
    const GET = withViewer(
      async (
        request: Request,
        viewer: Viewer,
        context: { params: Promise<{ id: string }> },
      ) => {
        const { id } = await context.params;
        return Response.json({ id, viewer, url: request.url });
      },
    );
    const res = await GET(new Request(URL_, { headers: b.cookie }), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "42",
      viewer: {
        userId: b.userId,
        pocketId: b.pocketId,
        sessionId: b.sessionId,
        deviceId: b.deviceId,
      },
      url: URL_,
    });
  });

  it("a user without membership: 401, and the session is gone", async () => {
    const c = await createTestAccount(t.db);
    await t.db
      .delete(schema.pocketMembers)
      .where(sql`${schema.pocketMembers.userId} = ${c.userId}`);
    const res = await withViewer(() => Response.json({ ok: true }))(
      new Request(URL_, { headers: c.bearer }),
    );
    expect(res.status).toBe(401);
    const left = await t.db
      .select()
      .from(schema.sessions)
      .where(sql`${schema.sessions.tokenHash} = ${hashToken(c.token)}`);
    expect(left).toHaveLength(0);
  });

  it("refuses a body over 1 MB with 413 too_large, by its length or by reading it", async () => {
    const handler = vi.fn(() => Response.json({ ok: true }));
    const POST = withViewer(handler);
    const big = "x".repeat(2 * 1024 * 1024);
    const declared = await POST(
      new Request(URL_, { method: "POST", headers: a.bearer, body: big }),
    );
    expect(declared.status).toBe(413);
    expect((await declared.json()).error.code).toBe("too_large");

    // A chunked body says no length: it is counted as it's read.
    const chunk = new TextEncoder().encode("y".repeat(256 * 1024));
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 8) return controller.close();
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const chunked = await POST(
      new Request(URL_, {
        method: "POST",
        headers: a.bearer,
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(chunked.status).toBe(413);
    expect(handler).not.toHaveBeenCalled();
  });

  it("lets a body under 1 MB through, readable by the handler", async () => {
    const POST = withViewer(async (request: Request) =>
      Response.json({ echo: await request.json() }),
    );
    const res = await POST(
      new Request(URL_, {
        method: "POST",
        headers: { ...a.bearer, "Content-Type": "application/json" },
        body: JSON.stringify({ records: ["x".repeat(1000)] }),
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).echo.records[0]).toHaveLength(1000);
  });

  it("answers a thrown ServiceError or Response, and anything else with the generic 500", async () => {
    const authed = () => new Request(URL_, { headers: a.bearer });
    const missing = withViewer(() => {
      throw notFound();
    });
    const res = await missing(authed());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "not_found", message: "Cet élément n’existe plus" },
    });

    const thrownResponse = withViewer(() => {
      throw Response.json(
        { error: { code: "x", message: "y" } },
        { status: 409 },
      );
    });
    expect((await thrownResponse(authed())).status).toBe(409);

    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrownError = withViewer(() => {
      throw new Error("boom");
    });
    const failed = await thrownError(authed());
    expect(failed.status).toBe(500);
    expect((await failed.json()).error.code).toBe("server");
    expect(String(logged.mock.calls[0]?.[0])).not.toContain("boom");
    logged.mockRestore();
  });
});

describe("withViewer's answers", () => {
  it("are kept by no cache, errors included; a handler's own rule stays", async () => {
    const cache = async (headers: HeadersInit, own?: HeadersInit) => {
      const GET = withViewer(() => Response.json({}, { headers: own }));
      const res = await GET(new Request(URL_, { headers }));
      return res.headers.get("cache-control");
    };
    expect(await cache(a.bearer)).toBe("private, no-store");
    expect(await cache({})).toBe("private, no-store");
    expect(await cache(a.bearer, { "Cache-Control": "no-store" })).toBe(
      "no-store",
    );
  });

  it("does nothing for a request its client already gave up", async () => {
    const handler = vi.fn(() => Response.json({}));
    const res = await withViewer(handler)(
      new Request(URL_, { headers: a.bearer, signal: AbortSignal.abort() }),
    );
    expect(res.status).toBe(499);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("the session cookie", () => {
  it("is HttpOnly, Secure, SameSite=Lax, for the whole site, 400 days; cleared with Max-Age=0", () => {
    expect(sessionCookie("tok")).toBe(
      "pocket_session=tok; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=34560000",
    );
    expect(clearedSessionCookie()).toBe(
      "pocket_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
    );
  });
});
