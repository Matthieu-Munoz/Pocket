// Sessions for Server Components and layouts. The proxy only checks that a
// cookie is present; this checks it against the database. Route handlers use
// withSession (request.ts) instead.
import "server-only";
import { SESSION_COOKIE } from "@pocket/shared";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { loginHref } from "@/app/login/next-path";
import { getDb } from "@/server/db";
import { readSession, type Session } from "./sessions";

/** The live session behind the `pocket_session` cookie, or null. Once per render. */
export const getPageSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // readSession compares expiry with `new Date()`: request-time only.
  await io();
  return readSession(getDb(), token);
});

/**
 * The live session, or a redirect to `/login?next=<next>&expired=1`
 * (_Ta session a expiré. Reconnecte-toi._). Pages pass their own path; a
 * layout, which can't know it, uses getPageSession and RedirectToLogin.
 */
export async function requirePageSession(next = "/"): Promise<Session> {
  const session = await getPageSession();
  if (!session) redirect(loginHref(next, { expired: true }));
  return session;
}
