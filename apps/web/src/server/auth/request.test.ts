import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readToken, requireSession } from "./request";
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
