"use client";

import {
  type Group,
  HOME_COPY,
  type Line,
  type LineProgressView,
  lineRowMeta,
} from "@pocket/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { splitFigures } from "./budget-rows";
import { LineBar, OverSwatch, OverTag } from "./line-bar";

/** The row's state layer and inset focus ring (pocket-components § Line row, States). */
export const ROW_TARGET =
  "state-layer absolute inset-0 rounded-small focus-visible:outline-offset-[-2px]";

/**
 * The trailing pair: real in ink (or _Rien dépensé_ in words), the plan in
 * pencil under it, led by the overspend tag (`+20 €`) when over (round 2,
 * item 7): `amount.small` weight 600 `pocket.over` on `surfaceContainerHigh`.
 */
function Trailing({ view, scope }: { view: LineProgressView; scope: string }) {
  const { remaining, trailing } = view;
  if (remaining) {
    return (
      <span className="flex flex-col items-end text-end @max-[17.5rem]/row:items-start @max-[17.5rem]/row:text-start">
        <span
          data-testid="line-remaining"
          className={cx(
            "text-title-medium tabular wrap-anywhere",
            remaining.tone === "over" ? "text-over" : "text-ink",
          )}
        >
          <CrossFade text={remaining.text} scope={scope} />
        </span>
        <span className="flex flex-wrap items-center justify-end gap-x-1 text-body-medium text-on-surface-variant @max-[17.5rem]/row:justify-start">
          <span data-testid="line-spent" className="tabular wrap-anywhere">
            <CrossFade text={trailing.text} scope={scope} />
          </span>
          {view.plan ? (
            <span className="num-pencil text-pencil wrap-anywhere whitespace-normal">
              <CrossFade text={view.plan} scope={scope} />
            </span>
          ) : null}
          {view.rollover ? (
            <Icon name="redo" size={18} className="text-pencil" />
          ) : null}
        </span>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end text-end max-[18.75rem]:items-start max-[18.75rem]:text-start">
      <span
        className={cx(
          "whitespace-nowrap",
          trailing.kind === "real" && "text-amount-body num-ink text-ink",
          trailing.kind === "words" && "text-body-medium text-pencil",
          trailing.kind === "planned" &&
            "text-amount-body num-pencil text-pencil font-(--pencil-amount-body-font-weight)",
        )}
      >
        <CrossFade text={trailing.text} scope={scope} />
      </span>
      {view.plan ? (
        <span className="flex items-center gap-1 whitespace-nowrap max-[24.375rem]:flex-wrap max-[24.375rem]:justify-end max-[18.75rem]:justify-start text-amount-small num-pencil text-pencil font-(--pencil-amount-small-font-weight)">
          {view.overTag ? <OverTag>{view.overTag}</OverTag> : null}
          <CrossFade text={view.plan} scope={scope} />
          {view.rollover ? (
            <Icon name="redo" size={18} className="text-pencil" />
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

/**
 * A spending line on Home (pocket-components § Line row, § Line progress):
 * one target (Activity filtered to the line) carrying the row's sentence,
 * and _Prendre sur une autre ligne_ as its own button when the line is
 * over. Inside a main column of 600px or more the bar sits inline between
 * the name and the amounts (04-layout § Home on expanded web). A row under
 * 280px (a phone at 200 %, the line's own header at 320px) has no room for
 * two columns: the amounts go under the name and its meta, both whole. Under
 * 390px the overspend tag may go above the plan and a long word breaks, so
 * neither squeezes the other out.
 */
export function HomeLineRow({
  line,
  group,
  view,
  href,
  onMove,
  actions,
  month = "",
}: {
  /** The month the figures are of: another one is another figure, not a change (`CrossFade`). */
  month?: string;
  line: Line;
  group: Group | undefined;
  view: LineProgressView;
  /** Null: not a link (the line's own header in Activity). */
  href: string | null;
  onMove: (() => void) | null;
  /** More buttons after _Prendre sur une autre ligne_. */
  actions?: ReactNode;
}) {
  const bar = view.bar;
  const meta = lineRowMeta(view);

  const notes = [
    view.monthLine ? (
      <span key="month" className="text-body-small text-on-surface-variant">
        {splitFigures(view.monthLine.text, [
          view.monthLine.spent,
          view.monthLine.planned,
        ]).map((part, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed pieces of one sentence
            key={i}
            className={cx(
              part.figure === 0 && "num-ink text-ink",
              part.figure === 1 && "num-pencil text-pencil",
            )}
          >
            {part.text}
          </span>
        ))}
      </span>
    ) : null,
    view.carriedNote ? (
      <span key="carried" className="text-body-medium text-on-surface-variant">
        {view.carriedNote}
      </span>
    ) : null,
    view.sentence?.tone === "over" ? (
      // Ink, weight 600, led by the bar's hatch (round 2, item 7).
      <span
        key="sentence"
        className="flex items-center gap-2 text-body-medium font-semibold text-over"
      >
        <OverSwatch />
        {view.sentence.text}
      </span>
    ) : view.sentence ? (
      <span key="sentence" className="text-body-medium text-on-surface-variant">
        {view.sentence.text}
      </span>
    ) : null,
  ].filter(Boolean);

  return (
    <li className="@container/row relative rounded-small px-4 py-3">
      <div className="flex gap-4">
        {href ? (
          <Link href={href} aria-label={view.spoken} className={ROW_TARGET} />
        ) : (
          <p className="sr-only">{view.spoken}</p>
        )}
        {group ? (
          <GroupAvatar color={group.color} icon={group.icon} />
        ) : (
          <span aria-hidden className="size-avatar shrink-0" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div
            aria-hidden
            className="pointer-events-none grid grid-cols-[minmax(0,1fr)_fit-content(60%)] @max-[17.5rem]/row:grid-cols-[minmax(0,1fr)] items-start gap-x-4 gap-y-2 @min-[37.5rem]/main:grid-cols-[minmax(10rem,12.5rem)_minmax(7.5rem,1fr)_11rem] @min-[37.5rem]/main:items-center"
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-body-large text-on-surface max-[24.375rem]:whitespace-normal max-[24.375rem]:wrap-break-word">
                {line.name}
              </span>
              {meta ? (
                <span className="text-body-medium text-on-surface-variant">
                  {meta}
                </span>
              ) : null}
            </span>
            {bar && group ? (
              <LineBar
                spent={bar.spent}
                planned={bar.planned}
                carried={bar.carried}
                color={group.color}
                className="col-span-2 row-start-2 @max-[17.5rem]/row:col-span-1 @max-[17.5rem]/row:row-start-3 @min-[37.5rem]/main:col-span-1 @min-[37.5rem]/main:col-start-2 @min-[37.5rem]/main:row-start-1"
              />
            ) : null}
            <span className="col-start-2 row-start-1 @max-[17.5rem]/row:col-start-1 @max-[17.5rem]/row:row-start-2 @min-[37.5rem]/main:col-start-3">
              <Trailing view={view} scope={month} />
            </span>
          </div>
          {notes.length > 0 ? (
            <div
              aria-hidden
              className="pointer-events-none flex flex-col gap-0.5"
            >
              {notes}
            </div>
          ) : null}
          {onMove || actions ? (
            <div className="relative z-10 flex flex-wrap gap-x-4">
              {actions}
              {onMove ? (
                <Button
                  variant="text"
                  icon="swap_vert"
                  aria-haspopup="dialog"
                  className={cx(
                    !actions && "-ms-3",
                    "max-[18.75rem]:h-auto max-[18.75rem]:min-h-button max-[18.75rem]:shrink max-[18.75rem]:text-start max-[18.75rem]:whitespace-normal",
                  )}
                  onClick={onMove}
                >
                  {HOME_COPY.move}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}
