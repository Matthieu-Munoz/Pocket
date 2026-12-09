"use client";

import {
  type ComptesBadge,
  comptesBadge,
  type PendingTransfer,
} from "@pocket/shared";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { cx } from "@/ui/system/cx";

/**
 * The live pending transfers the Comptes badge counts (system-components §
 * Badges), read from the API: after each navigation, when the window comes
 * back, and when a screen that changed them asks (`refreshPendingBadge`).
 * The web has no queue: no answer keeps the last count.
 */
let pending: readonly PendingTransfer[] | null = null;
const listeners = new Set<() => void>();
let asked = 0;

function publish(next: readonly PendingTransfer[]) {
  pending = next;
  for (const listener of listeners) listener();
}

/** Reads the pending transfers again; a later call's answer wins. */
export async function refreshPendingBadge(): Promise<void> {
  const call = ++asked;
  try {
    // Loaded on first use: the shell renders (and its tests run) without it.
    const { api } = await import("@/lib/api");
    const { transfers } = await api.transfersPending();
    if (call === asked) publish(transfers);
  } catch {
    // Offline or a server error: the badge keeps its count.
  }
}

/** A screen that already holds the list (Comptes after _C’est fait_) shows it at once. */
export function showPendingBadge(next: readonly PendingTransfer[]): void {
  asked++;
  publish(next);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The Comptes badge, or null before the first answer and when nothing waits. */
export function usePendingBadge(): ComptesBadge | null {
  const pathname = usePathname();
  // The server never reads the API here: its snapshot is the first load's null.
  const list = useSyncExternalStore(
    subscribe,
    () => pending,
    () => pending,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again after each navigation
  useEffect(() => {
    void refreshPendingBadge();
  }, [pathname]);
  useEffect(() => {
    const again = () => void refreshPendingBadge();
    window.addEventListener("focus", again);
    window.addEventListener("online", again);
    return () => {
      window.removeEventListener("focus", again);
      window.removeEventListener("online", again);
    };
  }, []);
  if (list === null) return null;
  const badge = comptesBadge([...list]);
  return badge.count > 0 ? badge : null;
}

/**
 * What the badge adds to the item's name, said after its visible label
 * (_Comptes_ + _, 2 virements à faire_): the name starts with the words on
 * screen (WCAG 2.5.3, Label in name), where an `aria-label` would put the
 * badge's count first.
 */
export function BadgeSuffix({
  badge,
  label,
}: {
  badge: ComptesBadge | null;
  label: string;
}) {
  const spoken = badge?.spoken;
  if (!spoken) return null;
  const rest = spoken.startsWith(label)
    ? spoken.slice(label.length)
    : ` (${spoken})`;
  return <span className="sr-only">{rest}</span>;
}

/**
 * The count on a navigation icon (system-components § Badges, Large):
 * 16px tall, at least 16 wide, `primary` / `onPrimary`, `labelSmall`, its top
 * 4px above the icon's and its start 12px into the 24px icon, growing
 * outward. Decorative: the item's name says the count.
 */
export function NavBadge({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      data-badge=""
      className={cx(
        "pointer-events-none flex h-badge min-w-badge items-center justify-center rounded-full bg-primary px-1 text-label-small text-on-primary",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** On a 24px icon: `relative` wrapper around it. */
export const ON_ICON = "absolute -top-1 start-3";
