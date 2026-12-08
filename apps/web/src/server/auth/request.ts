// Reading the session off a request, and the auth responses the route
// handlers share. Every /api route except auth/login and health starts with
// `const session = await requireSession(request)` (roadmap §2.4).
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

/** The session token: `Authorization: Bearer <token>` (mobile) first, else the `pocket_session` cookie (web). */
export function readToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth) {
    const match = /^Bearer\s+(\S+)\s*$/i.exec(auth);
    if (match) return match[1];
  }
  const cookies = request.headers.get("cookie");
  if (cookies) {
    for (const pair of cookies.split(";")) {
      const eq = pair.indexOf("=");
      if (eq === -1) continue;
      if (pair.slice(0, eq).trim() !== SESSION_COOKIE) continue;
      const value = pair.slice(eq + 1).trim();
      if (value) return value;
    }
  }
  return null;
}

/** The request's live session. Throws a 401 `Response` when there is none: route handlers let it propagate or `return` it. */
export async function requireSession(request: Request): Promise<Session> {
  const token = readToken(request);
  const session = token ? await readSession(getDb(), token) : null;
  if (!session) throw unauthorized();
  return session;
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
