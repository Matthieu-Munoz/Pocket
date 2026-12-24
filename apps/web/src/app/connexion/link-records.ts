// The proxy's alone: no page's code holds it.
import { placeOfLink } from "@/ui/pocket/address";

/**
 * What a link names besides its screen, as a fragment (`#pot=<id>`,
 * `#q=resto`), or "": the sign-in's address holds it there, which no request
 * sends. It names nothing in today's form, whose records never leave the
 * browser.
 */
export function recordsOfLink(href: string): string {
  const place = placeOfLink(href);
  if (!place) return "";
  const records = new URLSearchParams(place.href.split("#")[1]);
  if (place.q) records.set("q", place.q);
  return records.size > 0 ? `#${records}` : "";
}
