// The bottom chrome's hooks for the tab screens (bars spec § Android build):
// a month tab says when it's away from the current month and how to go back
// (the accessory), a tab can hide the chrome (a full-screen view), a tab
// answers the dock's reselect, and every tab's scroll content gets its
// bottom padding from here.
import { useEffect, useRef } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSessionStore } from "../session-store";
import {
  accessoryFor,
  backHandlers,
  patchTab,
  reselectHandlers,
  tabChrome,
} from "./chrome-store";
import { contentBottomPadding, type TabName } from "./dock-geometry";

/**
 * Away from the current month: the accessory shows `backLabel` and calls
 * `onBack`. Pass null on the current month.
 */
export function useBackToNow(
  tab: TabName,
  backLabel: string | null,
  onBack: () => void,
): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    patchTab(tab, { away: backLabel });
  }, [tab, backLabel]);
  useEffect(() => {
    const off = backHandlers.set(tab, () => latest.current());
    return () => {
      off();
      patchTab(tab, { away: null });
    };
  }, [tab]);
}

/** The tab shows a full-screen view: no dock, Add or accessory. */
export function useHideBottomChrome(tab: TabName, hidden: boolean): void {
  useEffect(() => {
    patchTab(tab, { hidden });
    return () => patchTab(tab, { hidden: false });
  }, [tab, hidden]);
}

/** What tapping the tab again does while it's the current one (none: null). */
export function useReselect(tab: TabName | null, onReselect: () => void): void {
  const latest = useRef(onReselect);
  latest.current = onReselect;
  useEffect(
    () => (tab ? reselectHandlers.set(tab, () => latest.current()) : undefined),
    [tab],
  );
}

/** The tab's scroll content bottom padding (dock.ts `contentBottomPadding`). */
export function useContentPadding(tab: TabName): number {
  const insets = useSafeAreaInsets();
  const [state] = useSessionStore(tabChrome);
  return contentBottomPadding(insets.bottom, accessoryFor(state, tab) !== null);
}
