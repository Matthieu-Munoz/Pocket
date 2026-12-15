// Reading the viewer off a request, and the auth responses the local-first
// route handlers share (accounts plan, Task O3; restored from 8b5fddf, where
// it was `withSession`). A local-first route is
//
//   export const PATCH = withViewer(async (request, viewer, ctx: RouteContext<"/api/devices/[id]">) => { … });
//
// withViewer replaces serviceRoute for these routes: it also answers a thrown
// ServiceError. The legacy domain routes keep serviceRoute and stay without a
// session until the legacy-bridge lane puts them behind one.
//
// Never let requireViewer's thrown 401 escape a route handler: Next 16 only
// turns redirect() / notFound()-style errors into responses and answers any
// other throw, a Response included, with an empty 500.
import "server-only";
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  ERROR_STATUS,
  REQUEST_BODY_MAX_BYTES,
  SESSION_COOKIE,
} from "@pocket/shared";
import { connection } from "next/server";
import { ServiceError, serverError } from "@/server/api";
import { getDb } from "@/server/db";
import { rateLimited } from "@/server/rate/rate-limited";
import {
  takeToken,
  USER_BUCKET_RETRY_SECONDS,
} from "@/server/rate/user-bucket";
import { readSession, revokedToken } from "./sessions";
import { resolveViewer, type Viewer } from "./viewer";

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

/** 401 `device_revoked`: the session's device was removed from the Pocket. */
export function deviceRevoked(headers?: HeadersInit): Response {
  return apiError(
    ERROR_STATUS.device_revoked,
    "device_revoked",
    ERROR_MESSAGES.device_revoked,
    headers,
  );
}

export function unauthorized(headers?: HeadersInit): Response {
  return apiError(
    ERROR_STATUS.unauthorized,
    "unauthorized",
    ERROR_MESSAGES.unauthorized,
    headers,
  );
}

/** Developer-only (roadmap §2.5): a browser shows no message for it. */
const FORBIDDEN_MESSAGE = "Cross-origin request refused";

export function forbidden(): Response {
  return apiError(ERROR_STATUS.forbidden, "forbidden", FORBIDDEN_MESSAGE);
}

export function tooLarge(): Response {
  return apiError(
    ERROR_STATUS.too_large,
    "too_large",
    ERROR_MESSAGES.too_large,
  );
}

function bearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(auth);
  return match?.[1] ?? null;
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

/**
 * Whether a request may set the web session cookie (login CSRF): it comes
 * from the app's own page and says its body is JSON. Same-origin means an
 * `Origin` equal to the app's public origin (see publicOrigin); without one,
 * `Sec-Fetch-Site` must be `same-origin` or `none` (typed or bookmarked), and
 * a request with neither is refused. `application/json` is the one type a
 * cross-site form can't send, so a page elsewhere can't post a sign-in
 * without a preflight the API never grants. Unlike isCrossOriginCookieWrite,
 * it doesn't wait for an existing cookie: signing in is what sets it.
 */
export function isSameOriginJsonRequest(request: Request): boolean {
  const type = request.headers.get("content-type");
  const media = type?.split(";")[0]?.trim().toLowerCase();
  if (media !== "application/json") return false;
  const origin = request.headers.get("origin");
  if (origin !== null) {
    const expected = publicOrigin(request);
    return expected !== null && origin === expected;
  }
  const site = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  return site === "same-origin" || site === "none";
}

/**
 * Whether the body is over `max` bytes: by its `Content-Length`, else by
 * reading a copy up to the limit (a chunked body says no length). The
 * handler still gets the request's own, unread body.
 */
export async function bodyExceeds(
  request: Request,
  max: number = REQUEST_BODY_MAX_BYTES,
): Promise<boolean> {
  const declared = request.headers.get("content-length");
  if (declared !== null && /^\d+$/.test(declared.trim())) {
    return Number(declared) > max;
  }
  if (request.body === null) return false;
  const reader = request.clone().body?.getReader();
  if (!reader) return false;
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return false;
    total += value.byteLength;
    if (total > max) {
      // Not awaited: a tee branch's cancel settles only once both are cancelled.
      reader.cancel().catch(() => {});
      return true;
    }
  }
}

/**
 * The request's viewer (session → user → Pocket, and the session's device).
 * Throws a 401 `Response` when there is none. Route handlers use withViewer;
 * a caller of this must catch the Response and return it.
 */
export async function requireViewer(request: Request): Promise<Viewer> {
  const db = getDb();
  const token = readToken(request);
  const session = token ? await readSession(db, token) : null;
  const viewer = session
    ? await resolveViewer(
        db,
        session,
        new Date(),
        request.headers.get("x-pocket-version") ?? undefined,
      )
    : null;
  if (!viewer) {
    throw token && (await revokedToken(db, token))
      ? deviceRevoked()
      : unauthorized();
  }
  return viewer;
}

/** The route context argument: optional when the handler doesn't use it (handy in tests). */
type ContextArg<Ctx> = unknown extends Ctx ? [context?: Ctx] : [context: Ctx];

/**
 * Wraps a local-first route handler so it only runs for a viewer. In order:
 * a cookie write from another origin gets 403 `forbidden`; the handler runs
 * at request time (`connection()`, as serviceRoute); a body over 1 MB gets
 * 413 `too_large`; no session, or no viewer for it, gets 401 (`device_revoked`
 * for a session of a device since removed, `unauthorized` otherwise). A thrown
 * `Response` or `ServiceError` is answered; anything else is the generic 500
 * (`serverError`: Next's control-flow errors rethrown, no message logged).
 */
export function withViewer<Req extends Request = Request, Ctx = unknown>(
  handler: (
    request: Req,
    viewer: Viewer,
    context: Ctx,
  ) => Response | Promise<Response>,
): (request: Req, ...context: ContextArg<Ctx>) => Promise<Response> {
  return async (request, ...context) => {
    if (isCrossOriginCookieWrite(request)) return forbidden();
    await connection();
    if (await bodyExceeds(request)) return tooLarge();
    try {
      const viewer = await requireViewer(request);
      // The per-user API limit (accounts plan, Task A4): 300 a minute.
      if (!takeToken(viewer.userId)) {
        return rateLimited(USER_BUCKET_RETRY_SECONDS);
      }
      return await handler(request, viewer, context[0] as Ctx);
    } catch (error) {
      if (error instanceof Response) return error;
      if (error instanceof ServiceError) {
        return apiError(error.status, error.code, error.message);
      }
      return serverError(error);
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
