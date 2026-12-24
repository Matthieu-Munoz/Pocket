// The bars' decisions that hold no markup (bars spec: month states, the
// heading's swipe, the dock's reselect, where Add shows).
import type { MonthKey, RangeSyncState } from "@pocket/shared";
import type { SyncStatus } from "@/local/sync";
import { addressOf, addressParams } from "@/ui/pocket/address";
import type { IconName } from "@/ui/system/icon-names";

/**
 * How a month's name is marked (bars spec § Month states): the current one
 * with the highlighter swipe, a closed one with `task_alt`, a future one in
 * pencil; an open past month carries no mark.
 */
export type MonthMark = "current" | "closed" | "future" | "past";

export function monthMark(
  month: MonthKey,
  current: MonthKey,
  closed: boolean,
): MonthMark {
  if (month === current) return "current";
  if (closed) return "closed";
  return month > current ? "future" : "past";
}

/** A horizontal swipe on the month heading steps the month from 40px. */
export const SWIPE_MIN_PX = 40;

/**
 * The month step for a swipe of `dx` (and `dy`) px: right (dx > 0) is the
 * previous month (−1), left the next (+1); short or mostly vertical moves
 * are not swipes (0).
 */
export function swipeStep(dx: number, dy = 0): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dy) > Math.abs(dx)) return 0;
  return dx > 0 ? -1 : 1;
}

/**
 * What opens a tab's detail over its list, in its address: a transaction on
 * Activité (`tx`), a line or the archived lines on Plan, an account, a pot or
 * a loan on Comptes.
 */
const DETAIL_PARAMS: Readonly<Record<string, readonly string[]>> = {
  "/activity": ["tx"],
  "/plan": ["line", "group", "kind", "pot", "from", "source", "archived"],
  "/accounts": ["account", "pot", "loan"],
};

export type Reselect =
  | { action: "scroll" }
  | { action: "navigate"; to: string }
  | { action: "none" };

/**
 * Tapping the current tab (bars spec § Dock, Reselect). On a detail (a
 * transaction, a line, the archived lines), it goes back to the tab's list,
 * keeping the month and the filters. Otherwise it scrolls to the top;
 * already there, Accueil away from the current month goes back to it (`/`,
 * which has no `?month=`).
 */
export function reselectAction(at: {
  href: string;
  scrollY: number;
  search: string;
  hash?: string;
}): Reselect {
  const params = addressParams(at.search, at.hash ?? "");
  const detail = (DETAIL_PARAMS[at.href] ?? []).filter((k) => params.has(k));
  if (detail.length > 0) {
    for (const k of detail) params.delete(k);
    return { action: "navigate", to: addressOf(at.href, params) };
  }
  if (at.scrollY > 0) return { action: "scroll" };
  if (at.href === "/" && params.has("month"))
    return { action: "navigate", to: "/" };
  return { action: "none" };
}

/** Add shows beside the dock everywhere but on its own page. */
export function showsAdd(page: string): boolean {
  return page !== "/add";
}

/** How long a sync runs before the range line says _envoi…_ (bars spec). */
export const SENDING_AFTER_MS = 300;

/**
 * The range line's sync segment (bars spec § Sync status in the range
 * line), as Android shows it: _hors ligne_ (with the changes waiting),
 * _envoi…_ once a sync has run `SENDING_AFTER_MS` (`sendingLong`), _3 non
 * envoyées_; null online with nothing to say. `online`: the browser's own
 * word, which shows even without a store. Sync off and a closed session
 * say nothing here: their own screens and banners speak.
 */
export function rangeSyncOf(
  online: boolean,
  sync: Pick<SyncStatus, "state" | "unsent"> | null,
  sendingLong: boolean,
): RangeSyncState | null {
  const state = sync?.state ?? null;
  if (state === "off" || state === "signedOut") return null;
  const unsent = sync?.unsent ?? 0;
  if (!online || state === "offline") {
    return { state: "offline", queued: unsent };
  }
  if (state === "syncing") return sendingLong ? { state: "sending" } : null;
  if (state === "failed") {
    return unsent > 0 ? { state: "failed", failed: unsent } : null;
  }
  return null;
}

const RANGE_SYNC_ICON = {
  offline: "cloud_off",
  sending: "sync",
  failed: "sync_problem",
} as const satisfies Record<RangeSyncState["state"], IconName>;

/**
 * The sync state's icon, as Android's range line has it: what stays beside
 * the month's name when Accueil's compact header hides the range.
 */
export function rangeSyncIcon(sync: RangeSyncState) {
  return RANGE_SYNC_ICON[sync.state];
}
