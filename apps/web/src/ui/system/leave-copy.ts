import { webSpring } from "./web-motion";

/** What a copy must not keep: it would take the page's name, id or focus. */
const OWN = ["id", "name", "autofocus", "aria-labelledby"];

/**
 * For a modal whose route goes with it (Add): the URL changes and React takes
 * the dialog away at once, so its exit (06-motion § Containers) plays on a
 * picture of it, inert and unread, as it was painted: nothing in it arrives
 * again. Called from a layout cleanup, before the dialog's own closes it. One
 * already leaving ends when its own exit would have; one that has left makes
 * no picture.
 */
export function leaveCopy(dialog: HTMLDialogElement) {
  const { opacity } = getComputedStyle(dialog);
  const box = dialog.getBoundingClientRect();
  // Closed and faded already: it had its exit.
  if (!box.width || opacity === "0") return;
  const moving = new Set<Element | null>();
  const exit = webSpring("exit");
  let duration = exit.duration * Number(opacity);
  for (const { effect, currentTime } of dialog.getAnimations({
    subtree: true,
  })) {
    if (!(effect instanceof KeyframeEffect) || effect.pseudoElement) continue;
    moving.add(effect.target);
    if (effect.target === dialog && !dialog.open)
      duration = Math.min(
        duration,
        Number(effect.getComputedTiming().endTime) - Number(currentTime),
      );
  }
  const copy = dialog.cloneNode(true) as HTMLElement;
  const from = dialog.querySelectorAll<HTMLElement>("*");
  copy.querySelectorAll<HTMLElement>("*").forEach((el, i) => {
    const was = from[i];
    for (const name of OWN) el.removeAttribute(name);
    if (was && "value" in was && "value" in el) el.value = was.value;
    if (was && moving.has(was)) {
      const { opacity, translate, scale } = getComputedStyle(was);
      Object.assign(el.style, { opacity, translate, scale });
    }
    el.style.animation = el.style.transition = "none";
    if (was?.scrollTop) el.dataset.top = String(was.scrollTop);
  });
  for (const name of OWN) copy.removeAttribute(name);
  copy.setAttribute("open", "");
  const layer = document.createElement("div");
  layer.inert = true;
  layer.ariaHidden = "true";
  layer.className = "fixed inset-0 z-(--z-dialog)";
  const scrim = document.createElement("div");
  scrim.style.cssText = `position:absolute;inset:0;background:${
    getComputedStyle(dialog, "::backdrop").backgroundColor
  }`;
  copy.style.cssText += `;position:absolute;inset:auto;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;margin:0;max-width:none;max-height:none;opacity:1;transition:none`;
  layer.append(scrim, copy);
  document.body.append(layer);
  for (const el of layer.querySelectorAll<HTMLElement>("[data-top]"))
    el.scrollTop = Number(el.dataset.top);
  copy.scrollTop = dialog.scrollTop;
  const done = () => layer.remove();
  layer
    .animate([{ opacity }, { opacity: 0 }], { ...exit, duration })
    .finished.then(done, done);
}
