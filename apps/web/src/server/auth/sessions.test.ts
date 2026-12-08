import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createSession,
  deleteSession,
  hashToken,
  readSession,
  SESSION_LIFETIME_MS,
} from "./sessions";

const DAY = 24 * 60 * 60 * 1000;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

async function rowFor(token: string) {
  const [row] = await t.db
    .select()
    .from(schema.sessions)
    .where(sql`${schema.sessions.tokenHash} = ${hashToken(token)}`);
  return row;
}

describe("createSession", () => {
  it("stores only the sha-256 of the token, web for 30 days", async () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(t.db, "web", now);
    expect(token).toMatch(/^[\w-]{43}$/); // 32 random bytes, base64url
    expect(expiresAt.getTime()).toBe(now.getTime() + 30 * DAY);
    const row = await rowFor(token);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.tokenHash).not.toContain(token);
    expect(row.client).toBe("web");
    expect(row.expiresAt.getTime()).toBe(expiresAt.getTime());
  });

  it("gives mobile 365 days", async () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const { expiresAt } = await createSession(t.db, "mobile", now);
    expect(expiresAt.getTime()).toBe(now.getTime() + 365 * DAY);
    expect(SESSION_LIFETIME_MS).toEqual({ web: 30 * DAY, mobile: 365 * DAY });
  });
});

describe("readSession", () => {
  it("returns the session for its token, null for an unknown one", async () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const { token } = await createSession(t.db, "mobile", now);
    const session = await readSession(t.db, token, now);
    expect(session).toMatchObject({ client: "mobile" });
    expect(session).not.toHaveProperty("tokenHash");
    expect(await readSession(t.db, "nope", now)).toBeNull();
    expect(await readSession(t.db, "", now)).toBeNull();
  });

  it("is null once expired", async () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(t.db, "web", now);
    expect(await readSession(t.db, token, expiresAt)).toBeNull();
    expect(
      await readSession(t.db, token, new Date(expiresAt.getTime() - 1)),
    ).not.toBeNull();
  });

  it("slides expires_at forward when last renewed more than a day ago", async () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(t.db, "web", now);

    // Within the day: no write.
    const soon = new Date(now.getTime() + DAY - 1000);
    const same = await readSession(t.db, token, soon);
    expect(same?.expiresAt.getTime()).toBe(expiresAt.getTime());
    expect((await rowFor(token)).expiresAt.getTime()).toBe(expiresAt.getTime());

    // After a day: renewed for another 30 days from now.
    const later = new Date(now.getTime() + 2 * DAY);
    const renewed = await readSession(t.db, token, later);
    expect(renewed?.expiresAt.getTime()).toBe(later.getTime() + 30 * DAY);
    const row = await rowFor(token);
    expect(row.expiresAt.getTime()).toBe(later.getTime() + 30 * DAY);
    expect(row.lastSeenAt.getTime()).toBe(later.getTime());
  });
});

describe("deleteSession", () => {
  it("removes the row so the token stops working", async () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const { token } = await createSession(t.db, "web", now);
    await deleteSession(t.db, token);
    expect(await rowFor(token)).toBeUndefined();
    expect(await readSession(t.db, token, now)).toBeNull();
  });
});
