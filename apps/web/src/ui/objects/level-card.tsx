"use client";

import type { Id, LevelCardView } from "@pocket/shared";
import { BarFill } from "@/ui/system/bar-fill";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { groupVars, iconOf, keepHyphens, levelFill, PENCIL } from "./look";
import { Spoken } from "./spoken";

/**
 * What is planned to stay on an account, out of what is there today
 * (pocket-objects § Level card). Below zero: no level, the hatch.
 */
export function LevelCard({
  card,
  onOpen,
}: {
  card: LevelCardView;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      style={groupVars(card.color)}
      aria-haspopup="dialog"
      className="obj-level-card relative flex w-full flex-col px-3.5 pt-3.25 pb-3.5 text-start text-on-surface"
      onClick={onOpen}
    >
      <Spoken name={card.spoken}>
        {/* The icon on the name's first line, however many it takes (FH-10). */}
        <span className="flex items-start gap-1.75 text-object-label font-medium">
          <Icon name={iconOf(card.icon)} size={20} />
          <span className="min-w-0 wrap-anywhere">
            {keepHyphens(card.name)}
          </span>
        </span>
        <span className="mt-0.75 mb-3 flex flex-wrap items-baseline gap-x-2">
          <span className={cx(PENCIL.level, "whitespace-normal")}>
            <CrossFade quiet text={card.planned} align="start" />
          </span>
          {card.until ? (
            <span className="text-object-caption text-pencil">
              {card.until}
            </span>
          ) : null}
        </span>
        <span aria-hidden className="obj-level-track mt-auto block w-full">
          {card.below ? (
            <span className="obj-hatch" data-whole="" />
          ) : card.level !== null ? (
            <BarFill className="obj-level" {...levelFill(card.level)} />
          ) : null}
        </span>
      </Spoken>
    </button>
  );
}

/** The other accounts, two a row; an odd last one, or large text, takes a whole row. */
export function LevelCards({
  cards,
  onOpen,
}: {
  cards: readonly LevelCardView[];
  onOpen: (id: Id) => void;
}) {
  return (
    <div className="@container/cards">
      <ul className="grid gap-object-gap @min-object-md/cards:grid-cols-2">
        {cards.map((card) => (
          <li
            key={card.id}
            className={cx(
              "flex",
              card.wide && "@min-object-md/cards:col-span-2",
            )}
          >
            <LevelCard card={card} onOpen={() => onOpen(card.id)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
