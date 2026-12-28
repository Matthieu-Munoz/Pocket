"use client";

import {
  TOUR_COPY as C,
  formatMoney,
  TOUR_GOAL,
  TOUR_LAST_MONTH,
  TOUR_LINES,
  TOUR_MONTHS,
  tourMonthText,
  tourSaved,
} from "@pocket/shared";
import { useRef } from "react";
import { groupVars } from "@/ui/objects/look";
import { Icon } from "@/ui/system/icon";
import { monthAt } from "./tour-logic";

const KEYS: Record<string, number> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
};

/**
 * Gesture 5, in the pocket: what the trip's pocket holds, month after month,
 * under a finger or the arrow keys. The slider says each month itself.
 */
export function TourMonths({
  month,
  onMonth,
}: {
  month: number;
  onMonth: (index: number) => void;
}) {
  const finger = useRef<number | null>(null);
  const saved = formatMoney(tourSaved(month)).split("\u00a0€")[0];
  const lift = () => {
    finger.current = null;
  };
  return (
    <>
      <p aria-hidden className="tour-saved" data-tour-figure="">
        {saved}
        <small>{"\u00a0€"}</small>
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label={C.months}
        aria-valuemin={0}
        aria-valuemax={TOUR_LAST_MONTH}
        aria-valuenow={month}
        aria-valuetext={tourMonthText(month).spoken}
        className="tour-months"
        onPointerDown={(event) => {
          if (event.button !== 0 || finger.current !== null) return;
          finger.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          onMonth(
            monthAt(event.clientX, event.currentTarget.getBoundingClientRect()),
          );
        }}
        onPointerMove={(event) => {
          if (finger.current !== event.pointerId) return;
          onMonth(
            monthAt(event.clientX, event.currentTarget.getBoundingClientRect()),
          );
        }}
        onPointerUp={lift}
        onPointerCancel={lift}
        onKeyDown={(event) => {
          if (event.altKey || event.metaKey || event.ctrlKey) return;
          const step = KEYS[event.key];
          if (event.key === "Home") onMonth(0);
          else if (event.key === "End") onMonth(TOUR_LAST_MONTH);
          else if (step) onMonth(month + step);
          else return;
          event.preventDefault();
        }}
      >
        {TOUR_MONTHS.map(({ short }, i) => (
          <span
            key={short}
            aria-hidden
            data-in={i <= month || undefined}
            data-now={i === month || undefined}
            className="tour-month"
          >
            <i style={{ blockSize: `${(14 + 12 * i) / 16}rem` }} />
            {short}
          </span>
        ))}
      </div>
    </>
  );
}

const TRIP = TOUR_LINES.find((line) => line.key === "voyage");

/** Under the pocket: the trip's own pocket, filling up. */
export function TourGoal({ month }: { month: number }) {
  return (
    <div className="tour-below">
      <div className="tour-goal">
        <span
          aria-hidden
          className="tour-goal-pocket"
          style={TRIP && groupVars(TRIP.color)}
        >
          <i style={{ transform: `scaleY(${tourSaved(month) / TOUR_GOAL})` }} />
          <Icon name="flight" />
        </span>
        <p>
          <span className="tour-goal-name">{C.goalName}</span>
          <span className="tour-goal-saved">{tourMonthText(month).goal}</span>
        </p>
      </div>
    </div>
  );
}
