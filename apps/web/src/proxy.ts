// Runs before every page (not the API, Next's assets or the site's own files):
//
// 1. The signed-out state (screens/sign-in.md § Entry points; accounts design
//    § Web: the signed-out state). A page without a live session goes to
//    /connexion?next=<path>; a cookie whose session is gone (expired, signed
//    out elsewhere, account deleted) adds `expired=1` and is cleared. The
//    public pages (/connexion, /confidentialite, /compte/supprimer,
//    /appareil) stay open, and a signed-in visitor of /connexion goes on to `next`. The API
//    checks its own sessions (withViewer). `next` names a screen, never what
//    was open on it: a link from before that names a record hands it to the
//    sign-in page in the fragment, which the browser keeps to itself.
// 2. Before /add?edit= renders: an edit that isn't an id is an HTTP 404
//    (add.md § Routes). Pages stream their shell with a 200 under Cache
//    Components, so a notFound() in the page comes too late for the status;
//    this check runs before the response starts (Next's loading.md § Status
//    codes). Whether the id is a transaction Add can edit only the browser's
//    store knows (local-first): Add shows its not-found state then.
//
// 3. The Content Security Policy (Phase 7, S2; local-first design §10): every
//    page answer gets one with a fresh nonce, also set on the request so Next
//    puts the nonce on the scripts it renders. Prerendered shells were built
//    before any nonce: their external scripts come from 'self' (with SRI,
//    next.config.ts) and their one inline script is React's `$RT` line,
//    allowed by its hash. No page may be fully static (its flight data would
//    be inline scripts with no nonce): the root not-found holds a
//    request-time hole (app/not-found.tsx), so every page's tree does. No
//    'strict-dynamic' (it would drop 'self'), no 'unsafe-inline' for scripts.
//
// Both read the database straight: `@/server` modules are `server-only`,
// which Proxy can't import. The session check mirrors readSession and
// resolveViewer (server/auth): a live session whose user has a Pocket. It
// doesn't slide the session; the API does that on the next call.
//
// A database error here answers 500, as any page whose data can't be read.
// It is logged with its name and database code only, and goes on as a new
// error without a cause: Drizzle's message carries the query and its params
// (the session token's hash), and Next would log it whole (as serverError).
import { createHash, randomBytes } from "node:crypto";
import { createDb, type Db, schema, sql } from "@pocket/db";
import { idSchema, SESSION_COOKIE } from "@pocket/shared";
import { type NextRequest, NextResponse } from "next/server";
import { recordsOfLink } from "./app/connexion/link-records";
import {
  isPublicPath,
  SIGN_IN_PATH,
  safeNextPath,
  signInHref,
} from "./app/connexion/next-path";
import { sessionPool } from "./server/pools";

