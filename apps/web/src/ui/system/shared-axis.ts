// Not beside the screens' arrival: every page loads that, few load this.
import { cameBack } from "./screen-arrival-logic";
import { preference, reducedMotion, settled, webSpring } from "./web-motion";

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
