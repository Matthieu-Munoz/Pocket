// Where sign-in sends the user afterwards (screens/sign-in.md: `next`, or
// `/`), and which pages need no session. `next` names one of the app's pages
// and nothing else: a same-origin relative path (accounts plan, Review Focus
// 5), with what `KEPT` lists of its address: the month, the week, how a list
// is read. Any other path is `/`, any other param is left out: no record, no
// kind of record and no search goes through the sign-in's address.
import { PAIRING_PATH } from "@pocket/shared";

export const SIGN_IN_PATH = "/connexion";
const SITE = "http://pocket.invalid";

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

/** The pages a sign-in leads to. In every page's code: kept short. */
export const SCREENS =
  " accounts activity add ahead ahead/year check-in close/[month] phrase phrase/kit plan reports settings setup/accounts setup/already setup/groups setup/lines setup/pots setup/start-day subscriptions unlock".split(
    " ",
  );
const CLOSE = /^close\/\d{4}-(0[1-9]|1[0-2])$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const ON = /^1$/;
/** What they keep of their address: a time, or how a list is read. */
const KEPT: Record<string, RegExp> = {
  month: MONTH,
  read: MONTH,
  week: /^\d{4}-\d\d-\d\d$/,
  period: /^(month|lastMonth|year|all|counted)$/,
  all: ON,
  archived: ON,
  unplanned: ON,
  afterClose: ON,
};

/**
 * `next` as the screen it names, with only what it may keep; `/` for
 * anything else. Accepts a raw search param value.
 */
export function safeNextPath(
  next: string | string[] | null | undefined,
): string {
  const value = Array.isArray(next) ? next[0] : next;
  // Off the site to a browser, or not a path: `//host`, `/\\host`, a scheme.
  if (!value || !/^\/(?![/\\])/.test(value) || !URL.canParse(value, SITE))
    return "/";
  const url = new URL(value, SITE);
  if (url.origin !== SITE) return "/";
  // An account, a pot or a loan had a page of its own.
  const path = url.pathname.replace(/^\/accounts\/.+$/, "/accounts");
  const screen = path.slice(1);
  if (path.includes("[") || !(SCREENS.includes(screen) || CLOSE.test(screen)))
    return "/";
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams)
    if (Object.hasOwn(KEPT, key) && KEPT[key]?.test(value))
      kept.set(key, value);
  const query = kept.toString();
  return `${path}${query && `?${query}`}`;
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
