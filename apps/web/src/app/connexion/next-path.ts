// Where sign-in sends the user afterwards (screens/sign-in.md: `next`, or
// `/`), and which pages need no session. `next` names one of the app's pages
// and nothing else: a same-origin relative path (accounts plan, Review Focus
// 5), never the API, Next's assets or a file (the APK, an export). Restored
// from 8b5fddf's login/next-path.ts, with /connexion in place of /login.
import { PAIRING_PATH } from "@pocket/shared";

export const SIGN_IN_PATH = "/connexion";

/** The pages anyone may open: sign-in, privacy, how to delete an account, a pairing code. */
const PUBLIC_PATHS = new Set([
  SIGN_IN_PATH,
  "/confidentialite",
  "/compte/supprimer",
  // Where a pairing code leads a browser (pairing.md).
  PAIRING_PATH,
]);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

/**
 * What a page's address may hold about the budget: a search, a record's id.
 * The way back to a page through the sign-in doesn't carry it.
 */
const PRIVATE_PARAMS = [
  "q",
  "line",
  "tx",
  "focus",
  "account",
  "pot",
  "tag",
  "pending",
  "from",
  "refund",
  "edit",
];

/** The path as the router reads it (`%2E` is a dot), or null when it isn't valid. */
function decodedPath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return null;
  }
}

/** Whether `pathname` can be one of the app's pages: not the API, Next's assets, or a file. */
function isAppPage(pathname: string): boolean {
  const path = decodedPath(pathname);
  if (path === null) return false;
  if (/^\/(?:api|_next)(?:\/|$)/.test(path)) return false;
  // `/pocket.apk/` is the file too: Next redirects it to `/pocket.apk`.
  return !/\.[^/]*\/*$/.test(path);
}

/** `next` if it is the path of one of the app's pages, else `/`. Accepts a raw search param value. */
export function safeNextPath(
  next: string | string[] | null | undefined,
): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value?.startsWith("/")) return "/";
  // `//host` and `/\host` are protocol-relative to browsers; control
  // characters (tab, newline) are stripped by URL parsers and can hide them.
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting them is the point
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return "/";
  const url = new URL(value, "http://pocket.invalid");
  if (url.origin !== "http://pocket.invalid") return "/";
  // Dot segments resolve after the checks above: `/.//host` keeps the origin
  // but leaves a pathname of `//host`, which a browser reads as another host.
  if (url.pathname.startsWith("//")) return "/";
  if (url.pathname === SIGN_IN_PATH || !isAppPage(url.pathname)) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `path` without its search and record ids (`PRIVATE_PARAMS`); the rest as it was. */
function withoutPrivateParams(path: string): string {
  const url = new URL(path, "http://pocket.invalid");
  const held = PRIVATE_PARAMS.filter((key) => url.searchParams.has(key));
  if (held.length === 0) return path;
  for (const key of held) url.searchParams.delete(key);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `/connexion?next=<path>[&expired=1]`, the path without its search and record ids. */
export function signInHref(
  next: string,
  opts: { expired?: boolean } = {},
): string {
  const params = new URLSearchParams({
    next: withoutPrivateParams(safeNextPath(next)),
  });
  if (opts.expired) params.set("expired", "1");
  return `${SIGN_IN_PATH}?${params.toString()}`;
}
