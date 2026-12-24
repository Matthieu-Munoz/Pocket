"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** What Next's announcer says, or said last. */
export const nextSays = () =>
  typeof document === "undefined"
    ? undefined
    : document.querySelector("next-route-announcer")?.shadowRoot?.textContent;

/**
 * Says the page's name when a line opens on it, or closes: its title doesn't
 * change, so Next says nothing by itself, or once after a move of its own.
 */
export function LineSaid({
  line,
  arrival,
  before,
}: {
  line: string | null;
  arrival: boolean;
  /** `nextSays()` as the page moved to this line. */
  before: { readonly current: string | null | undefined };
}) {
  const [said, setSaid] = useState({ text: "", turn: 0 });
  const was = useRef(line);
  useLayoutEffect(() => {
    const changed = was.current !== line;
    was.current = line;
    if (!changed || arrival) return;
    const timer = setTimeout(() => {
      if (nextSays() === before.current)
        setSaid(({ turn }) => ({
          text: line === null ? "Plan – Pocket" : "Plan",
          turn: turn + 1,
        }));
    }, 150);
    return () => clearTimeout(timer);
  }, [line, arrival, before]);
  return (
    <div aria-live="assertive" data-line-said="" className="sr-only">
      <span key={said.turn}>{said.text}</span>
    </div>
  );
}
