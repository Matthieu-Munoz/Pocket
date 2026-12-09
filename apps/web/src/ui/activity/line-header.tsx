"use client";

import {
  type Group,
  HOME_COPY,
  type HomeMonthKind,
  type Line,
  type LineProgress,
  lineProgressView,
  type MonthKey,
} from "@pocket/shared";
import { useId } from "react";
import type { MoveOffer } from "@/ui/home/home-data";
import { HomeLineRow } from "@/ui/home/home-line-row";
import { planLineHref } from "@/ui/home/home-view";
import { type MoveLine, useMoveMoney } from "@/ui/home/move-dialog";
import { Button } from "@/ui/system/button";

export type LineHeaderData = {
  month: MonthKey;
  current: MonthKey;
  kind: HomeMonthKind;
  progress: LineProgress;
  line: Line;
  group: Group | undefined;
  /** _Prendre sur une autre ligne_, when the line is over its plan. */
  move: MoveOffer | null;
  lines: MoveLine[];
};

/**
 * Activity filtered by one line (activity.md § Filtered by a line): the
 * line's progress for the month as on Home, then _Modifier la ligne_ and,
 * when it is over, _Prendre sur une autre ligne_.
 */
export function LineHeader({ data }: { data: LineHeaderData }) {
  const titleId = useId();
  const view = lineProgressView(data.progress, data.line, {
    kind: data.kind,
    month: data.month,
  });
  const move = useMoveMoney({
    month: data.month,
    kind: data.kind,
    lines: data.lines,
  });
  const offer = data.move;
  return (
    <section aria-labelledby={titleId} className="mt-2 mb-2">
      <h2 id={titleId} className="sr-only">
        {data.line.name}
      </h2>
      <ul className="-mx-4">
        <HomeLineRow
          line={data.line}
          group={data.group}
          view={view}
          href={null}
          onMove={
            offer
              ? () =>
                  move.open({
                    target: {
                      id: offer.target ?? data.line.id,
                      name: data.line.name,
                    },
                    over: offer.over,
                    sources: offer.sources,
                  })
              : null
          }
          actions={
            <Button
              variant="text"
              icon="edit"
              href={planLineHref(data.line.id, data.month, data.current)}
              className="-ms-3"
            >
              {HOME_COPY.editLine}
            </Button>
          }
        />
      </ul>
      {move.dialog}
    </section>
  );
}
