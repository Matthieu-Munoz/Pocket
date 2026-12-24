// What a page's address holds, and where. A budget's records are the
// browser's only: their ids and kinds go in the fragment (`/plan#line=<id>`),
// which a browser never sends, and the text searched in the history entry.
// The query keeps what names no record: the month and how a screen is read.

/** The screens that open on a record: each is one page. */
const SCREENS = /^\/(accounts|activity|add|plan|subscriptions)$/;

/** Kept in the query. */
const QUERY = /^(month|all|archived|period|unplanned|afterClose)$/;

/** The history entry's key for Activité's search. */
export const SEARCH_STATE = "pocketSearch";
/** And for the Pocket it was searched in. */
export const OWNER_STATE = "pocketOwner";

/** Whether a fragment names records, rather than a place on the page. */
export const namesRecords = (hash: string): boolean => hash.includes("=");

/** An address and the search that goes with it. */
export type Place = { href: string; q: string };

/** A path, its query and its fragment, each only if it holds something. */
export function hrefOf(
  path: string,
  query: URLSearchParams,
  records: URLSearchParams,
): string {
  const search = query.toString();
  const hash = records.toString();
  return `${path}${search && `?${search}`}${hash && `#${hash}`}`;
}

/** The address of `path` with these params, each in its place. */
export function addressOf(
  path: string,
  params: Iterable<readonly [string, string | undefined]>,
): string {
  const query = new URLSearchParams();
  const records = new URLSearchParams();
  for (const [key, value] of params)
    if (value !== undefined)
      (QUERY.test(key) ? query : records).append(key, value);
  return hrefOf(path, query, records);
}

/** All an address says, the fragment's records with the query. */
export function addressParams(search: string, hash: string): URLSearchParams {
  const params = new URLSearchParams(search);
  if (namesRecords(hash))
    for (const [key, value] of new URLSearchParams(hash.slice(1)))
      params.append(key, value);
  return params;
}

/**
 * Where a link kept from before leads now: `/accounts/pots/<id>`,
 * `/plan?line=<id>`, `/activity?q=resto`. Null when it is as links are now.
 */
export function placeOfLink(href: string): Place | null {
  const url = new URL(href, "http://pocket.invalid");
  const detail = /^\/accounts\/(?:(pot|loan)s\/)?([^/]+)$/.exec(url.pathname);
  const path = detail ? "/accounts" : url.pathname;
  if (!SCREENS.test(path)) return null;
  const query = new URLSearchParams();
  const records = new URLSearchParams();
  if (detail) records.set(detail[1] ?? "account", detail[2] as string);
  let q = "";
  const named = new URLSearchParams(
    namesRecords(url.hash) ? url.hash.slice(1) : "",
  );
  let moved = Boolean(detail) || (path === "/activity" && named.has("q"));
  for (const [key, value] of url.searchParams) {
    if (QUERY.test(key)) {
      query.append(key, value);
      continue;
    }
    moved = true;
    if (key === "q" && path === "/activity") q ||= value;
    else records.append(key, value);
  }
  if (!moved) return null;
  for (const [key, value] of named)
    if (key === "q" && path === "/activity") q ||= value;
    else records.append(key, value);
  return { href: hrefOf(path, query, records), q };
}

// ---- on screen ----

/** The search kept with the history entry on screen. */
export function searchOfEntry(): string {
  const q: unknown = window.history.state?.[SEARCH_STATE];
  return typeof q === "string" ? q : "";
}

/** An address and its search, as one text to compare. */
export const placeKey = ({ href, q }: Place): string => `${href}\n${q}`;

/** The address on screen and its search. */
export function placeOnScreen(): Place {
  const { pathname, search, hash } = window.location;
  return { href: pathname + search + hash, q: searchOfEntry() };
}
