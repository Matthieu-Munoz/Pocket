"use client";

import type { MonthKey } from "@pocket/shared";
import {
  type CSSProperties,
  type RefObject,
  useLayoutEffect,
  useState,
} from "react";
import { takeOwnChange } from "@/ui/pocket/own-change";
import {
  type HeroMotion,
  heroMotion,
  type RollColumn,
  type ShownHero,
} from "./hero-motion-logic";

/** The figure Home showed last, kept when Home leaves the screen (Add, another tab). */
let shown: ShownHero | null = null;

const DIGITS = "0123456789";

/**
 * What the hero plays for its figure now, null at rest; `end` once it has
 * played. `answer` changes with each new reading of the month: an own change
 * that left the figure as it was isn't kept for the next one.
 */
export function useHeroMotion(
  box: RefObject<HTMLElement | null>,
  figure: { month: MonthKey; text: string; rolls: boolean; answer: unknown },
): {
  motion: HeroMotion | null;
  /** A dialog (Add, _Valider_) is leaving over Home: after its exit. */
  waits: boolean;
  end: () => void;
} {
  const { month, text, rolls, answer } = figure;
  const [played, setPlayed] = useState<{
    text: string;
    motion: HeroMotion;
    waits: boolean;
  } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new answer takes the own change
  useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect();
    const now = { month, text, start: at?.left ?? 0, width: at?.width ?? 0 };
    const motion = heroMotion(shown, {
      ...now,
      own: takeOwnChange(),
      rolls,
      reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    shown = now;
    // Before the paint: the new figure never shows ahead of its motion.
    if (motion) {
      const waits = document.querySelector("dialog[open]") !== null;
      setPlayed({ text, motion, waits });
    }
  }, [box, month, text, rolls, answer]);
  return {
    // A figure that changed again meanwhile starts its own.
    motion: played?.text === text ? played.motion : null,
    waits: played?.waits ?? false,
    end: () => setPlayed(null),
  };
}

/**
 * Digits on their way: the new number in the flow, its changed digits each
 * hidden under a 0–9 strip rolling from the old digit (`.m-hero-digit`).
 * `last` is the whole figure's (`lastToRest`): these columns may be its
 * euros or its cents only.
 */
export function RollingDigits({
  columns,
  last,
}: {
  columns: readonly RollColumn[];
  last: number;
}) {
  return columns.map((column, index) => {
    // The row of columns is fixed for the length of one roll.
    const key = `${index}-${column.char}`;
    if (column.from === null) return <span key={key}>{column.char}</span>;
    return (
      <span key={key} className="relative inline-block">
        <span className="invisible">{column.char}</span>
        <span className="absolute inset-0 overflow-y-clip">
          <span
            data-last={column.i === last || undefined}
            className="m-hero-digit absolute inset-x-0 top-0 flex flex-col"
            style={
              {
                "--from": column.from,
                "--to": Number(column.char),
                "--i": column.i,
              } as CSSProperties
            }
          >
            {[...DIGITS].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </span>
        </span>
      </span>
    );
  });
}
