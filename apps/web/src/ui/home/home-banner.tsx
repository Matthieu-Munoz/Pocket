"use client";

import {
  bannerFor,
  type Id,
  type PendingTransfer,
  pendingTransfersKey,
} from "@pocket/shared";
import { useId, useState, useSyncExternalStore } from "react";
import { PENDING_HREF } from "@/ui/activity/detail";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { bannerShown } from "./home-view";

/** The pending transfers the banner was closed for (`pendingTransfersKey`). */
const DISMISSED_KEY = "pocket.home.pendingBanner";
const CHANGED = "pocket:pending-banner";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGED, listener);
  };
}

function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

function dismiss(key: string) {
  try {
    window.localStorage.setItem(DISMISSED_KEY, key);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** The server can't know what ✕ closed: nothing until the browser says. */
const UNKNOWN = "\u0000";

/**
 * Home's banner (pocket-components § Home banner; home.md § Banners): on the
 * web only the pending transfers' one so far (no queue, and the month close
 * and check-in come in Phases 5 and 6). `pending` _180 € à reprendre de la
 * poche Voyage_, _Voir_ → Comptes' _Virements à faire_, and ✕, which hides
 * it until the set of pending transfers changes. A region named by its
 * headline, before the hero.
 */
export function HomeBanner({
  pending,
  pots,
}: {
  /** Live and undone. */
  pending: PendingTransfer[];
  pots: { id: Id; name: string }[];
}) {
  const id = useId();
  const key = pendingTransfersKey(pending);
  const dismissed = useSyncExternalStore(
    subscribe,
    readDismissed,
    () => UNKNOWN,
  );
  const [closing, setClosing] = useState(false);
  const banner = bannerFor({
    syncFailed: 0,
    monthToClose: null,
    checkIn: null,
    pendingTransfers: pending,
    pots,
  });
  if (!banner || dismissed === UNKNOWN || !bannerShown(key, dismissed)) {
    return null;
  }
  const close = () => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    // Collapses within 150 ms (pocket-components § Home banner, Motion).
    setTimeout(
      () => {
        dismiss(key);
        setClosing(false);
      },
      reduce ? 0 : 150,
    );
  };
  return (
    <div
      className={cx(
        "pocket-arrive grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-150 motion-safe:ease-standard-spatial-default",
        closing ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
    >
      <section
        aria-labelledby={id}
        className="min-h-0 overflow-hidden"
        inert={closing}
      >
        {/* The hero's spacing counts from the banner's bottom; it collapses with it. */}
        <div className="pb-6">
          <div className="mt-2 flex min-h-18 items-center gap-4 rounded-large bg-surface-container-low py-3 ps-4 pe-2 medium:mt-0">
            <Icon
              name={banner.icon}
              className="shrink-0 text-on-surface-variant"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 id={id} className="text-body-large text-on-surface">
                {banner.headline}
              </h2>
              {banner.supporting ? (
                <p className="text-body-medium text-on-surface-variant">
                  {banner.supporting}
                </p>
              ) : null}
            </div>
            <Button
              variant="text"
              href={PENDING_HREF}
              aria-label={
                banner.actionLabel === banner.action
                  ? undefined
                  : banner.actionLabel
              }
            >
              {banner.action}
            </Button>
            <IconButton
              icon="close"
              label="Fermer"
              className="text-on-surface-variant"
              onClick={close}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
