// The viewer: who a request speaks for, resolved from its session only
// (accounts plan, Task O3, without tenancy; local-first plan, Lanes and
// contracts). Routes never take a user, Pocket or device id from the client.

import { type Db, schema, sql } from "@pocket/db";
import { deviceVersion } from "@pocket/db/device-version";
import type { Id } from "@pocket/shared";
import { revokeDeviceSessions, type Session } from "./sessions";

export type Viewer = {
  userId: Id;
  pocketId: Id;
  /** The session itself: a write reads it again in its transaction. */
  sessionId: Id;
  /** The device the session registered (`POST devices`); null before it has. */
  deviceId: Id | null;
};

/** A device's `last_seen_at` is written at most once an hour (_Vu aujourd’hui_ needs no more). */
const SEEN_EVERY_MS = 60 * 60 * 1000;

/**
 * The viewer of a live session, or null when it can't have one: the user
 * has no Pocket, or the session's device was revoked or isn't the Pocket's.
 * A null also deletes the session, so the client signs in again; a revoked
 * device's sessions are kept as tombstones (`device_revoked`). More than
 * one membership can't happen at launch (one Pocket per user) and throws.
 */
export async function resolveViewer(
  db: Db,
  session: Session,
  now: Date = new Date(),
  version?: string,
): Promise<Viewer | null> {
  const members = await db
    .select({ pocketId: schema.pocketMembers.pocketId })
    .from(schema.pocketMembers)
    .where(sql`${schema.pocketMembers.userId} = ${session.userId}`);
  if (members.length > 1) {
    throw new Error(`User ${session.userId} has ${members.length} memberships`);
  }
  const pocketId = members[0]?.pocketId;
  if (!pocketId) return drop(db, session);

  if (session.deviceId === null) {
    return {
      userId: session.userId,
      pocketId,
      sessionId: session.id,
      deviceId: null,
    };
  }
  const [device] = await db
    .select({
      pocketId: schema.devices.pocketId,
      revokedAt: schema.devices.revokedAt,
      lastSeenAt: schema.devices.lastSeenAt,
      appVersion: schema.devices.appVersion,
      platform: schema.devices.platform,
    })
    .from(schema.devices)
    .where(sql`${schema.devices.id} = ${session.deviceId}`);
  if (device && device.revokedAt !== null) {
    await revokeDeviceSessions(db, session.deviceId, now);
    return null;
  }
  if (!device || device.pocketId !== pocketId) return drop(db, session);
  const reported =
    device.platform === "web" ? process.env.APP_VERSION : version;
  const appVersion = deviceVersion(device.platform, reported) ?? undefined;
  if (
    now.getTime() - device.lastSeenAt.getTime() >= SEEN_EVERY_MS ||
    (appVersion && appVersion !== device.appVersion)
  ) {
    await db
      .update(schema.devices)
      .set({ lastSeenAt: now, appVersion })
      .where(sql`${schema.devices.id} = ${session.deviceId}`);
  }
  return {
    userId: session.userId,
    pocketId,
    sessionId: session.id,
    deviceId: session.deviceId,
  };
}

async function drop(db: Db, session: Session): Promise<null> {
  await db
    .delete(schema.sessions)
    .where(sql`${schema.sessions.id} = ${session.id}`);
  return null;
}
