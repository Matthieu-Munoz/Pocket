"use client";

import { type PointerEvent, type RefObject, useRef } from "react";
import { reducedMotion, settled } from "@/ui/system/web-motion";

/** Let go past this share of the sheet's height, it closes. */
const CLOSES_AT = 0.25;
/** Or sooner, thrown down at this speed (px/ms). */
const THROWN_AT = 0.5;

/** Whether a sheet of `height`, let go `dy` down at `speed` (px/ms), closes. */
export function dragCloses(dy: number, height: number, speed: number) {
  return dy > 0 && (dy > height * CLOSES_AT || speed > THROWN_AT);
}

/**
 * A bottom sheet dragged down by its handle or its title closes
 * (`controls.sheet.dismiss-a-sheet-via-back-scrim-or-drag`): it follows the
 * finger, then leaves from there, or goes back up, by the sheet's own CSS
 * transitions. Under reduced motion it still follows, and fades where it is.
 */
export function useDragDown(ref: RefObject<HTMLDialogElement | null>) {
  const from = useRef<{ id: number; y: number } | null>(null);
  const last = useRef({ y: 0, at: 0, speed: 0 });
  const free = () => {
    ref.current?.style.removeProperty("translate");
    ref.current?.style.removeProperty("transition");
  };
  const end = (event: PointerEvent, cancelled: boolean) => {
    const start = from.current;
    const dialog = ref.current;
    if (!start || start.id !== event.pointerId || !dialog) return;
    from.current = null;
    const dy = event.clientY - start.y;
    // Held still before letting go: not thrown.
    const speed =
      event.timeStamp - last.current.at > 100 ? 0 : last.current.speed;
    if (cancelled || !dragCloses(dy, dialog.offsetHeight, speed)) {
      free();
      return;
    }
    if (reducedMotion()) {
      dialog.style.removeProperty("transition");
      dialog.close();
      void settled(dialog).then(free);
      return;
    }
    free();
    dialog.close();
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || (event.target as Element).closest("button"))
        return;
      from.current = { id: event.pointerId, y: event.clientY };
      last.current = { y: event.clientY, at: event.timeStamp, speed: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = from.current;
      const dialog = ref.current;
      if (!start || start.id !== event.pointerId || !dialog) return;
      const { y, at } = last.current;
      const spent = event.timeStamp - at;
      if (spent > 0)
        last.current = {
          y: event.clientY,
          at: event.timeStamp,
          speed: (event.clientY - y) / spent,
        };
      dialog.style.transition = "none";
      dialog.style.translate = `0 ${Math.max(0, event.clientY - start.y)}px`;
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => end(event, false),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => end(event, true),
  };
}
