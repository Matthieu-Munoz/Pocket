// What `POST auth/google/token` and `POST auth/dev` share (accounts plan,
// Tasks A2 and A4): the Origin checks and the body cap, the per-IP limit,
// signIn, and the answer: the web gets the `pocket_session` cookie and no
// token, the phone gets the token in the body.
import "server-only";
import {
  ERROR_MESSAGES,
  ERROR_STATUS,
  type SessionClient,
  type SignInResponse,
  signInResponseSchema,
} from "@pocket/shared";
import { connection } from "next/server";
import { ServiceError, serverError } from "@/server/api";
import { getDb } from "@/server/db";
import { env } from "@/server/env";
import {
  claimAuthAttempt,
  clientIp,
  hashIp,
  settleAuthAttempt,
} from "@/server/rate/auth-attempts";
import { rateLimited } from "@/server/rate/rate-limited";
import { InvalidGoogleToken } from "./google";
import {
  apiError,
  bodyExceeds,
  forbidden,
  hasForeignOrigin,
  isCrossOriginCookieWrite,
  isSameOriginJsonRequest,
  privateAnswer,
  sessionCookie,
  tooLarge,
  unauthorized,
} from "./request";
import { type IdentityInput, signIn } from "./sign-in";

export type ResolvedSignIn = { identity: IdentityInput; client: SessionClient };

/**
 * Runs one sign-in attempt. `resolve` turns the JSON body into an identity
 * (parsing it, verifying Google's token) and may throw a ServiceError (400),
 * InvalidGoogleToken (401) or GoogleUnavailable (500). A request another
 * site's page sends is refused first and counts for nothing: only the app's
 * own page and the phone (no `Origin`) spend an address's attempts. Every attempt the
 * limit lets through is recorded, refused or not. The limit is checked and
 * the attempt recorded in one step, before the body is read; nothing waits
 * on another attempt, so a stalled client only holds its own request.
 */
export async function signInRoute(
  request: Request,
  resolve: (body: unknown) => Promise<ResolvedSignIn>,
): Promise<Response> {
  if (isCrossOriginCookieWrite(request) || hasForeignOrigin(request)) {
    return forbidden();
  }
  await connection();
  if (await bodyExceeds(request)) return tooLarge();

  const db = getDb();
  const ipHash = hashIp(clientIp(request), env.IP_HASH_SALT);
  const now = new Date();
  const claim = await claimAuthAttempt(db, ipHash, now);
  if (!claim.ok) return rateLimited(claim.retryAfterSeconds);

  let ok = false;
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = undefined;
    }
    const { identity, client } = await resolve(body);
    // The cookie only goes to the app's own page (login CSRF); the phone's
    // token comes back in the body, which another site can't read.
    if (client === "web" && !isSameOriginJsonRequest(request)) {
      return forbidden();
    }
    const result = await signIn(
      db,
      identity,
      client,
      {
        allowlist: env.POCKET_SIGNUP_ALLOWLIST,
        maxUsers: env.POCKET_MAX_USERS,
      },
      now,
    );
    if (!result.ok) {
      return apiError(
        ERROR_STATUS[result.reason],
        result.reason,
        ERROR_MESSAGES[result.reason],
      );
    }
    ok = true;
    const response: SignInResponse = signInResponseSchema.parse({
      client,
      token: client === "mobile" ? result.token : undefined,
      expiresAt: result.expiresAt.toISOString(),
      user: result.user,
      deletionCancelled: result.deletionCancelled,
    });
    return privateAnswer(
      Response.json(
        response,
        client === "web"
          ? { headers: { "Set-Cookie": sessionCookie(result.token) } }
          : undefined,
      ),
    );
  } catch (error) {
    if (error instanceof ServiceError) {
      return apiError(error.status, error.code, error.message);
    }
    if (error instanceof InvalidGoogleToken) return unauthorized();
    // Keep provider failure causes and identity insert parameters private.
    return serverError(error);
  } finally {
    if (ok) await settleAuthAttempt(db, claim.id, true);
  }
}
