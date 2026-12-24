"use client";

import { SEARCH_STATE, searchOfEntry } from "@/ui/pocket/address";
import { reducedMotion } from "@/ui/system/web-motion";
import { reselectAction } from "./bars-logic";

/**
 * A press on the destination already shown (bars spec § Dock, Reselect), in
 * the dock, the rail and the sidebar: back to its list, to the top, then
 * Accueil's current month (`reselectAction`). For a Link's `onNavigate`, which
 * runs for client navigations only: a modifier-click still opens a new tab.
 */
export function useReselect(
  href: string,
  selected: boolean,
): (event: { preventDefault: () => void }) => void {
  return (event) => {
    if (!selected || window.location.pathname !== href) return;
    const next = reselectAction({
      href,
      scrollY: window.scrollY,
      search: window.location.search,
      hash: window.location.hash,
    });
    const q = searchOfEntry();
    if (next.action === "navigate" && next.to === href && !q) return;
    event.preventDefault();
    if (next.action === "navigate") {
      // The router would open the list without its search, where it was. As
      // `goTo` does, without its weight on every page: the page on screen,
      // which has it, follows the history.
      window.history.pushState(q ? { [SEARCH_STATE]: q } : null, "", next.to);
      window.scrollTo(0, 0);
    } else if (next.action === "scroll")
      window.scrollTo({
        top: 0,
        behavior: reducedMotion() ? "auto" : "smooth",
      });
  };
}
