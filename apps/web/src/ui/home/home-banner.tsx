"use client";

import {
  bannerFor,
  type CheckInBanner,
  FIRST_MONTH_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  type PendingTransfer,
  pendingTransfersKey,
} from "@pocket/shared";
import { type ReactNode, useId, useState, useSyncExternalStore } from "react";
import type { PendingLook } from "@/ui/accounts/accounts-view";
import { PendingRowAvatar, usePendingActions } from "@/ui/accounts/pending";
import { checkInBannerTarget } from "@/ui/checkin/checkin-view";
import { bannerTarget } from "@/ui/close/close-view";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { bannerShown } from "./home-view";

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
  // _Plus tard_: the first month it was said for, on this device.
  restart: "pocket.home.restartOffer",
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
  return kind === "local" || kind === "restart"
    ? window.localStorage
    : window.sessionStorage;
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

/** Closes a banner: it collapses within 150 ms (Home banner, Motion), then is remembered. */
function useClosing() {
  const [closing, setClosing] = useState(false);
  const close = (kind: BannerStorage, key: string) => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    setTimeout(
      () => {
        dismiss(kind, key);
        setClosing(false);
      },
      reduce ? 0 : 150,
    );
  };
  return { closing, close };
}

/** Show only the highest-priority task, keeping the Pocket mounted in the
 * same position as reminders are dismissed or completed. */
