// Reading the session off a request, and the auth responses the route
// handlers share. Every /api route except auth/login and health is wrapped in
// withSession (roadmap §2.4):
//
//   export const GET = withSession(async (request, session, ctx: RouteContext<"/api/lines/[id]">) => { … });
//
// Never let requireSession's thrown 401 escape a route handler: Next 16 only
// turns redirect() / notFound()-style errors into responses and answers any
// other throw, a Response included, with an empty 500.
import "server-only";
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  SESSION_COOKIE,
} from "@pocket/shared";
import { getDb } from "@/server/db";
import { readSession, type Session } from "./sessions";

/** `{ error: { code, message } }` with the given status. */
export function apiError(
  status: number,
  code: string,
  message: string,
  headers?: HeadersInit,
): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers });
}

export function unauthorized(headers?: HeadersInit): Response {
  return apiError(401, "unauthorized", ERROR_MESSAGES.unauthorized, headers);
}

function bearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(auth);
  return match ? match[1] : null;
}

function cookieToken(request: Request): string | null {
  const cookies = request.headers.get("cookie");
  if (!cookies) return null;
  for (const pair of cookies.split(";")) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    if (pair.slice(0, eq).trim() !== SESSION_COOKIE) continue;
    const value = pair.slice(eq + 1).trim();
    if (value) return value;
  }
  return null;
}

/** The session token: `Authorization: Bearer <token>` (mobile) first, else the `pocket_session` cookie (web). */
export function readToken(request: Request): string | null {
  return bearerToken(request) ?? cookieToken(request);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Developer-only (roadmap §2.5): a browser shows no message for it. */
const FORBIDDEN_MESSAGE = "Cross-origin request refused";

/** The first value of a header a proxy may have appended to (`a, b`). */
function firstValue(request: Request, name: string): string | null {
  const value = request.headers.get(name)?.split(",")[0]?.trim();
  return value ? value : null;
}

/**
 * The origin the browser sees. Not `request.url`: Next 16 builds it from the
 * server's bind address (`http://0.0.0.0:3000` in the container), not from
 * `Host`. Behind the tunnel the public origin is in `X-Forwarded-Host` (else
 * `Host`) and `X-Forwarded-Proto`; each falls back to `request.url`'s. Null
 * when they don't make an origin.
 */
function publicOrigin(request: Request): string | null {
  const url = new URL(request.url);
  const host =
    firstValue(request, "x-forwarded-host") ??
    firstValue(request, "host") ??
    url.host;
  const proto = firstValue(request, "x-forwarded-proto") ?? url.protocol;
  const candidate = `${proto.replace(/:$/, "")}://${host}`;
  if (!URL.canParse(candidate)) return null;
  const origin = new URL(candidate).origin;
  return origin === "null" ? null : origin;
}

/**
 * A write authenticated by the cookie whose `Origin` (or, without one, the
 * `Referer`'s origin) isn't the app's public origin (phase 2 plan,
 * Decisions: Origin check; see publicOrigin). Bearer requests (the phone)
 * and requests with neither header (old browsers, curl) are not checked;
 * GET never is. A browser can't forge `Host`, and a cross-origin page can't
 * set `X-Forwarded-*` without a preflight the API never grants.
 */
export function isCrossOriginCookieWrite(request: Request): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;
  if (bearerToken(request) !== null || cookieToken(request) === null) {
    return false;
  }
  let source = request.headers.get("origin");
  if (source === null) {
    const referer = request.headers.get("referer");
    if (referer === null) return false;
    source = URL.canParse(referer) ? new URL(referer).origin : "null";
  }
  const expected = publicOrigin(request);
  return expected === null || source !== expected;
}

export function forbidden(): Response {
  return apiError(403, "forbidden", FORBIDDEN_MESSAGE);
}

/**
 * The request's live session. Throws a 401 `Response` when there is none.
 * Route handlers use withSession rather than calling this directly; a caller
 * that does must catch the Response and return it (Next answers a thrown one with a 500).
 */
export async function requireSession(request: Request): Promise<Session> {
  const token = readToken(request);
  const session = token ? await readSession(getDb(), token) : null;
  if (!session) throw unauthorized();
  return session;
}

/** The route context argument: optional when the handler doesn't use it (handy in tests). */
type ContextArg<Ctx> = unknown extends Ctx ? [context?: Ctx] : [context: Ctx];

/**
 * Wraps a route handler so it only runs with a live session. Without one the
 * wrapped handler returns the 401; a cookie write from another origin gets a
 * 403 `forbidden` (isCrossOriginCookieWrite). It also returns any `Response` the handler
 * throws, and rethrows everything else (so Next still sees its own
 * redirect / notFound / prerender errors).
 */
export function withSession<Req extends Request = Request, Ctx = unknown>(
  handler: (
    request: Req,
    session: Session,
    context: Ctx,
  ) => Response | Promise<Response>,
): (request: Req, ...context: ContextArg<Ctx>) => Promise<Response> {
  return async (request, ...context) => {
    if (isCrossOriginCookieWrite(request)) return forbidden();
    try {
      const session = await requireSession(request);
      return await handler(request, session, context[0] as Ctx);
    } catch (error) {
      if (error instanceof Response) return error;
      throw error;
    }
  };
}

/**
 * The web session cookie. Its Max-Age is the browser's cap (400 days), longer
 * than the server's 30-day sliding window, so the browser never drops a
 * session the server has just renewed; the server decides when it expires.
 */
const COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
const COOKIE_ATTRIBUTES = "HttpOnly; Secure; SameSite=Lax; Path=/";

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; ${COOKIE_ATTRIBUTES}; Max-Age=${COOKIE_MAX_AGE_SECONDS}`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; ${COOKIE_ATTRIBUTES}; Max-Age=0`;
}
