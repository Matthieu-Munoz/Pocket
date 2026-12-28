"use client";

import {
  TOUR_COPY as C,
  formatMoney,
  TOUR_DROP,
  TOUR_PAY,
} from "@pocket/shared";
import { type PointerEvent, useRef } from "react";
import { Spoken } from "@/ui/objects/spoken";
import { Icon } from "@/ui/system/icon";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";

/** A press that moved less than this is a tap. */
const SLOP = 5;
/** How far the finger takes the slip, in px: up a little, down to its edge. */
const REACH = { up: -6, down: 150 };
/** Behind the pocket's edge, out of sight. */
const INSIDE = "translateY(11rem)";

const place = (y: number) => `translateY(${y}px)`;

/**
 * Gesture 1 (`setup.tour.put-the-pay-in-the-pocket`): the pay's slip follows
 * the finger; let go past `TOUR_DROP`, tapped or pressed from the keyboard,
 * it goes in. Before that, or taken by the browser, it goes back up.
 */
export function PaySlip({
  onPaid,
}: {
  /** `keys`: no pointer did it, so the focus goes on with it. */
  onPaid: (keys: boolean) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; from: number; y: number } | null>(null);
  const moved = useRef(false);
  const gone = useRef(false);

  const goIn = (y: number, keys: boolean) => {
    const el = ref.current;
    if (!el || gone.current) return;
    gone.current = true;
    if (reducedMotion()) return onPaid(keys);
    el.animate([{ transform: place(y) }, { transform: INSIDE }], {
      ...webSpring("exit", "--duration-standard-spatial-default"),
      fill: "forwards",
    }).finished.then(
      () => onPaid(keys),
      // The gesture was left meanwhile.
      () => {},
    );
  };
  const goBack = (y: number) => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = "";
    if (reducedMotion()) return;
    el.animate(
      [{ transform: place(y) }, { transform: "none" }],
      webSpring("standard-spatial-default", "--duration-spatial-fast"),
    );
  };
  /** The drag's end, where it was. */
  const release = (event: PointerEvent) => {
    const at = drag.current;
    if (at?.id !== event.pointerId) return null;
    drag.current = null;
    return at.y;
  };
  return (
    <button
      ref={ref}
      type="button"
      className="tour-pay"
      onPointerDown={(event) => {
        if (event.button !== 0 || gone.current || drag.current) return;
        moved.current = false;
        drag.current = { id: event.pointerId, from: event.clientY, y: 0 };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const at = drag.current;
        if (at?.id !== event.pointerId) return;
        at.y = Math.max(
          REACH.up,
          Math.min(REACH.down, event.clientY - at.from),
        );
        if (Math.abs(at.y) > SLOP) moved.current = true;
        event.currentTarget.style.transform = place(at.y);
      }}
      onPointerUp={(event) => {
        const y = release(event);
        if (y === null || !moved.current) return;
        if (y > TOUR_DROP) goIn(y, false);
        else goBack(y);
      }}
      onPointerCancel={(event) => {
        const y = release(event);
        if (y !== null) goBack(y);
      }}
      onClick={(event) => {
        if (!moved.current || event.detail === 0) goIn(0, event.detail === 0);
      }}
    >
      <Spoken name={C.paySpoken}>
        <Icon name="payments" />
        <span>
          <span className="tour-pay-name">{C.payName}</span>
          <span className="tour-pay-day">{C.payDay}</span>
        </span>
        <span className="tour-pay-amount">{formatMoney(TOUR_PAY)}</span>
      </Spoken>
    </button>
  );
}
