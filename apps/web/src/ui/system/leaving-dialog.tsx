"use client";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { webSpring } from "./web-motion";

const MODAL = "dialog.pocket-dialog";
/** What a copy must not keep: it would take the page's name, id or focus. */
const OWN = ["id", "name", "autofocus", "aria-labelledby"];

/** Leaves a picture of `dialog` in its place, fading out on the exit. */
function leaveCopy(dialog: HTMLElement) {
  const { opacity } = getComputedStyle(dialog);
  const box = dialog.getBoundingClientRect();
  // Closed and faded already: it had its exit.
  if (!box.width || opacity === "0") return;
  const copy = dialog.cloneNode(true) as HTMLElement;
  const from = dialog.querySelectorAll<HTMLElement>("*");
  copy.querySelectorAll<HTMLElement>("*").forEach((el, i) => {
    const was = from[i];
    for (const name of OWN) el.removeAttribute(name);
    if (was && "value" in was && "value" in el) el.value = was.value;
    if (was?.scrollTop) el.dataset.top = String(was.scrollTop);
  });
  for (const name of OWN) copy.removeAttribute(name);
  copy.setAttribute("open", "");
  const layer = document.createElement("div");
  layer.inert = true;
  layer.ariaHidden = "true";
  layer.className = cx("fixed inset-0 z-(--z-dialog)");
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
    .animate([{ opacity }, { opacity: 0 }], webSpring("exit"))
    .finished.then(done, done);
}

/**
 * Around a modal whose route goes with it (Add): the URL changes and React
 * takes the dialog away at once, so its exit (06-motion § Containers) plays
 * on a copy, inert and unread. A dialog that already closed leaves none.
 */
export function LeavingDialog({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    // Runs before the dialog's own cleanup closes it, and before it goes.
    return () => {
      const dialog = el?.querySelector<HTMLElement>(MODAL);
      if (dialog) leaveCopy(dialog);
    };
  }, []);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
