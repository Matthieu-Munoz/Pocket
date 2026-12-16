// Which banner Home shows: one at a time, in home.md § Banners' order.
import type { HomeBanner } from "@pocket/shared";

export type BannerSlot =
  | "phrase"
  | "session"
  | "restart"
  | "banner"
  | "belowPocket"
  | null;

export function bannerSlot(s: {
  /** The 12 words aren't noted yet. */
  phrase: boolean;
  /** The session expired. */
  session: boolean;
  /** The first month can start again, and _Plus tard_ wasn't tapped here. */
  restart: boolean;
  /** A failed sync, or the month's own: to close, check-in, transfers. */
  banner: HomeBanner["kind"] | null;
}): BannerSlot {
  if (s.phrase) return "phrase";
  if (s.banner === "syncFailed") return "banner";
  if (s.session) return "session";
  if (s.restart) return "restart";
  if (s.banner === "pendingTransfers") return "belowPocket";
  return s.banner ? "banner" : null;
}
