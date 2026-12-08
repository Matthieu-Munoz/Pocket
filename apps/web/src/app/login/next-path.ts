// Where login sends the user afterwards (screens/login.md: `next`, or `/`).
// Only same-origin relative paths are kept: an open redirect through
// /login?next=https://… would make the login page a phishing relay.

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
  if (url.pathname === "/login") return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `/login?next=<path>[&expired=1]`. */
export function loginHref(
  next: string,
  opts: { expired?: boolean } = {},
): string {
  const params = new URLSearchParams({ next: safeNextPath(next) });
  if (opts.expired) params.set("expired", "1");
  return `/login?${params.toString()}`;
}
