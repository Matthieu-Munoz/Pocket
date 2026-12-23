"use client";

import {
  type ComptesBadge,
  comptesBadge,
  type LocalState,
  listPendingTransfersOf,
  type PendingTransfer,
} from "@pocket/shared";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { cx } from "@/ui/system/cx";
import { useKept } from "@/ui/system/use-kept";
import { useValueFade } from "../system/use-value-motion";

/**
 * The live pending transfers the Comptes badge counts (system-components §
 * Badges), read from the browser's store: `PendingBadgeFeed`
 * (pending-badge-feed.tsx, apart so the shell doesn't load the store)
 * publishes them on every change of the records, for the navigation shell.
 */
let pending: readonly PendingTransfer[] | null = null;
const listeners = new Set<() => void>();

function publish(next: readonly PendingTransfer[]) {
  pending = next;
  for (const listener of listeners) listener();
}

/** The live pending transfers: not done, not deleted, oldest first. */
export function pendingOnStore(state: LocalState): PendingTransfer[] {
  return listPendingTransfersOf(state).transfers;
}

/**
 * Kept for the screens that asked after a change: the store's feed already
 * shows every change at once, so there is nothing to read again.
 */
export async function refreshPendingBadge(): Promise<void> {}

/** A screen that already holds the list (Comptes after _C’est fait_) shows it at once. */
export function showPendingBadge(next: readonly PendingTransfer[]): void {
  publish(next);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The Comptes badge, or null before the store opens and when nothing waits. */
export function usePendingBadge(): ComptesBadge | null {
  // The server render has no store: its snapshot is the first load's null.
  const list = useSyncExternalStore(
    subscribe,
    () => pending,
    () => pending,
  );
  // The shell outlives the badge. Only an observed empty → positive
  // count should enter, never hydrate a pre-existing count with a pop.
  const count = list?.length;
  const previous = useRef(count);
  useLayoutEffect(() => {
    const enter = previous.current === 0 && !!count;
    previous.current = count;
    if (!enter) return;
    const nodes = document.querySelectorAll("[data-badge]");
    for (const node of nodes) node.classList.add("badge-arriving");
    return () => {
      for (const node of nodes) node.classList.remove("badge-arriving");
    };
  }, [count]);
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
 * outward. Decorative: the item's name says the count. With nothing left to
 * count it fades out.
 */
export function NavBadge({
  label,
  className,
}: {
  label: string | null | undefined;
  className?: string;
}) {
  const count = useValueFade<HTMLSpanElement>(label ?? undefined);
  const { shown, leaving } = useKept(count, Boolean(label), label);
  if (!label && !leaving) return null;
  return (
    <span
      ref={count}
      aria-hidden
      data-badge=""
      data-out={leaving || undefined}
      className={cx(
        "m-fade pointer-events-none flex h-badge min-w-badge items-center justify-center rounded-full bg-brand px-1 text-label-small text-on-brand",
        className,
      )}
    >
      {shown}
    </span>
  );
}

/** On a 24px icon: `relative` wrapper around it. */
export const ON_ICON = "absolute -top-1 start-3";
