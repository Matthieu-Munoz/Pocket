"use client";

import { fitSegments, joinSegments } from "@pocket/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { useFitDrop } from "@/ui/plan/use-fit-drop";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import type { SubscriptionItem } from "./subscriptions-view";

/** True once the page's web fonts have loaded (false on the server). */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

/**
 * One subscription (subscriptions.md § Web layout; pocket-components § Line
 * row, plan variant): a link to the line in Plan. Expanded: one 40px line,
 * the name, the schedule in pencil, then the amount a month, the same unit
 * on every row so the column compares (_2,50 € par mois_); a yearly one's
 * schedule leads with what is paid (_29,99 € par an, en mars, prélevé le 20_).
 * Medium and compact, as Android: the name and the amount, then the summary
 * and the unit. The summary shows whole when it fits and drops whole
 * segments only when it doesn't (bounds, mode, day, months), never an
 * ellipsis. One focus stop named by the shared spoken sentence, which keeps
 * the full schedule.
 */
export function SubscriptionRowLink({ item }: { item: SubscriptionItem }) {
  const { row, group } = item;
  const metaRef = useRef<HTMLSpanElement>(null);
  const droppable = row.columnSegments.filter(
    (s) => s.kind !== "frequency",
  ).length;
  // Fitted again once the web fonts are in: a fit measured in the fallback
  // font would otherwise keep its drops though the box never changed width.
  const fonts = useFontsReady();
  const drop = useFitDrop(
    metaRef,
    droppable,
    `${joinSegments(row.columnSegments)}${fonts ? "" : " (fallback)"}`,
  );
  const summary = joinSegments(fitSegments(row.columnSegments, drop));

  return (
    <li>
      <Link
        href={`/plan?line=${row.lineId}`}
        className={cx(
          "state-layer grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] max-[18.75rem]:grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-0.5 rounded-small px-4 py-3 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
          "expanded:min-h-10 expanded:grid-cols-[auto_auto_minmax(0,1fr)_auto] expanded:gap-x-2 expanded:py-1",
        )}
      >
        {/* Named from its content (WCAG 2.5.3, label in name): what is
            seen is hidden from the tree, the spoken sentence is read. */}
        <span aria-hidden="true" className="contents">
          {group ? (
            <GroupAvatar
              color={group.color}
              icon={group.icon}
              size="dense"
              className="row-span-2 self-center expanded:row-span-1 expanded:me-1"
            />
          ) : (
            <span className="row-span-2 size-avatar-dense expanded:row-span-1 expanded:me-1" />
          )}
          <span className="col-start-2 row-start-1 min-w-0 text-body-large text-on-surface">
            {row.name}
          </span>
          <span
            ref={metaRef}
            data-schedule
            className="col-start-2 row-start-2 min-w-0 overflow-hidden whitespace-nowrap max-[18.75rem]:whitespace-normal text-body-medium text-pencil expanded:col-start-3 expanded:row-start-1"
          >
            {summary}
          </span>
          <span className="col-start-3 row-start-1 justify-self-end max-[18.75rem]:col-start-2 max-[18.75rem]:row-start-3 max-[18.75rem]:justify-self-start whitespace-nowrap expanded:col-start-4">
            <MoneyText cents={row.column.cents} style="pencil" inRow />
            <span className="hidden text-body-medium text-pencil expanded:inline">
              {` ${row.column.unit}`}
            </span>
          </span>
          <span className="col-start-3 row-start-2 justify-self-end max-[18.75rem]:col-start-2 max-[18.75rem]:row-start-4 max-[18.75rem]:justify-self-start whitespace-nowrap text-body-medium text-pencil expanded:hidden">
            {row.column.unit}
          </span>
          {row.usual ? (
            <span className="col-span-2 col-start-2 row-start-3 max-[18.75rem]:col-span-1 max-[18.75rem]:row-start-5 text-body-medium text-on-surface-variant expanded:col-span-3 expanded:row-start-2">
              {row.usual}
            </span>
          ) : null}
        </span>
        <span className="sr-only">{row.spoken}</span>
      </Link>
    </li>
  );
}
