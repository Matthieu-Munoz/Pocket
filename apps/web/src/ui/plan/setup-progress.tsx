"use client";
import { useLayoutEffect, useRef } from "react";
import { cx } from "@/ui/system/cx";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";

/**
 * The highlighter's move in `progress` (a SetupProgress's element, at rest on
 * step `to`): the lit segment comes from step `from`, the one it leaves takes
 * its colour back, the label fades in. Reduced motion: both change colour in
 * place. SetupProgress plays it when its `current` changes; Premiers pas,
 * where each step is a page of its own, calls it with the step it left and
 * its own segments' colours at rest (`rest`).
 */
export function moveSetupMark(
  progress: Element | null | undefined,
  from: number,
  to: number,
  rest = {
    done: "var(--color-primary)",
    next: "var(--color-surface-container-high)",
  },
): Animation[] {
  const [label, track] = progress?.children ?? [];
  const mark = track?.children[to - 1];
  const left = track?.children[from - 1];
  if (!label || !mark || !left || from === to) return [];
  const fade = webSpring("effects-default");
  const away =
    left.getBoundingClientRect().left - mark.getBoundingClientRect().left;
  const was = to > from ? rest.next : rest.done;
  const lit = { zIndex: 1, backgroundColor: "var(--color-highlight)" };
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
      ? mark.animate([{ backgroundColor: was }, {}], fade)
      : mark.animate(
          [
            // Lit all the way: its own fill cross-fades in CSS.
            { translate: `${away}px`, ...lit },
            { translate: "0px", ...lit },
          ],
          webSpring("spatial-default"),
        ),
  ];
}

/**
 * Where the owner is in _Premiers pas_ (pocket-components § Setup progress):
 * the label above equal segments; done ones in ink, the current one on the
 * highlighter, skipped ones (_Passer_) a well with a dashed pencil outline
 * (they can still be done later), the rest to come. Not a focus stop: the
 * step title carries it.
 */
export function SetupProgress({
  current,
  total,
  skipped = [],
  className,
}: {
  /** 1-based. */
  current: number;
  total: number;
  /** 1-based steps passed with _Passer_. */
  skipped?: readonly number[];
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef(current);
  // Back on screen (a page Next kept): at rest.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows
  useLayoutEffect(() => {
    shown.current = current;
  }, []);
  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = current;
    const plays = moveSetupMark(root.current, from, current);
    return () => {
      for (const play of plays) play.cancel();
    };
  }, [current]);
  return (
    <div
      ref={root}
      aria-hidden
      className={cx("flex flex-col gap-2", className)}
    >
      <p className="text-label-medium text-on-surface-variant">
        Étape {current} sur {total}
      </p>
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => {
          const step = i + 1;
          if (step !== current && skipped.includes(step)) {
            return <SkippedSegment key={step} />;
          }
          return (
            <span
              key={step}
              className={cx(
                "h-1.5 flex-1 rounded-full transition-colors duration-(--duration-effects-default) ease-effects-default",
                step === current
                  ? "bg-highlight"
                  : step < current
                    ? "bg-primary"
                    : "bg-surface-container-high",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * A skipped step: the well with the planned outline, pencil line 1.5px in
 * dash 4, gap 3 (05-shape-elevation § Planned outline), which a CSS dashed
 * border can't draw.
 */
function SkippedSegment() {
  return (
    <svg
      aria-hidden
      data-skipped
      className="h-1.5 flex-1 overflow-visible"
      preserveAspectRatio="none"
    >
      <rect
        x="0.75"
        y="0.75"
        rx="2.25"
        style={{
          width: "calc(100% - var(--spacing-stroke-object))",
          height: "calc(100% - var(--spacing-stroke-object))",
        }}
        className="fill-surface-container-high stroke-pencil-line"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
    </svg>
  );
}
