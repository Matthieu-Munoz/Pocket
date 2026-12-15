"use client";

import {
  bannerFor,
  type CheckInBanner,
  type Id,
  type IsoDate,
  type MonthKey,
  type PendingTransfer,
  pendingTransfersKey,
} from "@pocket/shared";
import { useId, useState, useSyncExternalStore } from "react";
import type { PendingLook } from "@/ui/accounts/accounts-view";
import { PendingRowAvatar, usePendingActions } from "@/ui/accounts/pending";
import { checkInBannerTarget } from "@/ui/checkin/checkin-view";
import { bannerTarget } from "@/ui/close/close-view";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { bannerShown, twoLines } from "./home-view";

/**
 * What ✕ closed: the pending transfers' set (`pendingTransfersKey`, kept
 * until it changes), the month to close (`close:2026-11`) and the week to
 * review (`checkIn:2026-12-07`), both kept for the session: until the next
 * app start, home.md § Banners.
 */
const DISMISSED_KEY = {
  local: "pocket.home.pendingBanner",
  session: "pocket.home.closeBanner",
  checkIn: "pocket.home.checkInBanner",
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
  return kind === "local" ? window.localStorage : window.sessionStorage;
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
 * ✕ hides it for the session), the week's check-in (_Le point de la
 * semaine_, _189 € dépensés cette semaine._, _Faire le point_ → the check-in,
 * ✕ hides that week's for the session; Phase 6) and the pending transfers'
 * one, ✕ hiding it until the set changes; no queue. A region named by its
 * headline, before the hero.
 *
 * The pending transfers' banner takes the pending row's look, the dashed
 * `pocket.pencilLine` outline (owner round 2, item 9; home.md § The
 * pending-transfers banner): one transfer shows its source avatar, _180 € à
 * reprendre de la poche Voyage_, the row's why and the row's _Ignorer_ and
 * _C’est fait_ as text buttons (the same delete and restore, the same
 * _C’est fait_ as Comptes), named by the row's spoken label; several read
 * _2 virements à faire · 306,40 €_ (the total in pencil), _Voir_ → Comptes'
 * _Virements à faire_.
 *
 * At compact its words take two lines at most (audit M4): the actions sit
 * beside the close button, and the second line waits for 600px, as does one
 * transfer's avatar. Its two actions go under its sentence when the sentence
 * wouldn't fit in two lines beside them (a longer pot name or amount, a
 * narrow window, large text): the pot's name is never cut to make room.
 */
