// Web destinations (screens/README.md § Web, 07-iconography § Navigation).
import type { IconName } from "./icon-names";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** In the compact bottom bar (the four Android destinations). */
  primary: boolean;
  /** Pinned to the bottom of the sidebar and rail. */
  bottom?: boolean;
  /** A file to download (a plain link), not a page of the app. */
  download?: boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Accueil", icon: "home", primary: true },
  { href: "/activity", label: "Activité", icon: "receipt_long", primary: true },
  { href: "/plan", label: "Plan", icon: "edit_note", primary: true },
  {
    href: "/ahead",
    label: "À venir",
    icon: "calendar_view_month",
    primary: false,
  },
  {
    href: "/accounts",
    label: "Comptes",
    icon: "account_balance_wallet",
    primary: true,
  },
  { href: "/reports", label: "Rapports", icon: "bar_chart", primary: false },
  {
    href: "/subscriptions",
    label: "Abonnements",
    icon: "autorenew",
    primary: false,
  },
  {
    href: "/settings",
    label: "Réglages",
    icon: "settings",
    primary: false,
    bottom: true,
  },
];

/**
 * The Android APK (app/pocket.apk/route.ts), above Réglages in the sidebar
 * and rail. Not a destination: never current, not in the bottom bar.
 */
export const APP_DOWNLOAD: NavItem = {
  href: "/pocket.apk",
  label: "App Android",
  icon: "android",
  primary: false,
  bottom: true,
  download: true,
};

export const PRIMARY_NAV_HREFS = NAV_ITEMS.filter((i) => i.primary).map(
  (i) => i.href,
);

/** The destination a path belongs to (`/plan/lines/1` → `/plan`), or null. */
export function activeNavHref(pathname: string): string | null {
  if (pathname === "/") return "/";
  for (const item of NAV_ITEMS) {
    if (item.href === "/") continue;
    if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
      return item.href;
    }
  }
  return null;
}
