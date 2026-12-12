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

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Refused once this IP made 20 attempts in the last 15 minutes, successes
 * included, until the oldest of them leaves the window. Refused attempts are
 * not recorded, so the wait never grows while someone waits it out. Attempts
 * stamped a little after `now` (a concurrent request's clock) count too.
 */
export async function checkAuthRate(
  db: Db | Tx,
  ipHash: string,
  now: Date,
): Promise<AuthRate> {
  const since = new Date(now.getTime() - AUTH_WINDOW_MS);
  const recent = await db
    .select({ at: authAttempts.at })
    .from(authAttempts)
    .where(
      sql`${authAttempts.ipHash} = ${ipHash} and ${authAttempts.at} > ${ts(since)}`,
    )
    .orderBy(sql`${authAttempts.at} desc`)
    .limit(AUTH_ATTEMPTS_MAX);
  const oldest = recent[AUTH_ATTEMPTS_MAX - 1];
  if (!oldest) return { ok: true };
  const waitMs = oldest.at.getTime() + AUTH_WINDOW_MS - now.getTime();
  if (waitMs <= 0) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.ceil(waitMs / 1000) };
}

async function insertAttempt(
  db: Db | Tx,
  ipHash: string,
  ok: boolean,
  now: Date,
): Promise<string> {
  await db
    .delete(authAttempts)
    .where(sql`${authAttempts.at} < ${ts(new Date(now.getTime() - KEEP_MS))}`);
  const [row] = await db
    .insert(authAttempts)
    .values({ at: now, ipHash, ok })
    .returning({ id: authAttempts.id });
  if (!row) throw new Error("auth_attempts: insert failed");
  return row.id;
}

export async function recordAuthAttempt(
  db: Db,
  ipHash: string,
  ok: boolean,
  now: Date,
): Promise<void> {
  await insertAttempt(db, ipHash, ok, now);
}

export type AuthClaim =
  | { ok: true; id: string }
  | { ok: false; retryAfterSeconds: number };

/**
 * Checks the limit and records the attempt (as failed) in one step, under a
 * lock on this IP's hash only, so a burst can't all pass the check before any
 * attempt is recorded. The lock is held for two short queries: nothing that
 * waits on the client or on Google runs under it, and other IPs never wait.
 */
export async function claimAuthAttempt(
  db: Db,
  ipHash: string,
  now: Date,
): Promise<AuthClaim> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`pocket/auth-attempts|${ipHash}`}, 0))`,
    );
    const rate = await checkAuthRate(tx, ipHash, now);
    if (!rate.ok) return rate;
    return {
      ok: true as const,
      id: await insertAttempt(tx, ipHash, false, now),
    };
  });
}

/** Marks a claimed attempt as a success once the sign-in went through. */
export async function settleAuthAttempt(
  db: Db,
  id: string,
  ok: boolean,
): Promise<void> {
  await db
    .update(authAttempts)
    .set({ ok })
    .where(sql`${authAttempts.id} = ${id}`);
}
