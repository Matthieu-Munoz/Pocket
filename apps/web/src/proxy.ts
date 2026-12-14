// Runs before every page (not the API, Next's assets or files):
//
// 1. The signed-out state (screens/sign-in.md § Entry points; accounts design
//    § Web: the signed-out state). A page without a live session goes to
//    /connexion?next=<path>; a cookie whose session is gone (expired, signed
//    out elsewhere, account deleted) adds `expired=1` and is cleared. The
//    public pages (/connexion, /confidentialite, /compte/supprimer) stay
//    open, and a signed-in visitor of /connexion goes on to `next`. The API
//    checks its own sessions (withViewer).
// 2. Before /add?edit= renders: an edit that isn't an id is an HTTP 404
//    (add.md § Routes). Pages stream their shell with a 200 under Cache
//    Components, so a notFound() in the page comes too late for the status;
//    this check runs before the response starts (Next's loading.md § Status
//    codes). Whether the id is a transaction Add can edit only the browser's
//    store knows (local-first): Add shows its not-found state then.
//
// Both read the database straight: `@/server` modules are `server-only`,
// which Proxy can't import. The session check mirrors readSession and
// resolveViewer (server/auth): a live session whose user has a Pocket. It
// doesn't slide the session; the API does that on the next call.
//
// A database error here is not caught: the request answers 500, as any page
// whose data can't be read.
import { createHash } from "node:crypto";
import { createDb, type Db, schema, sql } from "@pocket/db";
import { idSchema, SESSION_COOKIE } from "@pocket/shared";
import { type NextRequest, NextResponse } from "next/server";
import {
  isPublicPath,
  SIGN_IN_PATH,
  safeNextPath,
  signInHref,
} from "./app/connexion/next-path";

export const config = {
  matcher: [
    // Everything but the API, Next's own assets and files with an extension
    // (public/, the metadata icons, the APK).
    "/((?!api/|_next/static/|_next/image|.*\\.[^/]+$).*)",
  ],
};

/**
 * The app's one pool: the same `globalThis.db` that `getDb` (server/db.ts)
 * fills, so the process never holds two.
 */
export function proxyDb(): Db {
  const shared = globalThis as unknown as { db?: Db };
  if (shared.db) return shared.db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing environment variable DATABASE_URL");
  shared.db = createDb(url);
  return shared.db;
}

/** Whether `token` is a live session of a user who has a Pocket. */
async function liveSession(token: string): Promise<boolean> {
  const s = schema.sessions;
  const m = schema.pocketMembers;
  const hash = createHash("sha256").update(token).digest("hex");
  const [row] = await proxyDb()
    .select({ id: s.id })
    .from(s)
    .innerJoin(m, sql`${m.userId} = ${s.userId}`)
    .where(sql`${s.tokenHash} = ${hash} and ${s.expiresAt} > now()`)
    .limit(1);
  return row !== undefined;
}

/**
 * Whether `token` was a session of a device since removed from its Pocket
 * (`revoked_sessions`, kept until it would have expired): the page says it
 * was removed rather than asking to sign in again.
 */
async function revokedSession(token: string): Promise<boolean> {
  const r = schema.revokedSessions;
  const hash = createHash("sha256").update(token).digest("hex");
  const [row] = await proxyDb()
    .select({ deviceId: r.deviceId })
    .from(r)
    .where(sql`${r.tokenHash} = ${hash} and ${r.expiresAt} > now()`)
    .limit(1);
  return row !== undefined;
}

/** The removed browser's page (pairing.md): it holds no data, so it opens without a session. */
const REVOKED_HREF = "/unlock?etat=retire";
const isRevokedPage = (pathname: string, etat: string | null) =>
  pathname === "/unlock" && etat === "retire";

/** An absolute URL on this site for `href` (a path with its query). */
function here(request: NextRequest, href: string): URL {
  const url = request.nextUrl.clone();
  const target = new URL(href, "http://pocket.invalid");
  url.pathname = target.pathname;
  url.search = target.search;
  url.hash = "";
  return url;
}

export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value || null;
  const signedIn = token !== null && (await liveSession(token));

  if (
    isPublicPath(pathname) ||
    isRevokedPage(pathname, searchParams.get("etat"))
  ) {
    if (pathname === SIGN_IN_PATH && signedIn) {
      const next = safeNextPath(searchParams.get("next"));
      return NextResponse.redirect(here(request, next));
    }
    return NextResponse.next();
  }

  if (!signedIn && token !== null && (await revokedSession(token))) {
    // Removed from the Pocket: said once, then the cookie goes, so
    // _L’ajouter à nouveau_ leads to the sign-in.
    const response = NextResponse.redirect(here(request, REVOKED_HREF));
    response.cookies.delete(SESSION_COOKIE);
    return response;
  }
  if (!signedIn) {
    const href = signInHref(`${pathname}${search}`, {
      expired: token !== null,
    });
    const response = NextResponse.redirect(here(request, href));
    if (token !== null) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  const edit = pathname === "/add" ? searchParams.getAll("edit")[0] : undefined;
  if (edit === undefined) return NextResponse.next();
  // Any id goes on: the transactions are in the browser's store, which
  // shows Add's not-found state for one it doesn't hold (local-first).
  if (idSchema.safeParse(edit).success) return NextResponse.next();
  // No route answers there: the app's not-found page, with a 404.
  return NextResponse.rewrite(new URL("/add/introuvable", request.url));
}
