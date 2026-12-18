"use client";

import type { ReactNode } from "react";
import {
  SegmentedButtons,
  type SegmentedButtonsProps,
} from "@/ui/system/segmented-buttons";

/**
 * The lock's one tray (prototypes/plan/plan.css `.tray`, findings ledger
 * RC10, WS-20): stuck to the bottom of a pane or a form, in the object
 * fill with a 20px top radius and `elevation.tray` cast upward (black in
 * dark). It holds an optional two-way choice (the kit's plain segmented
 * buttons), an optional note in pencil, then the actions: the primary
 * first and widest, then a text button. From 1200 it floats in the pane,
 * every corner round.
 */
export function Tray<V extends string>({
  choice,
  note,
  primary,
  secondary,
  hidden,
}: {
  choice?: Omit<SegmentedButtonsProps<V>, "plain">;
  note?: ReactNode;
  primary: ReactNode;
  secondary?: ReactNode;
  hidden?: boolean;
}) {
  return (
    <div className="obj-tray" hidden={hidden}>
      {choice ? <SegmentedButtons {...choice} plain className="mb-3" /> : null}
      {note ? (
        <p className="mb-3 text-object-detail/5 text-pencil">{note}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <div
          data-tray-primary=""
          className="flex flex-1 *:flex-1 large:flex-none"
        >
          {primary}
        </div>
        {secondary}
      </div>
    </div>
  );
}
