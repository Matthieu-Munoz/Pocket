"use client";
import { useLayoutEffect, useRef } from "react";
import { reducedMotion, webSpring } from "./web-motion";

/**
 * The selected fill that travels (06-motion § Touch reactions, Selected
 * indicator and segment): the dock's pill, a segment's tint. The ref goes on
 * an empty `m-marker` layer, the first child of a positioned row. Only this
 * layer moves: the buttons, their focus rings and their hit areas are in the
 * new layout from the first frame. While it moves the row has `data-moving`:
 * the layer shows and the `marked` item's own fill steps aside. A clip moves,
 * not a box, so the ends keep the row's own corners. Pressed again midway, it
 * turns back from where it is. Reduced motion: it stays out, and the items'
 * own fills cross-fade in CSS.
 *
 * `round`: the fill is a pill of its own, else it follows the row's ends.
 */
export function useSlidingMarker<T extends HTMLElement>(
  active: string | null | undefined,
  marked: string,
  round = false,
) {
  const ref = useRef<T>(null);
  const running = useRef<Animation | null>(null);
  const was = useRef({ active, at: "" });
  useLayoutEffect(() => {
    const mark = ref.current;
    const row = mark?.parentElement;
    if (!mark || !row) return;
    const item = row.querySelector(marked);
    const place = () => {
      const to = item?.getBoundingClientRect();
      const base = mark.getBoundingClientRect();
      if (!to?.width || !base.width) return "";
      const edges = [
        to.top - base.top,
        base.right - to.right,
        base.bottom - to.bottom,
        to.left - base.left,
      ];
      return `inset(${edges.map((n) => `${n}px`).join(" ")} round ${round ? to.height / 2 : 0}px)`;
    };
    const stop = () => {
      running.current?.cancel();
      running.current = null;
      row.removeAttribute("data-moving");
    };
    // Read before cancelling, so another press can reverse midway.
    const from = running.current
      ? getComputedStyle(mark).clipPath
      : was.current.at;
    const at = place();
    const moved = was.current.active !== active;
    was.current = { active, at };
    if (moved) {
      stop();
      row.setAttribute("data-changed", "");
      if (at && !reducedMotion()) {
        row.setAttribute("data-moving", "");
        const play = mark.animate(
          from
            ? [{ clipPath: from }, { clipPath: at }]
            : [
                { clipPath: at, opacity: 0 },
                { clipPath: at, opacity: 1 },
              ],
          webSpring(from ? "spatial-fast" : "effects-default"),
        );
        running.current = play;
        play.onfinish = () => {
          if (running.current === play) stop();
        };
      }
    }
    // Another width: it is where the item is, at once.
    const observer = new ResizeObserver(() => {
      const now = place();
      if (now === was.current.at) return;
      stop();
      was.current.at = now;
    });
    observer.observe(row);
    if (item) observer.observe(item);
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    preference.addEventListener("change", stop);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", stop);
    };
  }, [active, marked, round]);
  useLayoutEffect(
    () => () => {
      running.current?.cancel();
    },
    [],
  );
  return ref;
}
