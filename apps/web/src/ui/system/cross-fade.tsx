"use client";

import { useState } from "react";
import { cx } from "./cx";

/**
 * A value that cross-fades in place when it changes (06-motion § Other
 * changes, `.m-crossfade`): the old one fades out over the new one fading
 * in, nothing moves. At rest it is the text alone, with no element of its
 * own. Never on arrival; `scope` (the month) changing isn't a change of the
 * value, so nothing plays.
 */
export function CrossFade({
  text,
  scope = "",
  align = "end",
}: {
  text: string;
  scope?: string;
  /** The edge the value is set against. */
  align?: "start" | "end" | "center";
}) {
  const [state, setState] = useState({
    text,
    scope,
    from: null as string | null,
  });
  if (state.text !== text || state.scope !== scope) {
    setState({ text, scope, from: state.scope === scope ? state.text : null });
  }
  if (state.from === null || state.text !== text) return text;
  return (
    <span className="relative inline-block" data-crossfade="">
      <span
        aria-hidden
        className={cx(
          "m-crossfade-out absolute inset-y-0 whitespace-nowrap",
          align === "start" && "start-0",
          align === "end" && "end-0",
          align === "center" && "start-1/2 -translate-x-1/2",
        )}
      >
        {state.from}
      </span>
      <span
        key={text}
        className="m-crossfade"
        onAnimationEnd={() => setState({ text, scope, from: null })}
      >
        {text}
      </span>
    </span>
  );
}
