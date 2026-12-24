"use client";
// The first sync's progress, over the budget it brings (the gate's; the page
// before it, unlock.tsx, comes only to a browser without its key).
import { KEYS_COPY as C, percentText } from "@pocket/shared";
import type { Ref } from "react";

/**
 * _Récupération de tes données… 42 %_ while the first pull runs: a
 * determinate bar (pairing.md § Added: first sync). `progress`: the sync's
 * (0 to 1), null until the relay has said how much there is. It covers at
 * once; `leaving`: it fades out over the budget.
 */
export function FirstSync({
  progress,
  leaving = false,
  ref,
}: {
  progress: number | null;
  leaving?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const percent = percentText(progress ?? 0);
  const value = Number.parseInt(percent, 10);
  return (
    <div
      ref={ref}
      data-out={leaving || undefined}
      className="m-fade fixed inset-0 z-(--z-gate) grid place-items-center bg-surface text-on-surface"
    >
      <div className="flex w-80 flex-col gap-3" aria-live="polite">
        <p className="flex justify-between gap-4 text-title-medium">
          <span id="first-sync">{C.firstSync}</span>
          <span className="tabular-nums">{percent}</span>
        </p>
        <div
          role="progressbar"
          aria-labelledby="first-sync"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          className="h-1 overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-primary motion-safe:transition-[translate] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default"
            style={{ translate: `${value - 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