export function HomeBanner({
  children,
  restart = null,
  pending,
  pots,
  monthToClose = null,
  checkIn = null,
  one,
  today,
}: {
  restart?: MonthKey | null;
  children?: ReactNode;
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
  const dismissed = useSyncExternalStore(
    subscribe,
    () => readDismissed("restart"),
    () => UNKNOWN,
  );
  const banner = bannerFor({
    syncFailed: 0,
    monthToClose,
    checkIn: checkIn ? { spent: checkIn.spent } : null,
    pendingTransfers: pending,
    pots,
  });
  const task = banner ? (
    <TaskBanner
      banner={banner}
      pending={pending}
      monthToClose={monthToClose}
      checkIn={checkIn}
      one={one}
      today={today}
    />
  ) : null;
  const offer = restart !== null && dismissed !== restart;
  return (
    <>
      {offer ? (
        <RestartBanner month={restart} unknown={dismissed === UNKNOWN} />
      ) : !banner?.pending ? (
        task
      ) : null}
      {children}
      {!offer && banner?.pending ? task : null}
    </>
  );
}

/** _Repartir de tes soldes d’aujourd’hui ?_: _Repartir_ opens setup's last step, _Plus tard_ closes it. */
function RestartBanner({
  month,
  unknown,
}: {
  month: MonthKey;
  unknown: boolean;
}) {
  const id = useId();
  const { closing, close } = useClosing();
  return (
    <div className={bannerClass(unknown, closing)}>
      <section
        aria-labelledby={id}
        className="min-h-0 overflow-hidden"
        inert={closing}
      >
        <div className="pb-6">
          <div className="mt-2 flex items-start gap-2 rounded-large bg-surface-container-low py-3 ps-4 pe-2 medium:mt-0 medium:gap-4">
            <Icon
              name="event_repeat"
              className="mt-0.5 shrink-0 text-on-surface-variant"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 id={id} className="pe-2 text-body-large text-on-surface">
                {FIRST_MONTH_COPY.offerTitle}
              </h2>
              <p className="pe-2 text-body-medium text-on-surface-variant">
                {FIRST_MONTH_COPY.offerText}
              </p>
              <div className="flex flex-wrap justify-end medium:gap-2">
                <Button
                  variant="text"
                  tone="muted"
                  onClick={() => close("restart", month)}
                >
                  {FIRST_MONTH_COPY.offerLater}
                </Button>
                <Button variant="text" href="/setup/already">
                  {FIRST_MONTH_COPY.offerAccept}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

const bannerClass = (unknown: boolean, gone: boolean) =>
  cx(
    unknown && "invisible",
    "pocket-arrive grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-150 motion-safe:ease-standard-spatial-default",
    gone ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
  );

/** Urgent banners precede the Pocket. A transfer is a reminder below it,
 * with the same actions as the pending row once the user opens it. */
function TaskBanner({
  banner,
  pending,
  monthToClose,
  checkIn,
  one,
  today,
}: {
  banner: NonNullable<ReturnType<typeof bannerFor>>;
  pending: PendingTransfer[];
  monthToClose: MonthKey | null;
  checkIn: CheckInBanner | null;
  one: PendingLook | null;
  today: IsoDate;
}) {
  const id = useId();
  const target =
    banner.kind === "checkIn" && checkIn
      ? checkInBannerTarget(checkIn.week)
      : bannerTarget(banner.kind, monthToClose, pendingTransfersKey(pending));
  const dismissed = useSyncExternalStore(
    subscribe,
    () => readDismissed(target.storage),
    () => UNKNOWN,
  );
  const { closing, close } = useClosing();
  const actions = usePendingActions({ today, pending });
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const unknown = dismissed === UNKNOWN;
  if (!unknown && !bannerShown(target.key, dismissed)) {
    return null;
  }
  const look =
    one !== null && banner.pending?.one?.id === one.transfer.id ? one : null;
  const settled = look ? actions.states[look.transfer.id] : undefined;
  // Settled on the banner, it collapses as ✕ does; _Annuler_ brings it back.
  const gone = closing || settled === "gone";
  const closeButton = (
    <IconButton
      icon="close"
      label="Fermer"
      className="text-on-surface-variant"
      onClick={() => close(target.storage, target.key)}
    />
  );
  if (banner.pending) {
    const { total, spoken } = banner.pending;
    const expanded = target.key === expandedKey;
    return (
      <div className={bannerClass(unknown, gone)}>
        <section
          aria-label={look?.view.spoken ?? spoken}
          className="min-h-0 overflow-hidden"
          inert={gone}
        >
          <div
            className={cx(
              "mt-3 rounded-large border-[1.5px] motion-safe:transition-colors motion-safe:duration-(--duration-effects-default)",
              !expanded
                ? "border-transparent"
                : settled === "done"
                  ? "border-solid border-ink"
                  : "border-dashed border-pencil-line",
            )}
          >
            <h2 id={id} className="text-body-medium text-on-surface">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`${id}-actions`}
                className="state-layer flex min-h-touch-target w-full items-center gap-2 rounded-large px-2 py-1 text-start text-on-surface-variant focus-visible:-outline-offset-2"
                onClick={() => setExpandedKey(expanded ? null : target.key)}
              >
                <Icon
                  name="swap_horiz"
                  size={20}
                  className="shrink-0 text-on-surface-variant"
                />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {banner.headline}
                  {total ? (
                    <>
                      {" "}
                      · <MoneyText cents={total.cents} style="pencil" inRow />
                    </>
                  ) : null}
                </span>
                <Icon
                  name={expanded ? "expand_less" : "expand_more"}
                  size={20}
                  className="shrink-0 text-on-surface-variant"
                />
              </button>
            </h2>
            <div id={`${id}-actions`} hidden={!expanded}>
              {look ? (
                <div className="flex items-center gap-3 px-3">
                  <PendingRowAvatar avatar={look.avatar} />
                  <p className="min-w-0 text-body-medium text-on-surface-variant wrap-anywhere">
                    {look.view.why}
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-x-1 p-1">
                {look ? (
                  <>
                    <Button
                      variant="text"
                      tone="muted"
                      writes
                      disabled={settled !== undefined}
                      onClick={() =>
                        void actions.remove(look, look.view.ignoredMessage)
                      }
                    >
                      {look.view.ignoreLabel}
                    </Button>
                    <Button
                      variant="text"
                      writes
                      disabled={settled !== undefined}
                      onClick={() => void actions.done(look)}
                    >
                      {look.view.doneLabel}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="text"
                    href={target.href}
                    aria-label={banner.actionLabel}
                  >
                    {banner.action}
                  </Button>
                )}
                {closeButton}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={bannerClass(unknown, gone)}>
      <section
        aria-labelledby={id}
        className="min-h-0 overflow-hidden"
        inert={gone}
      >
        <div className="pb-6">
          <div className="mt-2 flex min-h-18 items-center gap-2 rounded-large bg-surface-container-low py-3 ps-4 pe-2 medium:mt-0 medium:gap-4">
            <Icon
              name={banner.icon}
              className="shrink-0 text-on-surface-variant"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <h2
                id={id}
                className="max-[18.75rem]:line-clamp-none line-clamp-2 text-body-large text-on-surface medium:line-clamp-none"
              >
                {banner.headline}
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
          </div>
        </div>
      </section>
    </div>
  );
}
