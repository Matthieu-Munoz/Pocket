"use client";

import type { ComptesBadge } from "@pocket/shared";
import Link from "next/link";
import {
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useOptionalStoreSelect } from "@/local/react";
import { Dock } from "@/ui/bars/dock";
import {
  BadgeSuffix,
  NavBadge,
  ON_ICON,
  usePendingBadge,
} from "@/ui/bars/pending-badge";
import { useReselect } from "@/ui/bars/use-reselect";
import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
import { SyncSheetHost, useSyncSheet } from "@/ui/pocket/sync-sheet-host";
import { useOnline } from "@/ui/pocket/use-online";
import { AddButton } from "./add-button";
import type { AddOffer } from "./add-button-second";
import { cx } from "./cx";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import {
  APP_DOWNLOAD,
  activeNavHref,
  NAV_ITEMS,
  type NavItem,
} from "./nav-items";
import {
  type NavSyncView,
  navSyncView,
  SENDING_SHOWN_AFTER_MS,
} from "./nav-sync";
import { Reveal } from "./reveal";
import { PlainTooltip, TOOLTIP_TRIGGER } from "./tooltip";
import { usePagePath } from "./use-page-path";
import { PocketGlyph, Wordmark } from "./wordmark";

const NAV_LABEL = "Navigation principale";
const SYNC_NAME = "Synchronisation";

/** Whether the sidebar is hidden, kept in this browser. */
const SIDEBAR_KEY = "pocket.sidebar";
function sidebarHidden(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "hidden";
  } catch {
    return false;
  }
}
function keepSidebarHidden(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(SIDEBAR_KEY, "hidden");
    else window.localStorage.removeItem(SIDEBAR_KEY);
  } catch {}
}

/**
 * Where the Add button goes; without either it is shown disabled (and flat).
 * `offers`: what a hold on it shows, everywhere Add is.
 */
type AddAction = {
  addHref?: string;
  onAdd?: () => void;
  offers?: readonly AddOffer[];
};

/** _Aller au contenu_, without taking the fragment: it names what is open. */
function skipToContent(event: MouseEvent) {
  event.preventDefault();
  const main = document.getElementById("contenu");
  main?.focus({ preventScroll: true });
  main?.scrollIntoView();
}

/**
 * The app's navigation at every window class (04-layout § Web; bars spec §
 * Web): the floating dock with Add beside it below 600px, the rail from 600
 * to 839px, the 248px sidebar from 840px. The current destination carries
 * the yellow indicator; the Add button is the pocket (sidebar button, rail
 * FAB, Add beside the dock), opening `/add` (the app layout passes
 * `addHref`); without it the sidebar's and rail's show disabled and the
 * dock has none.
 */
