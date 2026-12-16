"use client";

import { PACE_COPY, type PaceView } from "@pocket/shared";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PENCIL } from "./look";

/**
 * The figure as a day's and a week's worth (pocket-objects § Pace row): one
 * button that opens _Ton rythme_. On a month ahead it is text in pencil,
 * with no `onOpen`.
 */
export function PaceRow({
  view,
  onOpen,
}: {
  view: PaceView;
  onOpen?: () => void;
}) {
  const worth = (amount: string, label: string) => (
    <span className="min-w-0">
      <span
        className={cx(
          "block wrap-anywhere whitespace-normal",
          onOpen ? "text-amount-pace num-ink" : cx(PENCIL.pace, "text-pencil"),
        )}
      >
        <CrossFade text={amount} quiet align="start" />
      </span>
      <span className="obj-note block text-[0.875rem]/[1.1875rem]">
        {label}
      </span>
    </span>
  );
  const row =
    "mx-2 mt-2 flex min-h-11 w-[calc(100%-1rem)] items-center gap-2 rounded-slip py-2 ps-3 pe-2 text-start";
  const content = (
    <>
      <span
        className={cx(
          "grid min-w-0 flex-1 gap-x-2 gap-y-1",
          view.week !== null && "@min-[15.5rem]/pocket:grid-cols-[1fr_1.2fr]",
        )}
      >
        {worth(view.day, PACE_COPY.day)}
        {view.week !== null ? worth(view.week, PACE_COPY.week) : null}
      </span>
      {onOpen ? (
        <Icon name="chevron_right" size={20} className="opacity-75" />
      ) : null}
    </>
  );
  if (!onOpen)
    return (
      <div className={row}>
        <span className="sr-only">{view.spokenPlain}</span>
        <span aria-hidden className="contents">
          {content}
        </span>
      </div>
    );
  return (
    <button
      type="button"
      className={cx("state-layer focus-inset", row)}
      aria-label={view.spoken}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      {content}
    </button>
  );
}
