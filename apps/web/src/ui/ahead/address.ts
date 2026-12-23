// What À venir keeps in its address, so Back from Plan, a pot or a line finds
// the page as it was left (actions round, decision 4): the month read in the
// pocket (`?read=2027-03`) and the month open (`?month=2027-03`).

/** `href` with `key` set to `value`, or without it; the rest as it was. */
export function withParam(
  href: string,
  key: string,
  value: string | null,
): string {
  const url = new URL(href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  return url.href;
}

/** `key` in the page's address; null on the server, or when it isn't there. */
export const fromAddress = (key: string): string | null =>
  typeof location === "undefined"
    ? null
    : new URLSearchParams(location.search).get(key);

/** The history entry on screen: the same one again on Back, a new one by a link. */
export const historyEntry = () => window.navigation?.currentEntry?.key;

/** Replaces the entry: Back leaves the page rather than walk its months. */
export function keepInAddress(key: string, value: string | null): void {
  const next = withParam(location.href, key, value);
  if (next !== location.href) history.replaceState(history.state, "", next);
}
