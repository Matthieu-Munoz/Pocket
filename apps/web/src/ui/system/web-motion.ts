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

/** How long an end may be late before `settled` goes on without it, ms. */
const LATE_MS = 1000;

/**
 * Once everything that runs on `el` has ended; at once when nothing does, or
 * when it is out of sight. A browser doesn't say that a transition in a
 * closed `<details>` has ended, nor anything in a tab behind, until they are
 * seen again: what hides midway is waited for by the clock.
 */
export const settled = (el: Element): Promise<unknown> => {
  const running = el.getAnimations();
  if (running.length === 0) return Promise.resolve();
  if (el.checkVisibility?.() === false) for (const a of running) a.finish();
  const left = running.map(
    (a) =>
      Number(a.effect?.getComputedTiming().endTime ?? 0) -
      Number(a.currentTime ?? 0),
  );
  return Promise.race([
    Promise.allSettled(running.map((a) => a.finished)),
    new Promise((late) => setTimeout(late, Math.max(...left) + LATE_MS)),
  ]);
};
