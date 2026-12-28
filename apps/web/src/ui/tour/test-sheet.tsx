"use client";

import {
  TOUR_COPY as C,
  type Cents,
  formatMoney,
  TOUR_PRICE,
  type TourState,
  tourTest,
} from "@pocket/shared";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { ObjectSheet } from "@/ui/objects/sheet";
import { createSettler } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { SHEET_BUTTON } from "./tour-button";

/** Gesture 4's own small sheet: a price to slide, and what the month says. */
export function TestSheet({
  open,
  onClose,
  onTested,
  tour,
}: {
  open: boolean;
  onClose: () => void;
  onTested: () => void;
  tour: TourState;
}) {
  return (
    <ObjectSheet open={open} onClose={onClose} title={C.test}>
      {open ? <TestForm tour={tour} onTested={onTested} /> : null}
    </ObjectSheet>
  );
}

const { min, max, step, start } = TOUR_PRICE;
const FIRST: Cents = start;

function TestForm({
  tour,
  onTested,
}: {
  tour: TourState;
  onTested: () => void;
}) {
  const id = useId();
  const [price, setPrice] = useState(FIRST);
  const { ok, verdict, detail } = tourTest(tour, price);
  // The hint isn't an answer: only the two payments are said with it.
  const spoken = ok ? verdict : `${verdict} ${detail}`;
  // Said once the price stops moving, not at every euro.
  const [said, setSaid] = useState("");
  const [settler] = useState(() => createSettler(spoken, setSaid));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    settler.push(spoken);
  }, [settler, spoken]);
  useEffect(() => settler.cancel, [settler]);
  return (
    <>
      <p aria-hidden className="tour-price">
        {formatMoney(price)}
      </p>
      <input
        type="range"
        data-sheet-focus=""
        className="tour-range"
        min={min}
        max={max}
        step={step}
        value={price}
        aria-label={C.price}
        aria-valuetext={`${price / 100} euros`}
        aria-describedby={id}
        style={
          { "--at": `${((price - min) / (max - min)) * 100}%` } as CSSProperties
        }
        onChange={(event) => setPrice(event.currentTarget.valueAsNumber)}
      />
      <p id={id} className="tour-verdict">
        {verdict}
      </p>
      <p className="tour-hint">{detail}</p>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <div className="mt-3.5 flex justify-center">
        <Button className={SHEET_BUTTON} onClick={onTested}>
          {C.understood}
        </Button>
      </div>
    </>
  );
}
