"use client";

import {
  TOUR_COPY as C,
  formatMoney,
  TOUR_LINES,
  TOUR_STROKE,
  type TourLine,
  type TourLineKey,
} from "@pocket/shared";
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { groupVars, iconOf, percent } from "@/ui/objects/look";
import { Spoken } from "@/ui/objects/spoken";
import { Icon } from "@/ui/system/icon";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";
import { strokeAt } from "./tour-logic";

/** A finger that moved less than this across the line hasn't started drawing. */
const SLOP = 6;

/** A line's colour under the finger, 0 to 1. */
export type Stroke = { line: TourLineKey; ratio: number };

/**
 * Gesture 2 (`setup.tour.colour-a-planned-line`): four planned lines to
 * colour in, across or with a tap.
 */
export function PlanLines({
  planned,
  onStroke,
  onPlan,
}: {
  planned: readonly TourLineKey[];
  /** The figure goes down with the finger; null, it is let go. */
  onStroke: (stroke: Stroke | null) => void;
  onPlan: (line: TourLineKey, keys: boolean) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // From one gesture to the next: they arrive under the pocket.
  useLayoutEffect(() => {
    if (!list.current || reducedMotion()) return;
    for (const line of list.current.children)
      line.animate(
        [{ opacity: 0, transform: "translateY(0.5rem)" }, {}],
        webSpring("standard-spatial-default"),
      );
  }, []);
  return (
    <div ref={list} className="tour-below">
      {TOUR_LINES.map((line) => (
        <PlanLine
          key={line.key}
          line={line}
          full={planned.includes(line.key)}
          onStroke={onStroke}
          onPlan={onPlan}
        />
      ))}
    </div>
  );
}

function PlanLine({
  line,
  full,
  onStroke,
  onPlan,
}: {
  line: TourLine;
  full: boolean;
  onStroke: (stroke: Stroke | null) => void;
  onPlan: (line: TourLineKey, keys: boolean) => void;
}) {
  const [held, setHeld] = useState<number | null>(null);
  const drag = useRef<{ id: number; from: number; ratio: number } | null>(null);
  const moved = useRef(false);
  /** The drag's end: how far it had gone, null when there was none. */
  const release = (event: PointerEvent) => {
    const at = drag.current;
    if (at?.id !== event.pointerId) return null;
    drag.current = null;
    setHeld(null);
    onStroke(null);
    return at.ratio;
  };
  return (
    <button
      type="button"
      data-line={line.key}
      data-todo={full ? undefined : ""}
      data-track={full || undefined}
      aria-disabled={full || undefined}
      className="obj-bar tour-line"
      style={groupVars(line.color)}
      onPointerDown={(event) => {
        if (event.button !== 0 || full || drag.current) return;
        moved.current = false;
        drag.current = { id: event.pointerId, from: event.clientX, ratio: 0 };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const at = drag.current;
        if (at?.id !== event.pointerId) return;
        if (!moved.current && Math.abs(event.clientX - at.from) < SLOP) return;
        moved.current = true;
        at.ratio = strokeAt(
          event.clientX,
          event.currentTarget.getBoundingClientRect(),
        );
        setHeld(at.ratio);
        onStroke({ line: line.key, ratio: at.ratio });
      }}
      onPointerUp={(event) => {
        const ratio = release(event);
        if (ratio !== null && moved.current && ratio > TOUR_STROKE)
          onPlan(line.key, false);
      }}
      onPointerCancel={release}
      onClick={(event) => {
        if (full) return;
        if (!moved.current || event.detail === 0)
          onPlan(line.key, event.detail === 0);
      }}
    >
      <Spoken name={full ? C.planned(line) : C.planLine(line)}>
        <span
          className="tour-marker"
          data-held={held !== null || undefined}
          data-full={full || undefined}
          style={{ inlineSize: full ? "100%" : percent(held ?? 0) }}
        />
        <Icon name={iconOf(line.icon)} className="[--icon-size:1.375rem]!" />
        <span className="tour-line-name">{line.name}</span>
        <span className="tour-line-end">{formatMoney(line.planned)}</span>
      </Spoken>
    </button>
  );
}
