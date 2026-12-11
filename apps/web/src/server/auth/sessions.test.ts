// Sessions per user (accounts plan, Task O3; restored from 8b5fddf and tied
// to a user and, once registered, a device).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createSession,
  deleteDeviceSessions,
  deleteSession,
  deleteUserSessions,
  hashToken,
  readSession,
  SESSION_LIFETIME_MS,
  setSessionDevice,
} from "./sessions";
import { createTestAccount } from "./testing";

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
  it("stores only the sha-256 of the token, for its user, web for 30 days", async () => {
    const { userId } = await createTestAccount(t.db, { session: false });
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(t.db, userId, "web", now);
    expect(token).toMatch(/^[\w-]{43}$/); // 32 random bytes, base64url
    expect(expiresAt.getTime()).toBe(now.getTime() + 30 * DAY);
    const row = await rowFor(token);
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.tokenHash).not.toContain(token);
    expect(row?.userId).toBe(userId);
    expect(row?.deviceId).toBeNull();
    expect(row?.client).toBe("web");
    expect(row?.expiresAt.getTime()).toBe(expiresAt.getTime());
  });

  it("gives mobile 365 days, and can tie the session to a device", async () => {
    const { userId, deviceId } = await createTestAccount(t.db, {
      session: false,
      device: { platform: "android", label: "Pixel 8" },
    });
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(
      t.db,
      userId,
      "mobile",
      now,
      deviceId,
    );
    expect(expiresAt.getTime()).toBe(now.getTime() + 365 * DAY);
    expect(SESSION_LIFETIME_MS).toEqual({ web: 30 * DAY, mobile: 365 * DAY });
    expect((await rowFor(token))?.deviceId).toBe(deviceId);
  });
});

describe("readSession", () => {
  it("returns the session with its user, null for an unknown token", async () => {
    const { userId } = await createTestAccount(t.db, { session: false });
    const now = new Date("2026-12-10T08:00:00Z");
    const { token } = await createSession(t.db, userId, "mobile", now);
    const session = await readSession(t.db, token, now);
    expect(session).toMatchObject({ client: "mobile", userId, deviceId: null });
    expect(session).not.toHaveProperty("tokenHash");
    expect(await readSession(t.db, "nope", now)).toBeNull();
    expect(await readSession(t.db, "", now)).toBeNull();
  });

  it("is null once expired", async () => {
    const { userId } = await createTestAccount(t.db, { session: false });
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(t.db, userId, "web", now);
    expect(await readSession(t.db, token, expiresAt)).toBeNull();
    expect(
      await readSession(t.db, token, new Date(expiresAt.getTime() - 1)),
    ).not.toBeNull();
  });

  it("slides expires_at forward when last renewed more than a day ago", async () => {
    const { userId } = await createTestAccount(t.db, { session: false });
    const now = new Date("2026-12-10T08:00:00Z");
    const { token, expiresAt } = await createSession(t.db, userId, "web", now);

    // Within the day: no write.
    const soon = new Date(now.getTime() + DAY - 1000);
    const same = await readSession(t.db, token, soon);
    expect(same?.expiresAt.getTime()).toBe(expiresAt.getTime());
    expect((await rowFor(token))?.expiresAt.getTime()).toBe(
      expiresAt.getTime(),
    );

    // After a day: renewed for another 30 days from now.
    const later = new Date(now.getTime() + 2 * DAY);
    const renewed = await readSession(t.db, token, later);
    expect(renewed?.expiresAt.getTime()).toBe(later.getTime() + 30 * DAY);
    const row = await rowFor(token);
    expect(row?.expiresAt.getTime()).toBe(later.getTime() + 30 * DAY);
    expect(row?.lastSeenAt.getTime()).toBe(later.getTime());
  });
});

describe("tying and deleting sessions", () => {
  it("setSessionDevice ties a session to the device it registered", async () => {
    const a = await createTestAccount(t.db, {
      device: { platform: "web", label: "Firefox sur Mac" },
      bindSession: false,
    });
    const before = await readSession(t.db, a.token);
    expect(before?.deviceId).toBeNull();
    if (!before || !a.deviceId) throw new Error("no session or device");
    await setSessionDevice(t.db, before.id, a.deviceId);
    expect((await readSession(t.db, a.token))?.deviceId).toBe(a.deviceId);
  });

  it("deleteSession removes one session; the user's other sessions stay", async () => {
    const a = await createTestAccount(t.db);
    const other = await createSession(t.db, a.userId, "mobile");
    await deleteSession(t.db, a.token);
    expect(await rowFor(a.token)).toBeUndefined();
    expect(await readSession(t.db, a.token)).toBeNull();
    expect(await readSession(t.db, other.token)).not.toBeNull();
  });

  it("deleteUserSessions removes every session of the user, no one else's", async () => {
    const a = await createTestAccount(t.db);
    const b = await createTestAccount(t.db, { email: "b@example.fr" });
    const second = await createSession(t.db, a.userId, "mobile");
    await deleteUserSessions(t.db, a.userId);
    expect(await readSession(t.db, a.token)).toBeNull();
    expect(await readSession(t.db, second.token)).toBeNull();
    expect(await readSession(t.db, b.token)).not.toBeNull();
  });

  it("deleteDeviceSessions removes the device's sessions only (a revoke)", async () => {
    const a = await createTestAccount(t.db, {
      device: { platform: "android", label: "Pixel 6" },
    });
    const web = await createSession(t.db, a.userId, "web");
    if (!a.deviceId) throw new Error("no device");
    await deleteDeviceSessions(t.db, a.deviceId);
    expect(await readSession(t.db, a.token)).toBeNull();
    expect(await readSession(t.db, web.token)).not.toBeNull();
    const left = await t.db
      .select()
      .from(schema.sessions)
      .where(sql`${schema.sessions.userId} = ${a.userId}`);
    expect(left).toHaveLength(1);
  });
});
