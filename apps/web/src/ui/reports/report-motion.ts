import { useLayoutEffect, useRef } from "react";
import { clockValue } from "@/ui/system/motion-clock";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { webSpring } from "@/ui/system/web-motion";
import type { ReportsPage } from "./reports-view";

type Selection = Pick<ReportsPage, "month" | "groupsMonth" | "range">;

export function reportChange(
  before: Selection | null,
  page: Selection,
  history: boolean,
) {
  if (history) return "quiet";
  if (!before) return "enter";
  if (page.range !== before.range) return "range";
  if (page.month === before.month || page.groupsMonth === before.groupsMonth)
    return "quiet";
  return page.groupsMonth > before.groupsMonth ? "next" : "previous";
}

/** Percentages come straight from the plotted bars. The node stays keyed by
 * month/series or group even when the groups change order. */
const axes = [
  "width",
  "height",
  "insetInlineStart",
  "insetInlineEnd",
  "maxWidth",
] as const;
type Bar = Pick<CSSStyleDeclaration, (typeof axes)[number]>;
function geometry(style: CSSStyleDeclaration): Bar {
  return Object.fromEntries(axes.map((axis) => [axis, style[axis]])) as Bar;
}

/** Only animate a bar's measured dimensions. Keep the unanimated axes
 * (including the plan tick's thickness) under layout control. */
function frame(target: Bar, from?: Bar): Keyframe {
  const values: Keyframe = {};
  for (const axis of axes) {
    if (!target[axis]) continue;
    const baseline =
      axis === "insetInlineEnd"
        ? "100%"
        : axis === "insetInlineStart" || axis === "maxWidth"
          ? target[axis]
          : "0%";
    values[axis] = from?.[axis] || baseline;
  }
  return values;
}

export function useReportMotion(page: ReportsPage | null) {
  const root = useRef<HTMLDivElement>(null);
  const selection = useRef<Selection | null>(null);
  const targets = useRef(new Map<HTMLElement, Bar>());
  const running = useRef(new Map<HTMLElement, Animation>());

  useLayoutEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      for (const play of running.current.values()) play.cancel();
      running.current.clear();
    };
    preference.addEventListener("change", stop);
    return () => {
      preference.removeEventListener("change", stop);
      stop();
      targets.current.clear();
      selection.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const host = root.current;
    const plays = running.current;
    if (!host || !page) {
      for (const play of plays.values()) play.cancel();
      plays.clear();
      targets.current.clear();
      return;
    }
    const change = reportChange(selection.current, page, cameBack());
    selection.current = page;
    const move =
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      change !== "quiet";
    const next = new Map<HTMLElement, Bar>();
    const updates: {
      node: HTMLElement;
      from?: Bar;
      to: Bar;
      visible: boolean;
    }[] = [];
    // Sample all painted dimensions before cancelling or starting any
    // animation. Interleaving reads and writes forces layout for every bar.
    for (const node of host.querySelectorAll<HTMLElement>("[data-bar]")) {
      const to = geometry(node.style);
      next.set(node, to);
      const old = targets.current.get(node);
      if (old && axes.every((axis) => old[axis] === to[axis])) continue;
      const visible = move && !!node.getClientRects().length;
      const from =
        visible && plays.get(node)?.playState === "running"
          ? geometry(getComputedStyle(node))
          : old;
      updates.push({ node, from, to, visible });
    }
    targets.current = next;
    const label = host.querySelector<HTMLElement>("[data-report-label]");
    const slide = move && (change === "next" || change === "previous");
    const start =
      slide && label && plays.get(label)?.playState === "running"
        ? getComputedStyle(label).translate
        : change === "previous"
          ? "calc(-1 * var(--offset-shared-axis))"
          : "var(--offset-shared-axis)";
    for (const [node, play] of plays) {
      if (!host.contains(node) || (node === label && (slide || !move))) {
        play.cancel();
        plays.delete(node);
      }
    }
    const track = (node: HTMLElement, play: Animation) => {
      plays.set(node, play);
      play.onfinish = () => {
        if (plays.get(node) === play) plays.delete(node);
      };
    };
    const { duration, easing } = webSpring("standard-spatial-default");
    const last = clockValue("--stagger-cap") - 1;
    const step = change === "enter" ? clockValue("--stagger-list") : 0;
    for (const { node, from, to, visible } of updates) {
      plays.get(node)?.cancel();
      plays.delete(node);
      // Static plan marks appear at their value. Only real amounts grow.
      if (!visible || (!from && node.dataset.bar === "")) continue;
      const delay = Math.min(Number(node.dataset.bar), last) * step;
      track(
        node,
        node.animate([frame(to, from), frame(to, to)], {
          duration,
          easing,
          delay,
          fill: "backwards",
        }),
      );
    }
    if (slide && label) {
      track(
        label,
        label.animate(
          [{ translate: start }, { translate: "none" }],
          webSpring("spatial-default"),
        ),
      );
    }
  }, [page]);
  return root;
}
