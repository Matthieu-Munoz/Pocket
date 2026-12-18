"use client";

import type { ComptesBadge } from "@pocket/shared";
import Link from "next/link";
import {
  type ComponentProps,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "@/lib/route";
import { useOptionalStoreSelect } from "@/local/react";
import { Dock } from "@/ui/bars/dock";
import {
  BadgeSuffix,
  NavBadge,
  ON_ICON,
  usePendingBadge,
} from "@/ui/bars/pending-badge";
import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
import { useOnline } from "@/ui/pocket/use-online";
import { AddButton } from "./add-button";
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
import { PlainTooltip, TOOLTIP_TRIGGER } from "./tooltip";
import { PocketGlyph, Wordmark } from "./wordmark";

const NAV_LABEL = "Navigation principale";
const SYNC_NAME = "Synchronisation";

/**
 * Where the Add button goes; without either it is shown disabled (and flat).
 * `onTest`: _Tester un achat_, its second action, everywhere Add is.
 */
type AddAction = {
  addHref?: string;
  onAdd?: () => void;
  onTest?: () => void;
};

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
  onTest,
}: {
  children: ReactNode;
  /** App-level banner above the page (the offline banner). */
  banner?: ReactNode;
} & AddAction) {
  const pathname = usePathname();
  const active = activeNavHref(pathname);
  const sync = useNavSync();
  const badge = usePendingBadge();
  const [collapsed, setCollapsed] = useState(false);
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
    setCollapsed(next);
  };

  return (
    <LeaveGuardProvider>
      <div className="min-h-dvh medium:flex">
        <a
          href="#contenu"
          className="sr-only z-(--z-gate) rounded-full bg-primary-container px-4 py-2.5 text-label-large text-on-primary-container focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
        >
          Aller au contenu
        </a>

        <Sidebar
          active={active}
          sync={sync}
          collapsed={collapsed}
          onCollapse={() => toggle(true)}
          collapseRef={closeRef}
          add={{ addHref, onAdd, onTest }}
          badge={badge}
        />
        <Rail
          active={active}
          sync={sync}
          add={{ addHref, onAdd, onTest }}
          badge={badge}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {collapsed ? (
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
          ) : null}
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
            {/* Below 600px there is no sidebar or rail, so the APK link closes
              every page: the phone's browser is where it gets installed. It
              waits for the page: under a loading skeleton (`data-skeleton`)
              it would jump down when the content lands (CLS); appearing with
              the content, it never moves. */}
            <p className="px-4 pt-8 text-center group-has-[[data-plan-detail]]/main:hidden group-has-[[data-activity-full]]/main:hidden group-has-[[data-skeleton]]/main:hidden medium:hidden">
              <a
                href={APP_DOWNLOAD.href}
                download
                className="text-body-medium text-on-surface-variant underline underline-offset-4"
              >
                Télécharger l’appli Android
              </a>
            </p>
          </main>
        </div>

        <Dock
          active={active}
          addHref={addHref}
          onAdd={onAdd}
          onTest={onTest}
          badge={badge}
        />
      </div>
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

function Sidebar({
  active,
  sync,
  collapsed,
  onCollapse,
  collapseRef,
  add,
  badge,
}: {
  active: string | null;
  sync: NavSyncView | null;
  collapsed: boolean;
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
      className={cx(
        "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden bg-surface-container-low expanded:flex",
        collapsed ? "w-0" : "w-web-sidebar px-3 pt-4 pb-3",
        "motion-safe:transition-[width] motion-safe:duration-(--duration-spatial-default) motion-safe:ease-(--easing-spatial-default)",
      )}
      inert={collapsed}
    >
      <div className="flex h-10 items-center justify-between ps-2">
        {/* The pocket mark with its Surligneur bar, then the wordmark, both
            Encre and 20px (07-iconography § Wordmark). */}
        <span className="flex items-center gap-2">
          <PocketGlyph bar className="size-wordmark-sidebar" />
          <Wordmark tone="primary" />
        </span>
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
          onTest={add.onTest}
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
          {sync ? (
            <li>
              <p
                role="img"
                aria-label={sync.label}
                className="flex h-web-sidebar-item items-center gap-2 ps-3 text-label-large text-on-surface"
              >
                <SyncIcon view={sync} size={20} />
                {SYNC_NAME}
              </p>
            </li>
          ) : null}
          {[APP_DOWNLOAD, ...bottom].map((item) => (
            <li key={item.href}>
              <SidebarLink item={item} selected={active === item.href} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/** A page of the app goes through Link; a file (the APK) is a plain download. */
function NavLink({
  item,
  ...props
}: { item: NavItem } & Omit<ComponentProps<"a">, "href">) {
  if (item.download) return <a href={item.href} download {...props} />;
  return <Link href={item.href} {...props} />;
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
      {badge?.label ? (
        <NavBadge label={badge.label} className="ms-auto me-3" />
      ) : null}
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
        onTest={add.onTest}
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
          {sync ? (
            // space.2 above App Android: the list's gap-1 plus mb-1.
            <li className={cx(TOOLTIP_TRIGGER, "relative mb-1 flex")}>
              <SyncIcon view={sync} label={sync.label} />
              <PlainTooltip label={sync.label} placement="end" />
            </li>
          ) : null}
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
        {badge?.label ? (
          <span className="relative flex">
            <Icon name={item.icon} weight="navigation" filled={selected} />
            <NavBadge label={badge.label} className={ON_ICON} />
          </span>
        ) : (
          <Icon name={item.icon} weight="navigation" filled={selected} />
        )}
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
