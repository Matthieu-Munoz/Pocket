import { clockValue } from "./motion-clock";
import { cameBack } from "./screen-arrival-logic";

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

const preference = () => matchMedia("(prefers-reduced-motion: reduce)");
/** Whether the person asked for less movement: fade, don't move. */
export const reducedMotion = () => preference().matches;

/** Once everything that runs on `el` has ended; at once when nothing does. */
export const settled = (el: Element): Promise<unknown> =>
  Promise.allSettled(el.getAnimations().map((a) => a.finished));

const slides = new WeakMap<Element, () => void>();

/**
 * The shared axis (06-motion § Transitions between screens): `el`'s new
 * content comes in `offset-shared-axis` from the side it lies on and fades
 * in. `from` 1: the end (a later month, a detail); -1: the start (an earlier
 * month, back to the list); 0: in place, a fade (the wide pane). Reduced
 * motion keeps the fade. Browser back and forward play nothing: `back` is
 * for a change the history knows nothing of. The returned function stops it
 * (on unmount); a newer call replaces it from the opacity it had reached.
 */
export function sharedAxis(
  el: HTMLElement,
  from: 1 | -1 | 0,
  back = cameBack(),
): () => void {
  const opacity = slides.has(el) ? getComputedStyle(el).opacity : 0;
  slides.get(el)?.();
  if (back) return () => {};
  const plays = [
    el.animate([{ opacity }, {}], webSpring("effects-default")),
    ...(from && !reducedMotion()
      ? [
          el.animate(
            [
              { translate: `calc(${from} * var(--offset-shared-axis))` },
              { translate: "0px" },
            ],
            webSpring("spatial-default"),
          ),
        ]
      : []),
  ];
  const media = preference();
  const stop = () => {
    for (const play of plays) play.cancel();
    media.removeEventListener("change", stop);
    if (slides.get(el) === stop) slides.delete(el);
  };
  slides.set(el, stop);
  media.addEventListener("change", stop);
  settled(el).then(() => slides.get(el) === stop && stop());
  return stop;
}
