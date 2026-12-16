"use client";

import type { MonthKey } from "@pocket/shared";
import {
  type CSSProperties,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { takeOwnChange } from "@/ui/pocket/own-change";
import {
  type HeroMotion,
  heroMotion,
  type RollColumn,
  type ShownHero,
} from "./hero-motion-logic";

/**
 * The figure each card showed last (the month's, an account page's), kept when
 * Home leaves the screen (Add, another tab).
 */
const shown = new Map<string, ShownHero>();

const DIGITS = "0123456789";

/**
 * What the hero plays for its figure now, null at rest; `end` once it has
 * played. `answer` changes with each new reading of the month: an own change
 * that left the figure as it was isn't kept for the next one.
 */
export function useHeroMotion(
  box: RefObject<HTMLElement | null>,
  figure: {
    month: MonthKey;
    text: string;
    rolls: boolean;
    answer: unknown;
    /** Whose figure: the month's or an account's. */
    card: string;
    /** On screen: another of Home's pages takes its new figure silently. */
    live: boolean;
  },
): {
  motion: HeroMotion | null;
  /** A dialog (Add, _Valider_) is leaving over Home: after its exit. */
  waits: boolean;
  end: () => void;
} {
  const { month, text, rolls, answer, card, live } = figure;
  const [played, setPlayed] = useState<{
    month: MonthKey;
    text: string;
    motion: HeroMotion;
    waits: boolean;
  } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new answer takes the own change
  useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect();
    const now = { month, text, start: at?.left ?? 0, width: at?.width ?? 0 };
    const motion = live
      ? heroMotion(shown.get(card) ?? null, {
          ...now,
          own: takeOwnChange(),
          rolls,
          reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        })
      : null;
    shown.set(card, now);
    // Before the paint: the new figure never shows ahead of its motion.
    if (motion) {
      const waits = document.querySelector("dialog[open]") !== null;
      setPlayed({ month, text, motion, waits });
    } else {
      // Another month's figure cut it short: it doesn't wait for this one's return.
      setPlayed((p) => (p?.month === month && p.text === text ? p : null));
    }
  }, [box, month, text, rolls, answer]);
  // Home leaving the screen mid-motion (Next keeps it, hidden) ends it: its
  // `animationend` never comes, and shown again it would play once more. Once
  // the commit is over, so an effect only run twice (StrictMode) leaves it playing.
  const left = useRef(false);
  useLayoutEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      queueMicrotask(() => {
        if (left.current) setPlayed(null);
      });
    };
  }, []);
  const now = played?.month === month && played.text === text ? played : null;
  return {
    // A figure that changed again meanwhile starts its own.
    motion: now?.motion ?? null,
    waits: now?.waits ?? false,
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