export const config = {
  matcher: [
    // Everything but the API, Next's own assets and the files the site
    // serves, by name: public/, the metadata icons, the APK. Any other path
    // with a dot is a page (the not-found one at least) and gets the policy.
    // proxy.test.ts checks this list against the files on disk.
    "/((?!api/|_next/static/|_next/image$|emoji/LICENSE\\.txt$|\\.well-known/assetlinks\\.json$|icon-(?:192|512|maskable-512)\\.png$|robots\\.txt$|favicon\\.ico$|icon\\.svg$|apple-icon\\.png$|manifest\\.webmanifest$|pocket\\.apk$).*)",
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

/** The database's code, from the error or its causes (`pgCode` in server/api). */
function pgCode(error: unknown): string | undefined {
  for (
    let e = error;
    e && typeof e === "object";
    e = (e as { cause?: unknown }).cause
  ) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/** `lookup`, its failure logged and rethrown without the query or its params. */
async function sessionLookup<T>(lookup: () => Promise<T>): Promise<T> {
  try {
    return await lookup();
  } catch (error) {
    const name = error instanceof Error ? error.name : typeof error;
    const code = pgCode(error);
    console.error(
      `[proxy] session lookup failed: ${name}${code ? ` code=${code}` : ""}`,
    );
    throw new Error("proxy: the session lookup failed");
  }
}

/** Whether `token` is a live session of a user who has a Pocket. */
function liveSession(token: string): Promise<boolean> {
  return sessionLookup(() => liveSessionRow(token));
}

async function liveSessionRow(token: string): Promise<boolean> {
  const s = schema.sessions;
  const m = schema.pocketMembers;
  const hash = createHash("sha256").update(token).digest("hex");
  const [row] = await sessionPool(proxyDb())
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
function revokedSession(token: string): Promise<boolean> {
  return sessionLookup(() => revokedSessionRow(token));
}

async function revokedSessionRow(token: string): Promise<boolean> {
  const r = schema.revokedSessions;
  const hash = createHash("sha256").update(token).digest("hex");
  const [row] = await sessionPool(proxyDb())
    .select({ deviceId: r.deviceId })
    .from(r)
    .where(sql`${r.tokenHash} = ${hash} and ${r.expiresAt} > now()`)
    .limit(1);
  return row !== undefined;
}

/**
 * The one inline script a prerendered shell holds: React's
 * `requestAnimationFrame(function(){$RT=performance.now()});`, by its
 * SHA-256. The E2E security spec fails if a shell holds another.
 */
export const REACT_SHELL_SCRIPT_HASH =
  "'sha256-7mu4H06fwDCjmnxxr/xNHyuQC6pLTHr4M2E4jXw5WZs='";

/** Google Identity Services, on the sign-in page only (its CSP guide's origins). */
const GSI = {
  script: "https://accounts.google.com/gsi/client",
  style: "https://accounts.google.com/gsi/style",
  frame: "https://accounts.google.com/gsi/",
  connect: "https://accounts.google.com/gsi/",
};

/**
 * The page's policy. Third-party origins at runtime: Google Identity
 * Services on /connexion and the Google profile picture on Réglages
 * (lh3.googleusercontent.com). The Material Symbols font is self-hosted
 * (next/font/local, ledger S6): no Google Fonts host.
 */
export function contentSecurityPolicy(nonce: string, pathname: string): string {
  const signIn = pathname === SIGN_IN_PATH;
  const dev = process.env.NODE_ENV === "development";
  const list = (...values: (string | false)[]) =>
    values.filter((v): v is string => v !== false).join(" ");
  return [
    "default-src 'self'",
    `script-src ${list("'self'", `'nonce-${nonce}'`, REACT_SHELL_SCRIPT_HASH, signIn && GSI.script, dev && "'unsafe-eval'")}`,
    `style-src ${list("'self'", "'unsafe-inline'", signIn && GSI.style)}`,
    "font-src 'self'",
    "img-src 'self' data: blob: https://lh3.googleusercontent.com",
    `connect-src ${list("'self'", signIn && GSI.connect)}`,
    `frame-src ${signIn ? GSI.frame : "'none'"}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** `NextResponse.next()` (or a rewrite to `rewrite`) with the policy on the request and the answer. */
function withPolicy(request: NextRequest, rewrite?: URL): NextResponse {
  const nonce = randomBytes(16).toString("base64");
  const policy = contentSecurityPolicy(nonce, request.nextUrl.pathname);
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = rewrite
    ? NextResponse.rewrite(rewrite, { request: { headers } })
    : NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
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
  url.hash = target.hash;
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
    return withPolicy(request);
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
    const records = recordsOfLink(`${pathname}${search}`);
    const response = NextResponse.redirect(here(request, href + records));
    if (token !== null) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  const edit = pathname === "/add" ? searchParams.getAll("edit")[0] : undefined;
  if (edit === undefined) return withPolicy(request);
  // Any id goes on: the transactions are in the browser's store, which
  // shows Add's not-found state for one it doesn't hold (local-first).
  if (idSchema.safeParse(edit).success) return withPolicy(request);
  // No route answers there: the app's not-found page, with a 404.
  return withPolicy(request, new URL("/add/introuvable", request.url));
}
