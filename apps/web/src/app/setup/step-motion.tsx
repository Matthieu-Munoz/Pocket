"use client";
// Premiers pas, step to step (06-motion § Transitions between screens,
// § Other changes, _Setup progress_): the first step shown arrives; the next
// ones come in from the side they lie on, and the highlighter moves from the
// step that was on screen to the one that is. Each step is a page of its own
// that Next keeps mounted and hidden, so the move is read at each show.
import { useLayoutEffect, useRef } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import {
  cameBack,
  replayArrival,
  sharedAxis,
} from "@/ui/system/screen-arrival-logic";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";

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
 * The highlighter's move in `progress` (SetupProgress, at rest on `to`): the
 * lit segment comes from where it was, the one it leaves takes its colour
 * back, the label fades in. Reduced motion: both change colour in place.
 */
function moveMark(
  progress: HTMLElement | null,
  from: number,
  to: number,
): Animation[] {
  const [label, track] = progress?.firstElementChild?.children ?? [];
  const mark = track?.children[to];
  const left = track?.children[from];
  if (!label || !mark || !left) return [];
  const fade = webSpring("effects-default");
  const away =
    left.getBoundingClientRect().left - mark.getBoundingClientRect().left;
  return [
    label.animate([{ opacity: 0 }, {}], fade),
    // A skipped step is drawn, not filled.
    left.animate(
      [
        left instanceof SVGElement
          ? { opacity: 0 }
          : { backgroundColor: "var(--color-highlight)" },
        {},
      ],
      fade,
    ),
    reducedMotion()
      ? mark.animate(
          [
            {
              backgroundColor:
                to > from
                  ? "var(--color-surface-container-high)"
                  : "var(--color-primary)",
            },
            {},
          ],
          fade,
        )
      : mark.animate(
          [
            { translate: `${away}px`, zIndex: 1 },
            { translate: "0px", zIndex: 1 },
          ],
          webSpring("spatial-default"),
        ),
  ];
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
    const marks = moveMark(progress.current, from, step);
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
