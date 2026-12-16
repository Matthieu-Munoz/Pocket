"use client";

import type { Id, LevelCardView } from "@pocket/shared";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { groupVars, iconOf, PENCIL, percent } from "./look";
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
        <span className="flex items-center gap-1.75 text-[0.9375rem]/[1.25rem] font-medium">
          <Icon name={iconOf(card.icon)} size={20} />
          <span className="min-w-0 wrap-anywhere">{card.name}</span>
        </span>
        <span className="mt-0.75 mb-3 flex flex-wrap items-baseline gap-x-2">
          <span className={cx(PENCIL.level, "whitespace-normal")}>
            <CrossFade quiet text={card.planned} align="start" />
          </span>
          {card.until ? (
            <span className="text-[0.8125rem]/[1rem] text-pencil">
              {card.until}
            </span>
          ) : null}
        </span>
        <span aria-hidden className="obj-level-track mt-auto block w-full">
          {card.below ? (
            <span className="obj-hatch" data-whole="" />
          ) : card.level !== null && card.level > 0 ? (
            <span
              className="obj-level"
              data-full={card.level >= 0.995 || undefined}
              style={{ inlineSize: percent(card.level) }}
            />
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
      <ul className="grid gap-object-gap @min-[17.5rem]/cards:grid-cols-2">
        {cards.map((card) => (
          <li
            key={card.id}
            className={cx(
              "flex",
              card.wide && "@min-[17.5rem]/cards:col-span-2",
            )}
          >
            <LevelCard card={card} onOpen={() => onOpen(card.id)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
