"use client";

import type { ComptesBadge } from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AddButton } from "@/ui/system/add-button";
import type { AddOffer } from "@/ui/system/add-button-second";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { NAV_ITEMS, type NavItem } from "@/ui/system/nav-items";
import { PlainTooltip, TOOLTIP_TRIGGER } from "@/ui/system/tooltip";
import { usePagePath } from "@/ui/system/use-page-path";
import { useSlidingMarker } from "@/ui/system/use-sliding-marker";
import { reducedMotion } from "@/ui/system/web-motion";
import { reselectAction, showsAdd } from "./bars-logic";
import { BadgeSuffix, NavBadge, ON_ICON } from "./pending-badge";

export const DOCK_LABEL = "Navigation principale";

/** Where the Add button goes (the app layout passes `addHref`). */
export type DockAdd = {
  addHref?: string;
  onAdd?: () => void;
  /** What a hold on it offers. */
  offers?: readonly AddOffer[];
};

/**
 * Below 600px (bars spec § Dock, § Add, § Scroll-edge fade): the floating
 * dock (64px, 16px from the sides and 16px above the bottom inset) with the
 * four destinations, the 56px Add pocket 8px after it, its face centred on
 * the dock's centre line, and the 132px fade behind them. The current tab
 * is the 40px yellow pill with its label; the others are icon-only links
 * named by their label, with a plain tooltip. Tapping the current tab
 * scrolls to the top; at the top, Accueil away from now returns to it.
 * Add hides on its own page (`/add` loaded directly) and over a full-screen
 * form (`data-full-screen-form`); under Add's dialog the dock stays as it is.
 */
export function Dock({
  active,
  addHref,
  onAdd,
  offers,
  badge = null,
}: {
  active: string | null;
  /** Comptes' badge: the virements à faire (system-components § Badges). */
  badge?: ComptesBadge | null;
} & DockAdd) {
  const selectedTab =
    active === "/ahead" || active === "/subscriptions" || active === "/reports"
      ? "/plan"
      : active;
  const marker = useSlidingMarker<HTMLSpanElement>(
    selectedTab,
    '[aria-current="page"]',
    true,
  );
  const page = usePagePath();
  const items = NAV_ITEMS.filter((i) => i.primary);
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-sticky) [body:has([data-plan-detail],[data-activity-full])_&]:hidden h-[calc(var(--spacing-scroll-edge-fade)+env(safe-area-inset-bottom))] bg-linear-to-b from-surface/0 to-surface to-62% medium:hidden"
      />
      {/* Under 284px (200 % text on a phone) the dock and Add can't share a
          row: Add wraps above the dock's end, and the dock takes the width. */}
      <div className="fixed inset-x-4 bottom-[calc(--spacing(4)+env(safe-area-inset-bottom))] z-(--z-dock) [body:has([data-plan-detail],[data-activity-full])_&]:hidden flex flex-wrap-reverse items-center justify-end gap-x-2 gap-y-3 pocket-dock-controls medium:hidden">
        <nav
          aria-label={DOCK_LABEL}
          className="pocket-dock @container h-dock min-w-0 flex-1 basis-47 rounded-full px-1"
        >
          <span
            ref={marker}
            aria-hidden
            data-dock-marker=""
            className="m-marker bg-nav-indicator"
          />
          <ul className="flex h-full items-center">
            {items.map((item, index) => {
              const selected = selectedTab === item.href;
              // The pill sits 12px from every edge of the dock, (64 − 40) ÷ 2:
              // a selected first or last tab takes 8px more on its edge side,
              // on top of the dock's 4px (spec § Dock, Inner padding).
              const edge =
                index === 0
                  ? "@min-dock-sm:ps-2"
                  : index === items.length - 1
                    ? "@min-dock-sm:pe-2"
                    : undefined;
              return (
                <li
                  key={item.href}
                  className={cx(
                    "flex justify-center",
                    selected
                      ? cx("flex-none", edge)
                      : // Under 12rem the icons share what's left; the
                        // touch target keeps each one 48px to the finger.
                        "min-w-11 flex-1 basis-0 @max-dock-sm:min-w-0",
                  )}
                >
                  <DockLink
                    item={item}
                    selected={selected}
                    badge={item.href === "/accounts" ? badge : null}
                  />
                </li>
              );
            })}
          </ul>
        </nav>
        {addHref || onAdd ? (
          showsAdd(page) ? (
            // The pocket's face (56px) centred on the dock's 64px: 4px from
            // its bottom edge, less the 3px the face stands on its base. The
            // bar above it overflows, as drawn.
            <div className="flex h-dock items-end [body:has([data-full-screen-form])_&]:hidden pb-[calc(--spacing(1)-var(--spacing-press-depth))]">
              <AddButton
                placement="fab"
                tooltip="aboveEnd"
                href={addHref}
                onClick={onAdd}
                offers={offers}
              />
            </div>
          ) : null
        ) : null}
      </div>
    </>
  );
}

function DockLink({
  item,
  selected,
  badge,
}: {
  item: NavItem;
  selected: boolean;
  badge: ComptesBadge | null;
}) {
  // The count is part of the name: _Comptes, 2 virements à faire_.
  const name = badge?.spoken ?? item.label;
  const icon = (filled: boolean) =>
    badge?.label ? (
      <span className="relative flex">
        <Icon name={item.icon} weight="navigation" filled={filled} />
        <NavBadge label={badge.label} className={ON_ICON} />
      </span>
    ) : (
      <Icon name={item.icon} weight="navigation" filled={filled} />
    );
  // Reselect (bars spec § Dock): Link calls this for client navigations
  // only, so a modifier-click still opens a new tab.
  const router = useRouter();
  const onNavigate = (e: { preventDefault: () => void }) => {
    if (!selected || window.location.pathname !== item.href) return;
    const next = reselectAction({
      href: item.href,
      scrollY: window.scrollY,
      search: window.location.search,
    });
    if (next.action === "navigate" && next.to === item.href) return;
    e.preventDefault();
    if (next.action === "navigate") router.push(next.to);
    else if (next.action === "scroll")
      window.scrollTo({
        top: 0,
        behavior: reducedMotion() ? "auto" : "smooth",
      });
  };
  if (selected) {
    return (
      <Link
        href={item.href}
        aria-current="page"
        onNavigate={onNavigate}
        className="state-layer touch-target flex h-dock-indicator items-center gap-1.5 rounded-full bg-nav-indicator ps-3 pe-4 text-on-nav-indicator focus-visible:outline-on-nav-indicator @max-dock-md:px-3"
      >
        {icon(true)}
        {/* A dock narrower than the pill and three 48px tabs (a window
            under 360px, or zoomed) keeps the name for screen readers only;
            narrower still, it scrolls sideways rather than run under Add. */}
        <span className="pocket-dock-label @max-dock-md:sr-only">
          {item.label}
        </span>
        <BadgeSuffix badge={badge} label={item.label} />
      </Link>
    );
  }
  return (
    <Link
      href={item.href}
      aria-label={name}
      className={cx(
        TOOLTIP_TRIGGER,
        // 48px where the dock has it, never under 44px; touch-target keeps
        // the hit area at 48px past a narrower tab.
        "state-layer touch-target flex h-12 w-full min-w-11 @max-dock-sm:min-w-0 items-center justify-center rounded-full text-on-surface-variant",
      )}
    >
      {icon(false)}
      <PlainTooltip label={item.label} placement="above" />
    </Link>
  );
}
