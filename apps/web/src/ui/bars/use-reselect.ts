"use client";

import { useRouter } from "next/navigation";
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
  const router = useRouter();
  return (event) => {
    if (!selected || window.location.pathname !== href) return;
    const next = reselectAction({
      href,
      scrollY: window.scrollY,
      search: window.location.search,
    });
    if (next.action === "navigate" && next.to === href) return;
    event.preventDefault();
    if (next.action === "navigate") router.push(next.to);
    else if (next.action === "scroll")
      window.scrollTo({
        top: 0,
        behavior: reducedMotion() ? "auto" : "smooth",
      });
  };
}