export function NavigationShell({
  children,
  banner,
  addHref,
  onAdd,
  offers,
}: {
  children: ReactNode;
  /** App-level banner above the page (the offline banner). */
  banner?: ReactNode;
} & AddAction) {
  const active = activeNavHref(usePagePath());
  const sync = useNavSync();
  const badge = usePendingBadge();
  const [collapsed, setCollapsed] = useState(false);
  // As the person left it in this browser: there at once, nothing moves.
  const [moves, setMoves] = useState(false);
  useLayoutEffect(() => setCollapsed(sidebarHidden()), []);
  // Focus follows the sidebar's toggle: the button that hid it goes inert
  // with it (WCAG 2.4.3), so focus moves to the one that brings it back.
  const openRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  useEffect(() => {
    if (!toggled.current) return;
    (collapsed ? openRef : closeRef).current?.focus();
  }, [collapsed]);
  const toggle = (next: boolean) => {
    toggled.current = true;
    setMoves(true);
    setCollapsed(next);
    keepSidebarHidden(next);
  };

  return (
    <LeaveGuardProvider>
      <SyncSheetHost>
        <div className="min-h-dvh medium:flex">
          {/* biome-ignore lint/a11y/useValidAnchor: a link to a place on the page, which must leave the address as it is */}
          <a
            href="#contenu"
            onClick={skipToContent}
            className="sr-only z-(--z-gate) rounded-full bg-primary-container px-4 py-2.5 text-label-large text-on-primary-container focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
          >
            Aller au contenu
          </a>

          <Sidebar
            active={active}
            sync={sync}
            collapsed={collapsed}
            still={!moves}
            onCollapse={() => toggle(true)}
            collapseRef={closeRef}
            add={{ addHref, onAdd, offers }}
            badge={badge}
          />
          <Rail
            active={active}
            sync={sync}
            add={{ addHref, onAdd, offers }}
            badge={badge}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <Reveal show={collapsed} atOnce={moves ? undefined : "both"}>
              <div className="hidden px-8 pt-4 expanded:block">
                <IconButton
                  ref={openRef}
                  icon="left_panel_open"
                  label="Afficher la barre latérale"
                  aria-expanded={false}
                  aria-controls="barre-laterale"
                  onClick={() => toggle(false)}
                />
              </div>
            </Reveal>
            {banner}
            {/* Below 600px the last line clears the dock by 24px: the bottom
            inset + 16 + the dock + 24, and 12 + 40 more while the
            back-to-now accessory shows (bars spec § Content padding). */}
            <main
              id="contenu"
              tabIndex={-1}
              className="group/main has-[[data-plan-detail]]:pb-0 has-[[data-activity-full]]:pb-0 flex-1 pb-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(6)+var(--dock-lift))] outline-none has-[[data-back-to-now]]:pb-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(6)+--spacing(3)+var(--spacing-month-capsule)+var(--dock-lift))] medium:pb-0 medium:has-[[data-back-to-now]]:pb-0"
            >
              {children}
            </main>
          </div>

          <Dock
            active={active}
            addHref={addHref}
            onAdd={onAdd}
            offers={offers}
            badge={badge}
          />
        </div>
      </SyncSheetHost>
    </LeaveGuardProvider>
  );
}

/**
 * The sidebar's and rail's sync status (`navSyncView`): the browser's
 * connection and the store's sync. A sync shows as sending only once it
 * has lasted 300 ms; until then the state shown before it stays, so a
 * quick save doesn't flicker the item.
 */
export function useNavSync(): NavSyncView | null {
  const online = useOnline();
  // Its state and count only: a pull's progress renders no shell (Y3).
  const state = useOptionalStoreSelect((s) => s?.sync?.state ?? null);
  const unsent = useOptionalStoreSelect((s) => s?.sync?.unsent ?? 0);
  const sync = state === null ? null : { state, unsent };
  const syncing = online && sync?.state === "syncing";
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!syncing) {
      setSending(false);
      return;
    }
    const timer = setTimeout(() => setSending(true), SENDING_SHOWN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [syncing]);
  const view = navSyncView({ online, sync, sending });
  const before = useRef<NavSyncView | null>(null);
  if (syncing && !sending) return before.current;
  before.current = view;
  return view;
}

/** The status's icon: `error` when failed, turning while sending. */
function SyncIcon({
  view,
  size,
  label,
}: {
  view: NavSyncView;
  size?: 20;
  label?: string;
}) {
  return (
    <Icon
      name={view.icon}
      size={size}
      weight="navigation"
      label={label}
      className={cx(
        view.error ? "text-error" : "text-on-surface-variant",
        view.turning && "motion-safe:animate-spin",
      )}
    />
  );
}

/** The sidebar's item: it opens what waits (`SyncSheet`) when something does. */
function SidebarSync({ view }: { view: NavSyncView }) {
  const open = useSyncSheet();
  const row =
    "flex h-web-sidebar-item w-full items-center gap-2 ps-3 text-label-large text-on-surface";
  const says = (
    <>
      <SyncIcon view={view} size={20} />
      {SYNC_NAME}
    </>
  );
  if (!open)
    return (
      <p role="img" aria-label={view.label} className={row}>
        {says}
      </p>
    );
  return (
    <button
      type="button"
      aria-label={view.label}
      aria-haspopup="dialog"
      onClick={open}
      className={cx(
        row,
        "state-layer focus-inset rounded-full text-start pointer-coarse:h-touch-target",
      )}
    >
      {says}
    </button>
  );
}

