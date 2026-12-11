"use client";

import {
  bannerFor,
  type Id,
  type MonthKey,
  type PendingTransfer,
  pendingTransfersKey,
} from "@pocket/shared";
import { useId, useState, useSyncExternalStore } from "react";
import { bannerTarget } from "@/ui/close/close-view";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { bannerShown } from "./home-view";

/**
 * What ✕ closed: the pending transfers' set (`pendingTransfersKey`, kept
 * until it changes) and the month to close (`close:2026-11`, kept for the
 * session: until the next app start, home.md § Banners).
 */
const DISMISSED_KEY = {
  local: "pocket.home.pendingBanner",
  session: "pocket.home.closeBanner",
} as const;
type BannerStorage = keyof typeof DISMISSED_KEY;
const CHANGED = "pocket:pending-banner";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGED, listener);
  };
}

function storageOf(kind: BannerStorage): Storage {
  return kind === "session" ? window.sessionStorage : window.localStorage;
}

function readDismissed(kind: BannerStorage): string | null {
  try {
    return storageOf(kind).getItem(DISMISSED_KEY[kind]);
  } catch {
    return null;
  }
}

function dismiss(kind: BannerStorage, key: string) {
  try {
    storageOf(kind).setItem(DISMISSED_KEY[kind], key);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * The server can't know what ✕ closed: until the browser says, the banner
 * keeps its room, invisible, so nothing under it moves when it shows (a
 * click aimed at the hero during hydration would land on it); a closed one
 * then collapses.
 */
const UNKNOWN = "\u0000";

/**
 * Home's banner (pocket-components § Home banner; home.md § Banners): on the
 * web the month to close (_Novembre est terminé_, _Clôturer_ → its close,
 * ✕ hides it for the session) and the pending transfers' one (_180 € à
 * reprendre de la poche Voyage_, _Voir_ → Comptes' _Virements à faire_, ✕
 * hides it until the set changes); no queue, and the check-in comes in
 * Phase 6. A region named by its headline, before the hero.
 */
export function HomeBanner({
  pending,
  pots,
  monthToClose = null,
}: {
  /** Live and undone. */
  pending: PendingTransfer[];
  pots: { id: Id; name: string }[];
  /** The earliest past month not closed (Phase 5): _Novembre est terminé_. */
  monthToClose?: MonthKey | null;
}) {
  const id = useId();
  const banner = bannerFor({
    syncFailed: 0,
    monthToClose,
    checkIn: null,
    pendingTransfers: pending,
    pots,
  });
  const target = bannerTarget(
    banner?.kind ?? "pendingTransfers",
    monthToClose,
    pendingTransfersKey(pending),
  );
  const dismissed = useSyncExternalStore(
    subscribe,
    () => readDismissed(target.storage),
    () => UNKNOWN,
  );
  const [closing, setClosing] = useState(false);
  const unknown = dismissed === UNKNOWN;
  if (!banner || (!unknown && !bannerShown(target.key, dismissed))) {
    return null;
  }
  const close = () => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    // Collapses within 150 ms (pocket-components § Home banner, Motion).
    setTimeout(
      () => {
        dismiss(target.storage, target.key);
        setClosing(false);
      },
      reduce ? 0 : 150,
    );
  };
  return (
    <div
      className={cx(
        unknown && "invisible",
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
              href={target.href}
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
