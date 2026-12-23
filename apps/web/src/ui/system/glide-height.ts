import { reducedMotion, webSpring } from "./web-motion";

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
