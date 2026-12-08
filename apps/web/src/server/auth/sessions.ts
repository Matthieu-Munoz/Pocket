// Sessions: an opaque random token held by the client (cookie on web, secure
// storage on Android); the database keeps only its sha-256 (roadmap §2.2).
import { createHash, randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import type { SessionClient } from "@pocket/shared";

const { sessions } = schema;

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
  db: Db,
  client: SessionClient,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = addMs(now, SESSION_LIFETIME_MS[client]);
  // Housekeeping: expired sessions are useless; drop them as new ones arrive.
  await db.delete(sessions).where(sql`${sessions.expiresAt} <= ${ts(now)}`);
  await db.insert(sessions).values({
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

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db
    .delete(sessions)
    .where(sql`${sessions.tokenHash} = ${hashToken(token)}`);
}
