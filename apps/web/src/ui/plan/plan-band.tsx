"use client";

import {
  PLAN_BAND_TITLES,
  type PlanBand,
  spokenBandLabel,
} from "@pocket/shared";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";

/**
 * A band's heading (plan.md § Android layout notes, P2): its name in
 * `titleMedium` and its subtotal in pencil `amount.title` on the receipt's
 * amount column, so the bands add up to the summary. An h2, the screen's
 * sections; one spoken sentence (_Charges, 1188 euros 48 prévus._).
 */
export function BandHeading({
  id,
  band,
}: {
  id: string;
  band: Pick<PlanBand, "kind" | "subtotal">;
}) {
  return (
    <h2 id={id} className="flex items-baseline gap-4 px-4">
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
      <Button variant="text" icon="add" writes onClick={onNew}>
        Nouvelle ligne
      </Button>
    </div>
  );
}
