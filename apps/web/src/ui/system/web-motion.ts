import { clockValue } from "./motion-clock";

// Use the browser's generated tokens without shipping a second copy of
// the curves in route JS. Scheme changes leave the timings unchanged.
const values: Record<string, string> = {};
function token(key: string) {
  values[key] ||= getComputedStyle(document.documentElement)
    .getPropertyValue(key)
    .trim();
  return values[key];
}

type Speed = "fast" | "default" | "slow";
export type WebSpring =
  | `spatial-${Speed}`
  | `effects-${Speed}`
  | `standard-spatial-${Speed}`
  | "exit";

/**
 * A token's timing for `element.animate`. `budget` names another length for
 * the same curve (`--budget-slip-fall`).
 */
export function webSpring(name: WebSpring, budget?: `--${string}`) {
  const easing = token(`--easing-${name}`);
  return {
    duration: clockValue(budget ?? `--duration-${name}`),
    easing: CSS.supports("animation-timing-function", easing)
      ? easing
      : token(`--easing-${name}-fallback`) || "linear",
  };
}

export const preference = () => matchMedia("(prefers-reduced-motion: reduce)");
/** Whether the person asked for less movement: fade, don't move. */
export const reducedMotion = () => preference().matches;

/**
 * `el`, drawn anew, fades in over `old`, a copy of what it was, which leaves:
 * a change the person didn't cause, or a drawing that can't travel.
 */
export function swapFade(el: Element, old: Element): Animation[] {
  const time = webSpring("effects-default");
  old.setAttribute("data-row-out", "");
  el.before(old);
  const out = old.animate([{}, { opacity: 0 }], { ...time, fill: "forwards" });
  out.onfinish = () => old.remove();
  return [el.animate([{ opacity: 0 }, {}], time), out];
}

/**
 * `el`'s own height from `from` px to what it is now (M4); nothing under
 * reduced motion.
 */
export function glideHeight(el: HTMLElement, from: number, clip = false) {
  const to = el.offsetHeight;
  if (Math.abs(to - from) < 1 || reducedMotion()) return;
  const overflow = clip ? "clip" : "visible";
  return el.animate(
    [
      { height: `${from}px`, overflow },
      { height: `${to}px`, overflow },
    ],
    webSpring("standard-spatial-default"),
  );
}

/** Once everything that runs on `el` has ended; at once when nothing does. */
export const settled = (el: Element): Promise<unknown> =>
  Promise.allSettled(el.getAnimations().map((a) => a.finished));
