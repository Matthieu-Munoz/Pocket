// Where sign-in sends the user afterwards (screens/sign-in.md: `next`, or
// `/`), and which pages need no session. Only same-origin relative paths are
// kept: an open redirect through /connexion?next=https://… would make the
// sign-in page a phishing relay (accounts plan, Review Focus 5). Restored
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

/** `next` if it is a same-origin path, else `/`. Accepts a raw search param value. */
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
  if (url.pathname === SIGN_IN_PATH) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `/connexion?next=<path>[&expired=1]`. */
export function signInHref(
  next: string,
  opts: { expired?: boolean } = {},
): string {
  const params = new URLSearchParams({ next: safeNextPath(next) });
  if (opts.expired) params.set("expired", "1");
  return `${SIGN_IN_PATH}?${params.toString()}`;
}
