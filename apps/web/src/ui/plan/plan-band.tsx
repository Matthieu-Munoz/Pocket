"use client";

import {
  PLAN_BAND_TITLES,
  type PlanBand,
  spokenBandLabel,
} from "@pocket/shared";
import { MoneyText } from "@/ui/pocket/money-text";
import { CollapsingTotalRow } from "@/ui/pocket/total-row";
import { Button } from "@/ui/system/button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { NEW_LINE } from "./plan-copy";
import type { PlanBandView, PlanGroupView } from "./plan-view";

/**
 * The band's only group when it is named like the band (_Revenus_ in
 * _Revenus_) and has a header to draw (more than one line): then the band
 * shows alone, taking the header's chevron and menu (plan.md, Phase 7,
 * audit question 8). Null otherwise.
 */
export function soleBandGroup(band: PlanBandView): PlanGroupView | null {
  const [only, ...others] = band.groups;
  if (!only || others.length > 0) return null;
  if (only.rows.length === 1) return null;
  return only.group.name === PLAN_BAND_TITLES[band.kind] ? only : null;
}

/**
 * A band's heading (plan.md § Android layout notes, P2): its name in
 * `titleMedium` and its subtotal in pencil `amount.title` on the receipt's
 * amount column, so the bands add up to the summary. An h2, the screen's
 * sections; one spoken sentence (_Dépenses à date fixe, 1188 euros 48 prévus._). Standing
 * for its sole group, it collapses as a group header does, its chevron and
 * menu before the subtotal (audit X2).
 */
export function BandHeading({
  id,
  band,
  toggle,
  menu,
}: {
  id: string;
  band: Pick<PlanBand, "kind" | "subtotal">;
  /** Its sole group's collapse (`soleBandGroup`): the band row is its button. */
  toggle?: { expanded: boolean; onToggle: () => void };
  /** Its sole group's actions, before the subtotal. */
  menu?: MenuItem[];
}) {
  const title = PLAN_BAND_TITLES[band.kind];
  if (toggle) {
    return (
      <CollapsingTotalRow
        id={id}
        heading="h2"
        label={title}
        spoken={spokenBandLabel(band)}
        amount={band.subtotal}
        size="title"
        expanded={toggle.expanded}
        onToggle={toggle.onToggle}
        menu={
          menu ? (
            <Menu items={menu} label={`Plus d’actions pour ${title}`} />
          ) : undefined
        }
        className="relative"
      />
    );
  }
  return (
    // Where the title and its subtotal don't fit one line (200 %), the
    // subtotal goes under it, still on the amount column.
    <h2 id={id} className="flex flex-wrap items-baseline gap-x-4 px-4">
      <span aria-hidden="true" className="contents">
        <span className="min-w-0 flex-auto text-title-medium text-on-surface">
          {title}
        </span>
        <MoneyText
          cents={band.subtotal}
          style="pencil"
          size="title"
          inRow
          className="ms-auto whitespace-nowrap"
        />
      </span>
      <span className="sr-only">{spokenBandLabel(band)}</span>
    </h2>
  );
}

/**
 * The detail pane with no line selected, from large (plan.md § States, P8):
 * a quiet sentence and _Nouvelle ligne_, no figures, so no group total shows
 * twice on the page.
 */
export function NoLineSelected({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 pt-6">
      <p className="text-body-large text-on-surface-variant">
        Choisis une ligne pour la modifier
      </p>
      <Button variant="text" icon="add" onClick={onNew}>
        {NEW_LINE}
      </Button>
    </div>
  );
}
