"use client";

import type { FilledPocketView } from "@pocket/shared";
import Link from "next/link";
import { MoneyInText } from "@/ui/pocket/money-text";
import { BarFill } from "@/ui/system/bar-fill";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { groupVars, iconOf, percent } from "./look";
import { Spoken } from "./spoken";

/** One drawing, no target. Home supplies its link. Comptes owns the link
 * around a larger tile and a still, non-interactive detail. */
export function PocketDrawing({
  pot,
  lid = false,
  size = "home",
  choice,
}: {
  pot: FilledPocketView;
  lid?: boolean;
  size?: "home" | "tile" | "detail";
  /** Clôture's share: what is chosen. Another one moves both levels (450 ms). */
  choice?: string;
}) {
  // Kept behind today's level, unseen, while they are the same: a later one
  // grows out of it, and goes back to it.
  const { level, laterLevel } = pot;
  const later = Math.max(level, laterLevel ?? 0);
  return (
    <span
      aria-hidden
      className={
        size === "home"
          ? "obj-pot obj-lift mb-2"
          : size === "tile"
            ? "obj-pot obj-lift"
            : "obj-pot"
      }
      style={groupVars(pot.color)}
      data-pot-size={size}
      data-lid={lid || undefined}
    >
      {laterLevel !== undefined || size === "detail" ? (
        choice === undefined ? (
          <span
            className="obj-pot-later"
            data-some={later > level || undefined}
            style={{ blockSize: percent(later) }}
          />
        ) : (
          <BarFill
            big
            scope={choice}
            className="obj-pot-later"
            style={{ blockSize: percent(later) }}
          />
        )
      ) : null}
      <BarFill
        big={choice !== undefined}
        scope={choice ?? String(laterLevel)}
        className="obj-pot-level"
        data-some={level > 0 || undefined}
        data-full={level >= 1 || undefined}
        style={{ blockSize: percent(level) }}
      />
      {lid ? <span className="obj-pot-lid" /> : null}
      <Icon
        name={iconOf(pot.icon)}
        className={
          size === "home"
            ? undefined
            : size === "tile"
              ? "[--icon-size:1.375rem]!"
              : "[--icon-size:1.75rem]!"
        }
      />
    </span>
  );
}

/**
 * A savings pot, filled up to its goal (pocket-objects § Filled pocket); it
 * leads to the pot. `laterLevel` (Comptes) and `lid`, a goal reached, are
 * options Home doesn't use.
 */
export function FilledPocket({
  pot,
  href,
  lid = false,
}: {
  pot: FilledPocketView;
  href: string;
  /** The yellow lid of a pot that reached its goal. */
  lid?: boolean;
}) {
  return (
    <Link
      href={href}
      // Its four rows are its row's (subgrid): the amounts share a line (FH-07).
      className="obj-object relative row-span-4 grid w-full grid-rows-subgrid content-start justify-items-center gap-y-0 rounded-slip text-center text-object-detail/4.5 text-on-surface active:brightness-95"
    >
      <Spoken name={pot.spoken}>
        <PocketDrawing pot={pot} lid={lid} />
        {/* Its name wraps by words, whole (200 % zoom: nothing is cut;
            FV-08); the subgrid keeps the amounts on one line. */}
        <span className="max-w-full self-start wrap-break-word">
          {pot.name}
        </span>
        {/* A long amount (_121 763,18 €_) shrinks with its column, three
            a row, so it never comes closer to its neighbour's than the
            pots' gap (FZ-08). The tile is no container: that would cut
            it from its row's subgrid. */}
        <span
          className={cx(
            "max-w-full text-amount-pot num-ink max-narrow:break-words max-narrow:whitespace-normal",
            pot.amount.length > 9 &&
              // A third of the row, less its gaps: 6.8em holds the amount.
              "@min-object-sm/pots:text-[length:min(var(--text-amount-pot),calc((100cqi_-_2*var(--spacing-object-gap))/20.4))]",
          )}
        >
          <CrossFade quiet text={pot.amount} align="center" />
        </span>
        <span className="max-w-full text-object-caption-loose text-pencil wrap-anywhere">
          <MoneyInText text={pot.goal} />
        </span>
      </Spoken>
    </Link>
  );
}

/**
 * The pots, three a row from the start edge, two from 160 % text, then
 * _Toutes les poches (9)_.
 */
export function FilledPockets({
  pots,
  all,
  allHref,
  hrefOf,
}: {
  pots: readonly FilledPocketView[];
  all: string | null;
  allHref: string;
  hrefOf: (pot: FilledPocketView) => string;
}) {
  return (
    <div className="@container/pots">
      <ul className="grid grid-cols-2 gap-x-object-gap gap-y-4 @min-object-sm/pots:grid-cols-3">
        {pots.map((pot) => (
          <li
            key={pot.id}
            className="row-span-4 grid min-w-0 grid-rows-subgrid gap-y-0"
          >
            <FilledPocket pot={pot} href={hrefOf(pot)} />
          </li>
        ))}
      </ul>
      {all ? (
        <Link
          href={allHref}
          className="state-layer touch-target mt-2 -ms-4 inline-flex min-h-button items-center rounded-full px-4 text-label-large text-primary"
        >
          {all}
        </Link>
      ) : null}
    </div>
  );
}