export function HomeBanner({
  pending,
  pots,
  monthToClose = null,
  checkIn = null,
  one,
  today,
}: {
  /** Live and undone. */
  pending: PendingTransfer[];
  pots: { id: Id; name: string }[];
  /** The earliest past month not closed (Phase 5): _Novembre est terminé_. */
  monthToClose?: MonthKey | null;
  /** The month summary's `checkIn` while the week's check-in is due (Phase 6). */
  checkIn?: CheckInBanner | null;
  /** The one pending transfer's row (load-home), null unless exactly one. */
  one: PendingLook | null;
  /** _C’est fait_ records the transfer today. */
  today: IsoDate;
}) {
  const id = useId();
  const banner = bannerFor({
    syncFailed: 0,
    monthToClose,
    checkIn: checkIn ? { spent: checkIn.spent } : null,
    pendingTransfers: pending,
    pots,
  });
  const target =
    banner?.kind === "checkIn" && checkIn
      ? checkInBannerTarget(checkIn.week)
      : bannerTarget(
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
  const actions = usePendingActions({ today, pending });
  const unknown = dismissed === UNKNOWN;
  if (!banner || (!unknown && !bannerShown(target.key, dismissed))) {
    return null;
  }
  const look =
    one !== null && banner.pending?.one?.id === one.transfer.id ? one : null;
  const settled = look ? actions.states[look.transfer.id] : undefined;
  // Settled on the banner, it collapses as ✕ does; _Annuler_ brings it back.
  const gone = closing || settled === "gone";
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
  const closeButton = (
    <IconButton
      icon="close"
      label="Fermer"
      className="text-on-surface-variant"
      onClick={close}
    />
  );
  const total = banner.pending?.total ?? null;
  return (
    <div
      className={cx(
        unknown && "invisible",
        "pocket-arrive grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-150 motion-safe:ease-standard-spatial-default",
        gone ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
    >
      <section
        aria-labelledby={id}
        className="min-h-0 overflow-hidden"
        inert={gone}
      >
        {/* The hero's spacing counts from the banner's bottom; it collapses with it. */}
        <div className="pb-6">
          <div
            className={cx(
              "mt-2 flex min-h-18 gap-2 rounded-large py-3 ps-4 pe-2 medium:mt-0 medium:gap-4",
              look ? "items-start" : "items-center",
              banner.pending
                ? cx(
                    // The pending row's look: money still to move, not an alert.
                    "border-[1.5px] motion-safe:transition-colors motion-safe:duration-(--duration-effects-default)",
                    settled === "done"
                      ? "border-solid border-ink"
                      : "border-dashed border-pencil-line",
                  )
                : "bg-surface-container-low",
            )}
          >
            {look ? (
              <>
                {/* Under 600px its width goes to the words, which name the pot. */}
                <span aria-hidden className="shrink-0 pt-1 max-medium:hidden">
                  <PendingRowAvatar avatar={look.avatar} />
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 gap-y-1 medium:gap-x-4 medium:pt-2">
                  <div className="flex min-w-0 max-w-full flex-auto flex-col medium:min-w-[min(100%,16rem)] medium:flex-1">
                    {/* As wide as the sentence on two lines, unseen: under 600px
                        this alone sizes the column, so the actions wrap when
                        the sentence needs their room. */}
                    <span
                      aria-hidden
                      data-lines={twoLines(banner.headline)}
                      className="invisible block h-0 overflow-hidden whitespace-pre text-body-medium before:content-[attr(data-lines)] medium:hidden"
                    />
                    <h2
                      id={id}
                      className="max-[18.75rem]:line-clamp-none line-clamp-2 w-0 min-w-full text-body-medium text-on-surface medium:line-clamp-none medium:w-auto medium:min-w-0 medium:text-body-large"
                    >
                      <span aria-hidden>{banner.headline}</span>
                      <span className="sr-only">{look.view.spoken}</span>
                    </h2>
                    <p
                      aria-hidden
                      className="text-body-small text-on-surface-variant max-medium:hidden"
                    >
                      {look.view.why}
                    </p>
                  </div>
                  <div className="ms-auto flex flex-wrap items-center justify-end medium:gap-2">
                    <Button
                      variant="text"
                      className="max-medium:px-2!"
                      tone="muted"
                      writes
                      disabled={settled === "done"}
                      onClick={() =>
                        void actions.remove(look, look.view.ignoredMessage)
                      }
                    >
                      {look.view.ignoreLabel}
                    </Button>
                    <Button
                      variant="text"
                      className="max-medium:px-2!"
                      writes
                      disabled={settled === "done"}
                      onClick={() => void actions.done(look)}
                    >
                      {look.view.doneLabel}
                    </Button>
                  </div>
                </div>
                {closeButton}
              </>
            ) : (
              <>
                <Icon
                  name={banner.icon}
                  className="shrink-0 text-on-surface-variant"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <h2
                    id={id}
                    className="max-[18.75rem]:line-clamp-none line-clamp-2 text-body-large text-on-surface medium:line-clamp-none"
                  >
                    {total && banner.pending ? (
                      <>
                        <span aria-hidden>
                          {banner.headline} ·{" "}
                          <MoneyText cents={total.cents} style="pencil" inRow />
                        </span>
                        <span className="sr-only">{banner.pending.spoken}</span>
                      </>
                    ) : (
                      banner.headline
                    )}
                  </h2>
                  {banner.supporting ? (
                    <p className="text-body-medium text-on-surface-variant max-medium:sr-only">
                      {banner.supporting}
                    </p>
                  ) : null}
                </div>
                <Button
                  variant="text"
                  className="max-medium:px-2!"
                  href={target.href}
                  aria-label={
                    banner.actionLabel === banner.action
                      ? undefined
                      : banner.actionLabel
                  }
                >
                  {banner.action}
                </Button>
                {closeButton}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
