"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ComponentProps,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
import { useOnline } from "@/ui/pocket/use-online";
import { AddButton } from "./add-button";
import { useCollapseOnScroll } from "./collapse-on-scroll";
import { cx } from "./cx";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import {
  APP_DOWNLOAD,
  activeNavHref,
  NAV_ITEMS,
  type NavItem,
} from "./nav-items";
import { PlainTooltip, TOOLTIP_TRIGGER } from "./tooltip";
import { PocketGlyph, Wordmark } from "./wordmark";

const NAV_LABEL = "Navigation principale";
const SYNC_LABEL = "Synchronisation, pas de connexion";

/** The compact FAB floats on Home and Activity only (pocket-controls § Add button). */
const FAB_PATHS: readonly string[] = ["/", "/activity"];

/** Where the Add button goes; without either, or offline, it is shown disabled (and flat). */
type AddAction = { addHref?: string; onAdd?: () => void };

/**
 * The app's navigation at every window class (04-layout § Web): bottom bar
 * below 600px, rail from 600 to 839px, the 248px sidebar from 840px. The
 * current destination carries the yellow indicator; the Add button is the
 * pocket (sidebar button, rail FAB, compact FAB), opening `/add` (the app
 * layout passes `addHref`); without it they show disabled and compact
 * windows have no FAB. The compact FAB, extended with _Dépense_, shows on Home and Activity only,
 * folds on a scroll down and rises over a snackbar.
 */
export function NavigationShell({
  children,
  banner,
  addHref,
  onAdd,
}: {
  children: ReactNode;
  /** App-level banner above the page (the offline banner). */
  banner?: ReactNode;
} & AddAction) {
  const pathname = usePathname();
  const active = activeNavHref(pathname);
  const online = useOnline();
  const [collapsed, setCollapsed] = useState(false);
  const showFab = Boolean(addHref || onAdd) && FAB_PATHS.includes(pathname);
  const fabFolded = useCollapseOnScroll(showFab);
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
          className="sr-only z-50 rounded-full bg-primary-container px-4 py-2.5 text-label-large text-on-primary-container focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
        >
          Aller au contenu
        </a>

        <Sidebar
          active={active}
          online={online}
          collapsed={collapsed}
          onCollapse={() => toggle(true)}
          collapseRef={closeRef}
          add={{ addHref, onAdd }}
        />
        <Rail active={active} online={online} add={{ addHref, onAdd }} />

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
          <main
            id="contenu"
            tabIndex={-1}
            className="flex-1 pb-[calc(var(--spacing-navigation-bar)+env(safe-area-inset-bottom))] outline-none medium:pb-0"
          >
            {children}
            {/* Below 600px there is no sidebar or rail, so the APK link closes
              every page: the phone's browser is where it gets installed. */}
            <p className="px-4 pt-8 pb-6 text-center medium:hidden">
              <a
                href={APP_DOWNLOAD.href}
                download
                className="text-body-medium text-on-surface-variant underline underline-offset-4"
              >
                Télécharger l’app Android
              </a>
            </p>
          </main>
        </div>

        {/* The compact FAB floats over content, after it in the focus order
          (R19): Home and Activity only, once Add exists. It rises by a
          snackbar's height + space.2 while one shows (--snackbar-lift). */}
        {showFab ? (
          <div className="fixed end-4 bottom-[calc(var(--spacing-navigation-bar)+1rem+env(safe-area-inset-bottom))] z-30 translate-y-[calc(-1*var(--snackbar-lift,0px))] motion-safe:transition-[translate] motion-safe:duration-(--duration-spatial-default) motion-safe:ease-(--easing-spatial-default) medium:hidden">
            <AddButton
              placement="fab"
              extended
              collapsed={fabFolded}
              tooltip="aboveEnd"
              href={addHref}
              onClick={onAdd}
            />
          </div>
        ) : null}
        <BottomBar active={active} />
      </div>
    </LeaveGuardProvider>
  );
}

function Sidebar({
  active,
  online,
  collapsed,
  onCollapse,
  collapseRef,
  add,
}: {
  active: string | null;
  online: boolean;
  collapsed: boolean;
  onCollapse: () => void;
  collapseRef: Ref<HTMLButtonElement>;
  add: AddAction;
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
          className="mt-7 mb-[calc(--spacing(4)+var(--spacing-press-depth))]"
        />
        <ul className="flex flex-col gap-0.5">
          {main.map((item) => (
            <li key={item.href}>
              <SidebarLink item={item} selected={active === item.href} />
            </li>
          ))}
        </ul>
        <ul className="mt-auto flex flex-col gap-0.5">
          {online ? null : (
            <li>
              <p
                role="img"
                aria-label={SYNC_LABEL}
                className="flex h-web-sidebar-item items-center gap-2 ps-3 text-label-large text-on-surface"
              >
                <Icon
                  name="cloud_off"
                  size={20}
                  weight="navigation"
                  className="text-on-surface-variant"
                />
                Synchronisation
              </p>
            </li>
          )}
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

function SidebarLink({ item, selected }: { item: NavItem; selected: boolean }) {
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
    </NavLink>
  );
}

function Rail({
  active,
  online,
  add,
}: {
  active: string | null;
  online: boolean;
  add: AddAction;
}) {
  const main = NAV_ITEMS.filter((i) => !i.bottom);
  const bottom = NAV_ITEMS.filter((i) => i.bottom);
  return (
    <nav
      aria-label={NAV_LABEL}
      className="sticky top-0 z-20 hidden h-dvh w-navigation-rail shrink-0 flex-col items-center bg-surface-container-low pt-4 medium:flex expanded:hidden"
    >
      {/* Outside the scrolling part, so its tooltip can open over the page. */}
      <AddButton
        placement="fab"
        tooltip="end"
        href={add.addHref}
        onClick={add.onAdd}
        className="mb-10"
      />
      <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto pb-4">
        <ul className="flex flex-col gap-1">
          {main.map((item) => (
            <li key={item.href}>
              <IndicatorLink item={item} selected={active === item.href} />
            </li>
          ))}
        </ul>
        <ul className="mt-auto flex flex-col items-center gap-1">
          {online ? null : (
            // space.2 above App Android: the list's gap-1 plus mb-1.
            <li className={cx(TOOLTIP_TRIGGER, "relative mb-1 flex")}>
              <Icon
                name="cloud_off"
                label={SYNC_LABEL}
                className="text-on-surface-variant"
              />
              <PlainTooltip label={SYNC_LABEL} placement="end" />
            </li>
          )}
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

/** Rail and bottom bar item: icon in a 56×32 pill, label under it. */
function IndicatorLink({
  item,
  selected,
  className,
}: {
  item: NavItem;
  selected: boolean;
  className?: string;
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
        <Icon name={item.icon} weight="navigation" filled={selected} />
      </span>
      <span
        className={cx(
          "text-label-medium",
          selected ? "text-on-surface" : "text-on-surface-variant",
        )}
      >
        {item.label}
      </span>
    </NavLink>
  );
}

function BottomBar({ active }: { active: string | null }) {
  const items = NAV_ITEMS.filter((i) => i.primary);
  return (
    <nav
      aria-label={NAV_LABEL}
      className="fixed inset-x-0 bottom-0 z-30 bg-surface-container pb-[env(safe-area-inset-bottom)] medium:hidden"
    >
      <ul className="grid h-navigation-bar grid-cols-4">
        {items.map((item) => (
          <li key={item.href}>
            <IndicatorLink item={item} selected={active === item.href} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
