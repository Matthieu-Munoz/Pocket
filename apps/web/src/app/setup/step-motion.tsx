"use client";
// Premiers pas, step to step (06-motion § Transitions between screens,
// § Other changes, _Setup progress_): the first step shown arrives; the next
// ones come in from the side they lie on, and the highlighter moves from the
// step that was on screen to the one that is. Each step is a page of its own
// that Next keeps mounted and hidden, so the move is read at each show.
import { useLayoutEffect, useRef } from "react";
import { moveSetupMark } from "@/ui/plan/setup-progress";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { cameBack, replayArrival } from "@/ui/system/screen-arrival-logic";
import { sharedAxis } from "@/ui/system/shared-axis";

/** The step on screen last (its place, from 0) for as long as setup is. */
let last: number | null = null;

/** In setup's layout: setup left and opened again arrives again. */
export function SetupVisit() {
  useLayoutEffect(
    () => () => {
      last = null;
    },
    [],
  );
  return null;
}

/**
 * The refs of a step's page, of its progress and of what slides under it.
 * `showing`: the step is drawn, not its skeleton. The browser's Back and
 * Forward play nothing; _Retour_ is a link, and slides back.
 */
export function useStepMotion(step: number, showing: boolean) {
  const page = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = page.current;
    const under = body.current;
    if (!showing || !el || !under) return;
    const from = last;
    last = step;
    if (from === step || cameBack()) return;
    if (from === null) {
      replayArrival(
        el,
        (row) =>
          (row as unknown) === under ||
          getComputedStyle(row as unknown as Element).display === "contents",
      );
      // Left while it arrives, it would arrive again with the next slide.
      return () => {
        for (const row of el.querySelectorAll(".pocket-arrive"))
          row.classList.remove("pocket-arrive");
      };
    }
    // Steps count from 1 there.
    const marks = moveSetupMark(
      progress.current?.firstElementChild,
      from + 1,
      step + 1,
      { done: "var(--color-ink)", next: "var(--color-divider)" },
    );
    const stop = sharedAxis(under, step > from ? 1 : -1);
    return () => {
      stop();
      for (const mark of marks) mark.cancel();
    };
  }, [step, showing]);
  return { page, progress, body };
}

/**
 * Whether what `value` last changed to was the person's own doing: a line
 * that comes and goes in the flow opens its height then; after a sync it
 * only fades (M4).
 */
export function useOwnFlip(value: unknown): boolean {
  const flip = useRef({ value, own: false });
  if (flip.current.value !== value)
    flip.current = { value, own: ownChangeNow() };
  return flip.current.own;
}
