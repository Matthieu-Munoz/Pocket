// The sign-in limit (accounts plan, Task A4; design § Limits): 20 attempts
// per 15 minutes per IP, counted in `auth_attempts` so it survives restarts.
// The IP is kept only as a salted sha-256, and for 24 hours (design §9.1).
// Restored in shape from 8b5fddf's `rate-limit.ts`.
import { createHash } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import { ts } from "@/server/auth/sessions";

const { authAttempts } = schema;

const MINUTE_MS = 60 * 1000;
export const AUTH_ATTEMPTS_MAX = 20;
export const AUTH_WINDOW_MS = 15 * MINUTE_MS;
/** Attempts older than this are deleted as new ones are recorded. */
const KEEP_MS = 24 * 60 * MINUTE_MS;

export type AuthRate = { ok: true } | { ok: false; retryAfterSeconds: number };

export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}\u0000${ip}`).digest("hex");
}

/**
 * The caller's IP: `CF-Connecting-IP` (the Cloudflare tunnel sets it), else
 * the first `X-Forwarded-For`; `unknown` when neither says (one shared
 * bucket, which only a direct local call hits).
 */
export function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0];
  return forwarded?.trim() || "unknown";
}

/**
 * Refused once this IP made 20 attempts in the last 15 minutes, successes
 * included, until the oldest of them leaves the window. Refused attempts are
 * not recorded, so the wait never grows while someone waits it out.
 */
export async function checkAuthRate(
  db: Db,
  ipHash: string,
  now: Date,
): Promise<AuthRate> {
  const since = new Date(now.getTime() - AUTH_WINDOW_MS);
  const recent = await db
    .select({ at: authAttempts.at })
    .from(authAttempts)
    .where(
      sql`${authAttempts.ipHash} = ${ipHash}
        and ${authAttempts.at} > ${ts(since)}
        and ${authAttempts.at} <= ${ts(now)}`,
    )
    .orderBy(sql`${authAttempts.at} desc`)
    .limit(AUTH_ATTEMPTS_MAX);
  const oldest = recent[AUTH_ATTEMPTS_MAX - 1];
  if (!oldest) return { ok: true };
  const waitMs = oldest.at.getTime() + AUTH_WINDOW_MS - now.getTime();
  if (waitMs <= 0) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.ceil(waitMs / 1000) };
}

export async function recordAuthAttempt(
  db: Db,
  ipHash: string,
  ok: boolean,
  now: Date,
): Promise<void> {
  await db
    .delete(authAttempts)
    .where(sql`${authAttempts.at} < ${ts(new Date(now.getTime() - KEEP_MS))}`);
  await db.insert(authAttempts).values({ at: now, ipHash, ok });
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs sign-in attempts one at a time (Pocket is one web process), so a
 * burst can't all pass `checkAuthRate` before any attempt is recorded.
 */
export function serializeAuth<T>(attempt: () => Promise<T>): Promise<T> {
  const run = queue.then(attempt, attempt);
  queue = run.catch(() => {});
  return run;
}
