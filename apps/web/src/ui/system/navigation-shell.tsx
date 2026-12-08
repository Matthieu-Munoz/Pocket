"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "./button";
import { cx } from "./cx";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { activeNavHref, NAV_ITEMS, type NavItem } from "./nav-items";
import { Wordmark } from "./wordmark";

const NAV_LABEL = "Navigation principale";
const SYNC_LABEL = "Synchronisation, pas de connexion";

/**
 * The app's navigation at every window class (04-layout § Web): bottom bar
 * below 600px, rail from 600 to 839px, the 248px sidebar from 840px. The Add
 * button is shown but disabled until Phase 2 brings Add.
 */
export function NavigationShell({
  children,
  banner,
}: {
  children: ReactNode;
  /** App-level banner above the page (the offline banner). */
  banner?: ReactNode;
}) {
  const pathname = usePathname();
  const active = activeNavHref(pathname);
  const online = useOnline();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-dvh min-[600px]:flex">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-full bg-secondary-container px-4 py-2.5 text-label-large text-on-secondary-container focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
      >
        Aller au contenu
      </a>

      <Sidebar
        active={active}
        online={online}
        collapsed={collapsed}
        onCollapse={() => setCollapsed(true)}
      />
      <Rail active={active} online={online} />

      <div className="flex min-w-0 flex-1 flex-col">
        {collapsed ? (
          <div className="hidden px-8 pt-4 min-[840px]:block">
            <IconButton
              icon="left_panel_open"
              label="Afficher la barre latérale"
              aria-expanded={false}
              aria-controls="barre-laterale"
              onClick={() => setCollapsed(false)}
            />
          </div>
        ) : null}
        {banner}
        <main
          id="contenu"
          tabIndex={-1}
          className="flex-1 pb-[calc(var(--spacing-navigation-bar)+env(safe-area-inset-bottom))] outline-none min-[600px]:pb-0"
        >
          {children}
        </main>
      </div>

      <BottomBar active={active} />
    </div>
  );
}

function Sidebar({
  active,
  online,
  collapsed,
  onCollapse,
}: {
  active: string | null;
  online: boolean;
  collapsed: boolean;
  onCollapse: () => void;
}) {
  const main = NAV_ITEMS.filter((i) => !i.bottom);
  const bottom = NAV_ITEMS.filter((i) => i.bottom);
  return (
    <nav
      id="barre-laterale"
      aria-label={NAV_LABEL}
      className={cx(
        "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden bg-surface-container-low min-[840px]:flex",
        collapsed ? "w-0" : "w-web-sidebar px-3 pt-4 pb-3",
        "motion-safe:transition-[width] motion-safe:duration-(--duration-spatial-default) motion-safe:ease-(--easing-spatial-default)",
      )}
      inert={collapsed}
    >
      <div className="flex h-10 items-center justify-between ps-2">
        <Wordmark />
        <IconButton
          icon="left_panel_close"
          label="Masquer la barre latérale"
          aria-expanded
          aria-controls="barre-laterale"
          onClick={onCollapse}
        />
      </div>
      <Button
        variant="tonal"
        icon="add"
        fullWidth
        disabled
        className="mt-4 mb-4"
      >
        Ajouter
      </Button>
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
              className="flex h-web-sidebar-item items-center gap-2 ps-2 text-label-large text-on-surface"
            >
              <Icon
                name="cloud_off"
                size={20}
                weight={500}
                className="text-on-surface-variant"
              />
              Synchronisation
            </p>
          </li>
        )}
        {bottom.map((item) => (
          <li key={item.href}>
            <SidebarLink item={item} selected={active === item.href} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SidebarLink({ item, selected }: { item: NavItem; selected: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "state-layer focus-inset flex h-web-sidebar-item items-center gap-2 rounded-small ps-2 text-label-large pointer-coarse:h-12",
        selected
          ? "bg-secondary-container text-on-secondary-container focus-visible:outline-on-secondary-container"
          : "text-on-surface",
      )}
    >
      <Icon
        name={item.icon}
        size={20}
        weight={500}
        filled={selected}
        className={selected ? undefined : "text-on-surface-variant"}
      />
      {item.label}
    </Link>
  );
}

function Rail({ active, online }: { active: string | null; online: boolean }) {
  const main = NAV_ITEMS.filter((i) => !i.bottom);
  const bottom = NAV_ITEMS.filter((i) => i.bottom);
  return (
    <nav
      aria-label={NAV_LABEL}
      className="sticky top-0 hidden h-dvh w-navigation-rail shrink-0 flex-col items-center overflow-y-auto bg-surface-container-low py-4 min-[600px]:flex min-[840px]:hidden"
    >
      <button
        type="button"
        disabled
        aria-label="Ajouter une dépense"
        className="state-layer morph mb-10 flex size-fab items-center justify-center rounded-large bg-primary-container text-on-primary-container [--morph-radius:var(--radius-medium)] disabled:bg-on-surface/12 disabled:text-on-surface/38"
      >
        <Icon name="add" />
      </button>
      <ul className="flex flex-col gap-1">
        {main.map((item) => (
          <li key={item.href}>
            <IndicatorLink item={item} selected={active === item.href} />
          </li>
        ))}
      </ul>
      <ul className="mt-auto flex flex-col items-center gap-1">
        {online ? null : (
          <li className="mb-2">
            <Icon
              name="cloud_off"
              label={SYNC_LABEL}
              className="text-on-surface-variant"
            />
          </li>
        )}
        {bottom.map((item) => (
          <li key={item.href}>
            <IndicatorLink item={item} selected={active === item.href} />
          </li>
        ))}
      </ul>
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
    <Link
      href={item.href}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "group/nav flex h-16 w-full flex-col items-center justify-center gap-1 outline-none",
        className,
      )}
    >
      <span
        className={cx(
          "state-layer flex h-nav-indicator-height w-nav-indicator-width items-center justify-center rounded-full group-focus-visible/nav:outline-2 group-focus-visible/nav:outline-offset-2 group-focus-visible/nav:outline-primary",
          selected
            ? "bg-secondary-container text-on-secondary-container"
            : "text-on-surface-variant",
        )}
      >
        <Icon name={item.icon} weight={500} filled={selected} />
      </span>
      <span
        className={cx(
          "text-label-medium",
          selected ? "text-on-surface" : "text-on-surface-variant",
        )}
      >
        {item.label}
      </span>
    </Link>
  );
}

function BottomBar({ active }: { active: string | null }) {
  const items = NAV_ITEMS.filter((i) => i.primary);
  return (
    <nav
      aria-label={NAV_LABEL}
      className="fixed inset-x-0 bottom-0 z-30 bg-surface-container pb-[env(safe-area-inset-bottom)] min-[600px]:hidden"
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
