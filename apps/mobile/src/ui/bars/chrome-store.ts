// What the bottom chrome (dock, Add, accessory, fade) needs from the tabs
// (bars spec § Android build): which tab is focused, whether each month tab
// shows a month other than the current one (and its way back), and whether
// a tab hides the chrome (Activité's full-screen search). Session stores, so
// the tab bar, the screens and the root snackbar host (outside the tabs)
// read the same values.
import { sessionStore } from "../session-store";
import type { TabName } from "./dock-geometry";

export type TabChrome = {
  /** _Revenir à décembre_ while away from the current month; null on it. */
  away: string | null;
  /** The tab hides the dock, Add and the accessory (a full-screen view). */
  hidden: boolean;
};

export type TabChromeState = Record<TabName, TabChrome>;

const NONE: TabChrome = { away: null, hidden: false };

export const NO_TAB_CHROME: TabChromeState = {
  index: NONE,
  activity: NONE,
  plan: NONE,
  accounts: NONE,
};

export const tabChrome = sessionStore<TabChromeState>(NO_TAB_CHROME);

/** The focused tab while the tabs are mounted, else null. */
export const focusedTab = sessionStore<TabName | null>(null);

/** `state` with `tab` patched; the same object when nothing changes. */
export function withTab(
  state: TabChromeState,
  tab: TabName,
  patch: Partial<TabChrome>,
): TabChromeState {
  const before = state[tab];
  const next = { ...before, ...patch };
  if (next.away === before.away && next.hidden === before.hidden) return state;
  return { ...state, [tab]: next };
}

export function patchTab(tab: TabName, patch: Partial<TabChrome>): void {
  tabChrome.set(withTab(tabChrome.get(), tab, patch));
}

/** The accessory's label on the focused tab, or null when it doesn't show. */
export function accessoryFor(
  state: TabChromeState,
  focused: TabName | null,
): string | null {
  if (focused === null || focused === "accounts") return null;
  const tab = state[focused];
  return tab.hidden ? null : tab.away;
}

/** For the snackbar's offset: the accessory, and whether there's no chrome. */
export function bottomChromeOf(
  state: TabChromeState,
  focused: TabName | null,
): { accessory: boolean; hidden: boolean } {
  return {
    accessory: accessoryFor(state, focused) !== null,
    hidden: focused === null || state[focused].hidden,
  };
}

/** Handlers by tab, the latest registered wins; `set` returns the removal. */
function handlers() {
  const map = new Map<TabName, () => void>();
  return {
    set(tab: TabName, fn: () => void): () => void {
      map.set(tab, fn);
      return () => {
        if (map.get(tab) === fn) map.delete(tab);
      };
    },
    /** Calls the tab's handler; false when it has none. */
    call(tab: TabName): boolean {
      const fn = map.get(tab);
      fn?.();
      return fn !== undefined;
    },
  };
}

/** Tapping the current tab (scroll to top, then Accueil back to now). */
export const reselectHandlers = handlers();
/** The accessory's tap: the focused tab goes back to the current month. */
export const backHandlers = handlers();
