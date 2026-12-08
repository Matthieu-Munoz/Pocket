import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession } from "./sessions";

let t: TestDb;
let cookieValue: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "pocket_session" && cookieValue !== undefined
        ? { name, value: cookieValue }
        : undefined,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/server/db", () => ({ getDb: () => t.db }));
const io = vi.fn(async () => {});
vi.mock("next/cache", () => ({ io }));

const { getPageSession, requirePageSession } = await import("./page");

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

describe("requirePageSession", () => {
  it("returns the live session behind the cookie", async () => {
    const { token } = await createSession(t.db, "web");
    cookieValue = token;
    const session = await requirePageSession("/plan");
    expect(session.client).toBe("web");
    expect(await getPageSession()).toMatchObject({ client: "web" });
  });

  it("marks the check as request-time I/O (it reads the clock) under Cache Components", async () => {
    io.mockClear();
    cookieValue = "any";
    await getPageSession();
    expect(io).toHaveBeenCalled();
  });

  it("redirects to login with next and the expired note when the session is gone", async () => {
    cookieValue = "not-a-live-token";
    await expect(requirePageSession("/plan?month=2026-12")).rejects.toThrow(
      "REDIRECT /login?next=%2Fplan%3Fmonth%3D2026-12&expired=1",
    );
  });

  it("redirects without a cookie too, to / by default", async () => {
    cookieValue = undefined;
    expect(await getPageSession()).toBeNull();
    await expect(requirePageSession()).rejects.toThrow(
      "REDIRECT /login?next=%2F&expired=1",
    );
  });
});
