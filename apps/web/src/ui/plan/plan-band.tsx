"use client";

import {
  PLAN_BAND_TITLES,
  type PlanBand,
  spokenBandLabel,
} from "@pocket/shared";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Menu, type MenuItem } from "@/ui/system/menu";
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
 * sections; one spoken sentence (_Charges, 1188 euros 48 prévus._).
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
  /** Its sole group's actions, after the heading. */
  menu?: MenuItem[];
}) {
  const parts = (
    <>
      <span aria-hidden="true" className="contents">
        <span className="min-w-0 flex-1 text-title-medium text-on-surface">
          {PLAN_BAND_TITLES[band.kind]}
        </span>
        <MoneyText
          cents={band.subtotal}
          style="pencil"
          size="title"
          inRow
          className="whitespace-nowrap"
        />
        {toggle ? (
          <Icon
            name="expand_more"
            className={cx(
              "self-center text-on-surface-variant motion-safe:transition-transform motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-spatial-fast",
              toggle.expanded && "rotate-180",
            )}
          />
        ) : null}
      </span>
      <span className="sr-only">{spokenBandLabel(band)}</span>
    </>
  );
  if (!toggle) {
    return (
      <h2 id={id} className="flex items-baseline gap-4 px-4">
        {parts}
      </h2>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <h2 id={id} className="min-w-0 flex-1">
        <button
          type="button"
          aria-expanded={toggle.expanded}
          onClick={toggle.onToggle}
          className="state-layer flex min-h-12 w-full items-baseline gap-4 rounded-small px-4 text-start"
        >
          {parts}
        </button>
      </h2>
      {menu ? (
        <Menu
          items={menu}
          label={`Plus d’actions pour ${PLAN_BAND_TITLES[band.kind]}`}
        />
      ) : null}
    </div>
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
        Nouvelle ligne
      </Button>
    </div>
  );
}
