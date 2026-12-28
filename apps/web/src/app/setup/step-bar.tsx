"use client";

import { SETUP_FLOW, type SetupFlowStep } from "@pocket/shared";
import type { Ref } from "react";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { FinishLaterButton } from "./finish-later";
import { previousStep } from "./setup-steps";

/**
 * The bar over a step, as the tour has it: the step before, how far setup is,
 * and _Terminer plus tard_. The restart opens the last step alone: only the
 * way back Home. The segments are for the eye, the title says _Étape 2 sur 4_.
 */
export function StepBar({
  step,
  restart,
  progress,
}: {
  step: SetupFlowStep;
  restart: boolean;
  /** Its first child's own children are what `moveSetupMark` moves: label, track. */
  progress: Ref<HTMLDivElement>;
}) {
  const previous = previousStep(step);
  const now = SETUP_FLOW.indexOf(step);
  return (
    <div className="-mx-4 flex h-14 shrink-0 items-center gap-1 ps-1 pe-2">
      {restart ? (
        <IconButton
          icon="arrow_back"
          label="Retour"
          href="/"
          className="size-12!"
        />
      ) : previous ? (
        <IconButton
          icon="arrow_back"
          label="Étape précédente"
          href={`/setup/${previous}`}
          className="size-12!"
        />
      ) : (
        <span className="size-12 shrink-0" />
      )}
      <div ref={progress} className="min-w-0 flex-1">
        {restart ? null : (
          <div aria-hidden>
            <span hidden />
            <div className="flex gap-1.25">
              {SETUP_FLOW.map((s, i) => (
                <span
                  key={s}
                  data-segment={i < now ? "done" : i === now ? "now" : "next"}
                  className={cx(
                    "h-1.5 flex-1 rounded-[0.1875rem]",
                    i < now
                      ? "bg-ink"
                      : i === now
                        ? "bg-hero-swipe ring-1 ring-group-mimosa-edge ring-inset dark:ring-transparent"
                        : "bg-divider",
                  )}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      {restart ? null : (
        <span className={cx("flex", TOOLTIPS_END)}>
          <FinishLaterButton />
        </span>
      )}
    </div>
  );
}
