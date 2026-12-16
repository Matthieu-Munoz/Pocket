"use client";

import type { FilledPocketView } from "@pocket/shared";
import Link from "next/link";
import { MoneyInText } from "@/ui/pocket/money-text";
import { CrossFade } from "@/ui/system/cross-fade";
import { Icon } from "@/ui/system/icon";
import { groupVars, iconOf, percent } from "./look";
import { Spoken } from "./spoken";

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
      style={groupVars(pot.color)}
      className="obj-object relative flex w-full flex-col items-center rounded-slip text-center text-[0.875rem]/[1.125rem] text-on-surface active:brightness-95"
    >
      <Spoken name={pot.spoken}>
        <span className="obj-pot obj-lift mb-2">
          {pot.laterLevel !== undefined ? (
            <span
              className="obj-pot-later"
              style={{ blockSize: percent(pot.laterLevel) }}
            />
          ) : null}
          {pot.level > 0 ? (
            <span
              className="obj-pot-level"
              style={{ blockSize: percent(pot.level) }}
            />
          ) : null}
          {lid ? <span className="obj-pot-lid" /> : null}
          <Icon name={iconOf(pot.icon)} />
        </span>
        <span className="max-w-full wrap-anywhere">{pot.name}</span>
        <span className="max-w-full text-amount-pot num-ink whitespace-normal wrap-anywhere">
          <CrossFade quiet text={pot.amount} align="center" />
        </span>
        <span className="max-w-full text-[0.8125rem]/[1.0625rem] text-pencil wrap-anywhere">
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
      <ul className="grid grid-cols-2 gap-x-object-gap gap-y-4 @min-[14.5rem]/pots:grid-cols-3">
        {pots.map((pot) => (
          <li key={pot.id} className="flex min-w-0">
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
