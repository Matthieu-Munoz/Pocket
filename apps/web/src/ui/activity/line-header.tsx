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
import { useId, useState } from "react";
import { OverrideDialog } from "@/ui/plan/overrides-section";
import { planLineHref } from "@/ui/pocket/budget-rows";
import { HomeLineRow } from "@/ui/pocket/home-line-row";
import type { MoveOffer } from "@/ui/pocket/move-dialog";
import { type MoveLine, useMoveMoney } from "@/ui/pocket/move-dialog";
import { useOwnApi } from "@/ui/pocket/own-change";
import { Button, flushClasses } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { addHref, LINE_HEADER_COPY, lineHeaderMenu } from "./line-header-view";

export type LineHeaderData = {
  month: MonthKey;
  /** The header names `month` when it isn't this one: today's budget month for a line in its account's own. */
  shown: MonthKey;
  current: MonthKey;
  kind: HomeMonthKind;
  progress: LineProgress;
  line: Line;
  /** The Plan editor's sentence: _35 € chaque semaine, soit 155 € en décembre_. */
  schedule: string;
  group: Group | undefined;
  /** The line is planned in `month` (`plannedIn`): else no month override. */
  planned: boolean;
  /** _Prendre sur une autre ligne_, when the line is over its plan. */
  move: MoveOffer | null;
  lines: MoveLine[];
};

/**
 * Activity filtered by one line (activity.md § Filtered by a line): the
 * line's progress for the month as on Home, its schedule summary in pencil,
 * the text buttons _Modifier la ligne_ and _Ajouter_, and the overflow menu:
 * _Modifier la ligne_, _Changer pour ce mois seulement_ (Plan's month
 * override, the month fixed) and, when over plan, _Prendre sur une autre
 * ligne_. Like the rows under it, the amounts end before the 48px slot that
 * holds the `more_vert`, so they share one right edge.
 */
export function LineHeader({ data }: { data: LineHeaderData }) {
  const titleId = useId();
  const api = useOwnApi();
  const [overriding, setOverriding] = useState(false);
  const view = lineProgressView(data.progress, data.line, {
    kind: data.kind,
    month: data.month,
    shown: data.shown,
  });
  const move = useMoveMoney({
    month: data.month,
    kind: data.kind,
    lines: data.lines,
  });
  const offer = data.move;
  const editHref = planLineHref(data.line.id, data.month, data.current);

  const menu: MenuItem[] = lineHeaderMenu({
    closed: data.kind === "closed",
    canMove: offer !== null,
    planned: data.planned,
  }).map(({ label, action }) => {
    if (action === "edit") return { label, icon: "edit", href: editHref };
    if (action === "overrideMonth") {
      return {
        label,
        icon: "edit_calendar",
        onSelect: () => setOverriding(true),
      };
    }
    return {
      label,
      icon: "swap_vert",
      onSelect: () => {
        if (!offer) return;
        move.open({
          target: { id: offer.target ?? data.line.id, name: data.line.name },
          month: offer.month,
          over: offer.over,
          sources: offer.sources,
        });
      },
    };
  });

  return (
    <section
      aria-labelledby={titleId}
      className="relative mt-2 mb-2 max-[18.75rem]:-mx-4"
    >
      <h2 id={titleId} className="sr-only">
        {data.line.name}
      </h2>
      {/* The rows' 48px end slot, where their `more_vert` shows. A phone at
          200 % has no room for it: the menu goes under the row. */}
      <ul className="me-8 max-[18.75rem]:me-0">
        <HomeLineRow
          line={data.line}
          group={data.group}
          view={view}
          // Another month or another line: other figures, not a change.
          month={`${data.line.id} ${data.month}`}
          href={null}
          onMove={null}
          actions={
            <>
              <p className="basis-full pt-1 text-body-medium text-pencil">
                {data.schedule}
              </p>
              {/* One box, so the buttons start on one edge when they wrap. */}
              <div
                className={cx(flushClasses("start"), "flex flex-wrap gap-x-2")}
              >
                <Button variant="text" icon="edit" href={editHref}>
                  {HOME_COPY.editLine}
                </Button>
                <Button variant="text" icon="add" href={addHref(data.line.id)}>
                  {LINE_HEADER_COPY.add}
                </Button>
              </div>
            </>
          }
        />
      </ul>
      <div
        className={`absolute end-1 top-1 max-[18.75rem]:static max-[18.75rem]:me-1 max-[18.75rem]:ms-auto max-[18.75rem]:w-fit ${TOOLTIPS_END}`}
      >
        <Menu items={menu} label={`Plus d’actions pour ${data.line.name}`} />
      </div>
      {move.dialog}
      <OverrideDialog
        open={overriding}
        fixed
        line={data.line}
        month={data.month}
        current={data.current}
        onClose={() => setOverriding(false)}
        onSave={async (month, amount) => {
          await api.lineOverridesPut({
            params: { id: data.line.id, month },
            body: { amount },
          });
          setOverriding(false);
        }}
      />
    </section>
  );
}
