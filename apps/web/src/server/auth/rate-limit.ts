// Login rate limit (roadmap §2.2): 5 failures in 15 minutes → 5 minutes of
// lockout. Counted from `login_attempts`, so it survives restarts.
import { type Db, schema, sql } from "@pocket/db";
import { ts } from "./sessions";

const { loginAttempts } = schema;

const MINUTE_MS = 60 * 1000;
export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MS = 15 * MINUTE_MS;
export const LOCKOUT_MS = 5 * MINUTE_MS;
/** Attempts older than this are deleted as new ones are recorded. */
const KEEP_MS = 24 * 60 * MINUTE_MS;

export type LoginRate = { ok: true } | { ok: false; retryAfterSeconds: number };

/**
 * Locked while the latest failure is less than 5 minutes old and is at least
 * the 5th failure in the last 15 minutes (a success resets the count).
 * Attempts refused by the lock are not recorded, so the wait never grows
 * while the owner waits it out.
 */
export async function checkLoginRate(db: Db, now: Date): Promise<LoginRate> {
  const since = new Date(now.getTime() - FAILURE_WINDOW_MS);
  const lastSuccess = db
    .select({ at: sql`max(${loginAttempts.at})` })
    .from(loginAttempts)
    .where(sql`${loginAttempts.ok} and ${loginAttempts.at} <= ${ts(now)}`);
  const failures = await db
    .select({ at: loginAttempts.at })
    .from(loginAttempts)
    .where(
      sql`not ${loginAttempts.ok}
        and ${loginAttempts.at} > ${ts(since)}
        and ${loginAttempts.at} <= ${ts(now)}
        and ${loginAttempts.at} > coalesce((${lastSuccess}), '-infinity'::timestamptz)`,
    )
    .orderBy(sql`${loginAttempts.at} desc`)
    .limit(MAX_FAILURES);

  if (failures.length < MAX_FAILURES) return { ok: true };
  const lockedUntil = failures[0].at.getTime() + LOCKOUT_MS;
  const waitMs = lockedUntil - now.getTime();
  if (waitMs <= 0) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.ceil(waitMs / 1000) };
}

export async function recordLoginAttempt(
  db: Db,
  ok: boolean,
  now: Date,
): Promise<void> {
  await db
    .delete(loginAttempts)
    .where(sql`${loginAttempts.at} < ${ts(new Date(now.getTime() - KEEP_MS))}`);
  await db.insert(loginAttempts).values({ at: now, ok });
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs login attempts one at a time (Pocket is one web process), so parallel
 * guesses can't all pass `checkLoginRate` before any failure is recorded.
 */
export function serializeLogins<T>(attempt: () => Promise<T>): Promise<T> {
  const run = queue.then(attempt, attempt);
  queue = run.catch(() => {});
  return run;
}
