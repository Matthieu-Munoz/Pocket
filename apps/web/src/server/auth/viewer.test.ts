// The viewer seam (accounts plan, Task O3; local-first `Viewer` with a
// device): who is asking, resolved from the session, never from the client.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashToken, readSession } from "./sessions";
import { createTestAccount } from "./testing";
import { resolveViewer } from "./viewer";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

const sessionRow = async (token: string) =>
  (
    await t.db
      .select()
      .from(schema.sessions)
      .where(sql`${schema.sessions.tokenHash} = ${hashToken(token)}`)
  )[0];

async function viewerFor(token: string, now?: Date) {
  const session = await readSession(t.db, token, now);
  if (!session) throw new Error("no session");
  return resolveViewer(t.db, session, now);
}

describe("resolveViewer", () => {
  it("gives the user, their Pocket and no device before one registers", async () => {
    const a = await createTestAccount(t.db);
    expect(await viewerFor(a.token)).toEqual({
      userId: a.userId,
      pocketId: a.pocketId,
      sessionId: a.sessionId,
      deviceId: null,
    });
  });

  it("gives the session's device once registered", async () => {
    const a = await createTestAccount(t.db, {
      device: { platform: "android", label: "Pixel 8" },
    });
    expect(await viewerFor(a.token)).toEqual({
      userId: a.userId,
      pocketId: a.pocketId,
      sessionId: a.sessionId,
      deviceId: a.deviceId,
    });
  });

  it("a user without a Pocket: null, and the session is deleted", async () => {
    const a = await createTestAccount(t.db);
    await t.db
      .delete(schema.pocketMembers)
      .where(sql`${schema.pocketMembers.userId} = ${a.userId}`);
    expect(await viewerFor(a.token)).toBeNull();
    expect(await sessionRow(a.token)).toBeUndefined();
  });

  it("a revoked device: null, and the session is deleted", async () => {
    const a = await createTestAccount(t.db, {
      device: { platform: "web", label: "Firefox sur Mac" },
    });
    await t.db
      .update(schema.devices)
      .set({ revokedAt: new Date() })
      .where(sql`${schema.devices.id} = ${a.deviceId}`);
    expect(await viewerFor(a.token)).toBeNull();
    expect(await sessionRow(a.token)).toBeUndefined();
  });

  it("a device of another Pocket: null, and the session is deleted", async () => {
    const a = await createTestAccount(t.db);
    const b = await createTestAccount(t.db, {
      device: { platform: "android", label: "Pixel 6" },
    });
    await t.db
      .update(schema.sessions)
      .set({ deviceId: b.deviceId })
      .where(sql`${schema.sessions.tokenHash} = ${hashToken(a.token)}`);
    expect(await viewerFor(a.token)).toBeNull();
    expect(await sessionRow(a.token)).toBeUndefined();
  });

  it("two memberships is a bug, not a guess", async () => {
    const a = await createTestAccount(t.db);
    const b = await createTestAccount(t.db);
    await t.db
      .insert(schema.pocketMembers)
      .values({ pocketId: b.pocketId, userId: a.userId });
    await expect(viewerFor(a.token)).rejects.toThrow(/membership/);
  });

  it("marks the device seen, at most once an hour", async () => {
    const start = new Date("2026-12-12T08:00:00Z");
    const a = await createTestAccount(t.db, {
      device: { platform: "android", label: "Pixel 8" },
      now: start,
    });
    await t.db
      .update(schema.devices)
      .set({ lastSeenAt: start })
      .where(sql`${schema.devices.id} = ${a.deviceId}`);
    const seen = async () =>
      (
        await t.db
          .select({ at: schema.devices.lastSeenAt })
          .from(schema.devices)
          .where(sql`${schema.devices.id} = ${a.deviceId}`)
      )[0]?.at.getTime();

    await viewerFor(a.token, new Date(start.getTime() + 30 * 60_000));
    expect(await seen()).toBe(start.getTime());
    const later = new Date(start.getTime() + 2 * 60 * 60_000);
    await viewerFor(a.token, later);
    expect(await seen()).toBe(later.getTime());
  });
});
