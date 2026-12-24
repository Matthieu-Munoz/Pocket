// Sessions: an opaque random token held by the client (cookie on the web,
// secure storage on Android); the database keeps only its sha-256. A session
// belongs to a user and, once the device registers (`POST devices`), to that
// device. Restored from 8b5fddf (accounts plan, Task O3).
import { createHash, randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import type { Id, SessionClient } from "@pocket/shared";
import { setDeadlines } from "@/server/deadlines";

const { revokedSessions, sessions } = schema;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sliding lifetimes: web 30 days, mobile 365 days. */
export const SESSION_LIFETIME_MS = {
  web: 30 * DAY_MS,
  mobile: 365 * DAY_MS,
} as const satisfies Record<SessionClient, number>;

/** A session is renewed (and `last_seen_at` written) at most once a day. */
const RENEW_AFTER_MS = DAY_MS;

export type Session = Omit<typeof sessions.$inferSelect, "tokenHash">;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const addMs = (date: Date, ms: number) => new Date(date.getTime() + ms);

/** A Date as a timestamptz parameter (raw `sql` params skip the column encoder). */
export const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

export async function createSession(
  db: Db | Tx,
  userId: Id,
  client: SessionClient,
  now: Date = new Date(),
  deviceId: Id | null = null,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = addMs(now, SESSION_LIFETIME_MS[client]);
  // Housekeeping: expired sessions are useless; drop them as new ones arrive.
  await db.delete(sessions).where(sql`${sessions.expiresAt} <= ${ts(now)}`);
  await db.insert(sessions).values({
    userId,
    deviceId,
    tokenHash: hashToken(token),
    client,
    expiresAt,
    lastSeenAt: now,
  });
  return { token, expiresAt };
}

/** The live session for `token`, or null. Slides `expires_at` forward when the last renewal is more than a day old. */
export async function readSession(
  db: Db,
  token: string,
  now: Date = new Date(),
): Promise<Session | null> {
  if (!token) return null;
  const row = await db.query.sessions.findFirst({
    where: (s, { and, eq, gt }) =>
      and(eq(s.tokenHash, hashToken(token)), gt(s.expiresAt, now)),
  });
  if (!row) return null;
  const { tokenHash: _, ...session } = row;

  if (now.getTime() - session.lastSeenAt.getTime() < RENEW_AFTER_MS) {
    return session;
  }
  const expiresAt = addMs(now, SESSION_LIFETIME_MS[session.client]);
  await db
    .update(sessions)
    .set({ expiresAt, lastSeenAt: now })
    .where(sql`${sessions.id} = ${session.id}`);
  return { ...session, expiresAt, lastSeenAt: now };
}

/** Ties a session to the device it just registered (`POST devices`). */
export async function setSessionDevice(
  db: Db,
  sessionId: Id,
  deviceId: Id,
): Promise<void> {
  await db
    .update(sessions)
    .set({ deviceId })
    .where(sql`${sessions.id} = ${sessionId}`);
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db
    .delete(sessions)
    .where(sql`${sessions.tokenHash} = ${hashToken(token)}`);
}

/** Every session of a user: _Se déconnecter partout_, an account deletion. */
export async function deleteUserSessions(
  db: Db | Tx,
  userId: Id,
): Promise<void> {
  // The account's row first, as a device's removal does: two requests that
  // end several of its sessions take turns.
  await db.transaction(async (tx) => {
    await setDeadlines(tx);
    await tx.execute(
      sql`select 1 from ${schema.users} where ${schema.users.id} = ${userId} for update`,
    );
    await tx.delete(sessions).where(sql`${sessions.userId} = ${userId}`);
  });
}

/** Every session of a device: a revoke (design §6.6) cuts it off at once. */
export async function deleteDeviceSessions(
  db: Db,
  deviceId: Id,
): Promise<void> {
  await db.delete(sessions).where(sql`${sessions.deviceId} = ${deviceId}`);
}

/**
 * A revoke (design §6.6): every session of the device goes at once, and the
 * hash of each token is kept until it would have expired (`revoked_sessions`),
 * so the device's next request answers 401 `device_revoked`. Nothing kept
 * lets a request act. Tombstones past their expiry go on the way.
 */
export async function revokeDeviceSessions(
  db: Db | Tx,
  deviceId: Id,
  now: Date = new Date(),
): Promise<void> {
  await db.execute(
    sql`insert into ${revokedSessions} (token_hash, device_id, expires_at)
      select token_hash, device_id, expires_at from ${sessions}
      where device_id = ${deviceId} and expires_at > ${now.toISOString()}::timestamptz
      on conflict (token_hash) do nothing`,
  );
  await db
    .delete(revokedSessions)
    .where(
      sql`${revokedSessions.expiresAt} <= ${now.toISOString()}::timestamptz`,
    );
  await db.delete(sessions).where(sql`${sessions.deviceId} = ${deviceId}`);
}

/** Whether `token` was a session of a device since revoked (and would still be live). */
export async function revokedToken(
  db: Db,
  token: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!token) return false;
  const [row] = await db
    .select({ deviceId: revokedSessions.deviceId })
    .from(revokedSessions)
    .where(
      sql`${revokedSessions.tokenHash} = ${hashToken(token)} and ${revokedSessions.expiresAt} > ${now.toISOString()}::timestamptz`,
    );
  return row !== undefined;
}