/** The rail's icon and its tooltip, pressed like the sidebar's item. */
function RailSync({ view }: { view: NavSyncView }) {
  const open = useSyncSheet();
  const tooltip = <PlainTooltip label={view.label} placement="end" />;
  if (!open)
    return (
      <>
        <SyncIcon view={view} label={view.label} />
        {tooltip}
      </>
    );
  return (
    <button
      type="button"
      aria-label={view.label}
      aria-haspopup="dialog"
      onClick={open}
      // 24px, as the icon alone; the press reaches past it.
      className="state-layer flex rounded-full after:absolute after:-inset-2.5"
    >
      <SyncIcon view={view} />
      {tooltip}
    </button>
  );
}

function Sidebar({
  active,
  sync,
  collapsed,
  still,
  onCollapse,
  collapseRef,
  add,
  badge,
}: {
  active: string | null;
  sync: NavSyncView | null;
  collapsed: boolean;
  /** Not hidden nor shown by a press yet: its width is set at once. */
  still: boolean;
  onCollapse: () => void;
  collapseRef: Ref<HTMLButtonElement>;
  add: AddAction;
  badge: ComptesBadge | null;
}) {
  const main = NAV_ITEMS.filter((i) => !i.bottom);
  const bottom = NAV_ITEMS.filter((i) => i.bottom);
  return (
    <div
      id="barre-laterale"
      data-still={still ? "" : undefined}
      className={cx(
        "pocket-sidebar sticky top-0 hidden h-dvh shrink-0 overflow-hidden bg-surface-container-low expanded:block",
        collapsed ? "w-0" : "w-web-sidebar",
      )}
      inert={collapsed}
    >
      {/* Its own width at every frame: only the edge moves over it. */}
      <div className="flex h-full w-web-sidebar flex-col px-3 pt-4 pb-3">
        <div className="flex h-10 items-center justify-between ps-2">
          {/* The pocket mark with its Surligneur bar, then the wordmark, both
            Encre and 20px (07-iconography § Wordmark): home. */}
          <Link
            href="/"
            aria-label="Pocket"
            className="flex items-center gap-2 rounded-small"
          >
            <PocketGlyph bar className="size-wordmark-sidebar" />
            <Wordmark tone="primary" />
          </Link>
          <IconButton
            ref={collapseRef}
            icon="left_panel_close"
            label="Masquer la barre latérale"
            aria-expanded
            aria-controls="barre-laterale"
            onClick={onCollapse}
          />
        </div>
        {/* The landmark opens on the Add button, as drawn (R19). */}
        <nav aria-label={NAV_LABEL} className="flex min-h-0 flex-1 flex-col">
          {/* space.4 from the wordmark row to the bar on top of the pocket (the
            bar sits 12px above the button), and from its base to the items. */}
          <AddButton
            placement="sidebar"
            label="Ajouter"
            href={add.addHref}
            onClick={add.onAdd}
            offers={add.offers}
            className="mt-7 mb-[calc(--spacing(4)+var(--spacing-press-depth))]"
          />
          <ul className="flex flex-col gap-0.5">
            {main.map((item) => (
              <li key={item.href}>
                <SidebarLink
                  item={item}
                  selected={active === item.href}
                  badge={badgeOf(item, badge)}
                />
              </li>
            ))}
          </ul>
          <ul className="mt-auto flex flex-col gap-0.5">
            <Reveal as="li" fade show={sync !== null} swap={sync?.label}>
              {sync ? <SidebarSync view={sync} /> : null}
            </Reveal>
            {[APP_DOWNLOAD, ...bottom].map((item) => (
              <li key={item.href}>
                <SidebarLink item={item} selected={active === item.href} />
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}

/** A page of the app goes through Link; a file (the APK) is a plain download. */
function NavLink({
  item,
  ...props
}: { item: NavItem } & Omit<ComponentProps<"a">, "href">) {
  const reselect = useReselect(item.href, props["aria-current"] !== undefined);
  if (item.download) return <a href={item.href} download {...props} />;
  return <Link href={item.href} onNavigate={reselect} {...props} />;
}

/** Comptes carries the virements à faire (system-components § Badges). */
function badgeOf(item: NavItem, badge: ComptesBadge | null) {
  return item.href === "/accounts" ? badge : null;
}

function SidebarLink({
  item,
  selected,
  badge = null,
}: {
  item: NavItem;
  selected: boolean;
  badge?: ComptesBadge | null;
}) {
  return (
    <NavLink
      item={item}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "state-layer focus-inset flex h-web-sidebar-item items-center gap-2 rounded-full ps-3 text-label-large pointer-coarse:h-touch-target",
        selected
          ? "bg-nav-indicator text-on-nav-indicator focus-visible:outline-on-nav-indicator"
          : "text-on-surface",
      )}
    >
      <Icon
        name={item.icon}
        size={20}
        weight="navigation"
        filled={selected}
        className={selected ? undefined : "text-on-surface-variant"}
      />
      {item.label}
      <BadgeSuffix badge={badge} label={item.label} />
      {/* Web sidebar: trailing in the row, not on the 20px icon. */}
      <NavBadge label={badge?.label} className="ms-auto me-3" />
    </NavLink>
  );
}

function Rail({
  active,
  sync,
  add,
  badge,
}: {
  active: string | null;
  sync: NavSyncView | null;
  add: AddAction;
  badge: ComptesBadge | null;
}) {
  const main = NAV_ITEMS.filter((i) => !i.bottom);
  const bottom = NAV_ITEMS.filter((i) => i.bottom);
  return (
    <nav
      aria-label={NAV_LABEL}
      className="sticky top-0 z-(--z-sticky) hidden h-dvh w-navigation-rail shrink-0 flex-col items-center bg-surface-container-low pt-4 medium:flex expanded:hidden"
    >
      {/* Outside the scrolling part, so its tooltip can open over the page. */}
      <AddButton
        placement="fab"
        tooltip="end"
        href={add.addHref}
        onClick={add.onAdd}
        offers={add.offers}
        className="mb-10"
      />
      <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto pb-4">
        <ul className="flex flex-col gap-1">
          {main.map((item) => (
            <li key={item.href}>
              <IndicatorLink
                item={item}
                selected={active === item.href}
                badge={badgeOf(item, badge)}
              />
            </li>
          ))}
        </ul>
        <ul className="mt-auto flex flex-col items-center gap-1">
          {/* space.2 above App Android: the list's gap-1 plus mb-1. */}
          <Reveal
            as="li"
            fade
            show={sync !== null}
            swap={sync?.label}
            className={cx(TOOLTIP_TRIGGER, "relative mb-1 flex")}
          >
            {sync ? <RailSync view={sync} /> : null}
          </Reveal>
          {[APP_DOWNLOAD, ...bottom].map((item) => (
            <li key={item.href}>
              <IndicatorLink item={item} selected={active === item.href} />
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

/** Rail item: icon in a 56×32 pill, label under it. */
function IndicatorLink({
  item,
  selected,
  className,
  badge = null,
}: {
  item: NavItem;
  selected: boolean;
  className?: string;
  badge?: ComptesBadge | null;
}) {
  return (
    <NavLink
      item={item}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "group/nav flex h-navigation-bar w-full flex-col items-center justify-center gap-1 outline-none",
        className,
      )}
    >
      <span
        className={cx(
          "state-layer flex h-nav-indicator-height w-nav-indicator-width items-center justify-center rounded-full group-focus-visible/nav:outline-2 group-focus-visible/nav:outline-offset-2 group-focus-visible/nav:outline-primary",
          // The whole item drives the pill's layer: hover 8%, focus 10%, pressed 10%.
          "group-hover/nav:before:opacity-(--state-layer-hover) group-focus-visible/nav:before:opacity-(--state-layer-focus) group-active/nav:before:opacity-(--state-layer-pressed)",
          selected
            ? "bg-nav-indicator text-on-nav-indicator"
            : "text-on-surface-variant",
        )}
      >
        <span className="relative flex">
          <Icon name={item.icon} weight="navigation" filled={selected} />
          <NavBadge label={badge?.label} className={ON_ICON} />
        </span>
      </span>
      <span
        className={cx(
          "text-label-medium",
          selected ? "text-on-surface" : "text-on-surface-variant",
        )}
      >
        {item.label}
      </span>
      <BadgeSuffix badge={badge} label={item.label} />
    </NavLink>
  );
}
