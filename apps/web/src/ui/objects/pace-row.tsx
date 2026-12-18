"use client";

import { PACE_COPY, type PaceView } from "@pocket/shared";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PENCIL } from "./look";
import { Spoken } from "./spoken";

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
  // Side by side, day and week share the row 1 : 1.2 as the lock's grid,
  // and the week drops under the day where both figures don't fit: a figure
  // never wraps (RC24) or runs into the other.
  const worth = (amount: string, label: string, grow: string) => (
    <span className={cx("min-w-0 @min-object-sm/pocket:min-w-min", grow)}>
      <span
        className={cx(
          "block max-narrow:whitespace-normal max-narrow:wrap-break-word",
          onOpen ? "text-amount-pace num-ink" : cx(PENCIL.pace, "text-pencil"),
        )}
      >
        <CrossFade text={amount} quiet align="start" />
      </span>
      <span className="obj-note block text-object-detail">{label}</span>
    </span>
  );
  const row =
    "relative mx-2 mt-2 flex min-h-11 w-[calc(100%-1rem)] items-center gap-2 rounded-slip py-2 ps-3 pe-2 text-start";
  const content = (
    <>
      <span
        className={cx(
          "grid min-w-0 flex-1 gap-x-2 gap-y-1",
          view.week !== null &&
            "@min-object-sm/pocket:flex @min-object-sm/pocket:flex-wrap",
        )}
      >
        {worth(view.day, PACE_COPY.day, "flex-[1_1_0]")}
        {view.week !== null
          ? worth(view.week, PACE_COPY.week, "flex-[1.2_1_0]")
          : null}
      </span>
      {onOpen ? (
        <Icon name="chevron_right" size={20} className="opacity-75" />
      ) : null}
    </>
  );
  if (!onOpen)
    return (
      <div className={row}>
        <Spoken name={view.spokenPlain}>{content}</Spoken>
      </div>
    );
  return (
    <button
      type="button"
      className={cx("state-layer focus-inset", row)}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <Spoken name={view.spoken}>{content}</Spoken>
    </button>
  );
}
