"use client";

import type { MonthKey } from "@pocket/shared";
import {
  type CSSProperties,
  type RefObject,
  useCallback,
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
} from "./figure-motion-logic";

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
  useLayoutEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (preference.matches)
        setPlayed((p) => (p?.motion.kind === "roll" ? null : p));
    };
    preference.addEventListener("change", stop);
    return () => preference.removeEventListener("change", stop);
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
 * A second change can replace the strips before their spring ends.
 * Pass only the painted position at each decimal place to the replacement
 * in this commit. No frame loop, no retained values after leaving Home.
 */
export function useDigitHandoff() {
  const positions = useRef(new Map<string, number>());
  return useCallback((node: HTMLSpanElement | null) => {
    const place = node?.dataset.place;
    if (!node || place === undefined) return;
    const pending = positions.current;
    const current = pending.get(place);
    if (current !== undefined) {
      node.style.setProperty("--from", String(current));
      node.style.animationDelay = "0ms";
      pending.delete(place);
    }
    return () => {
      if (!node.isConnected) return;
      const running = node
        .getAnimations()
        .some((a) => a.playState === "running");
      if (!running) return;
      const y = getComputedStyle(node).translate.split(" ")[1];
      if (!y?.endsWith("%")) return;
      const offset = parseFloat(y) / -10;
      if (!Number.isFinite(offset)) return;
      pending.set(place, offset);
      queueMicrotask(() => pending.delete(place));
    };
  }, []);
}

/**
 * Digits on their way: the new number as it is set at rest, its changed
 * digits hidden, and over each one a 0–9 strip rolling from the old digit
 * (`.m-hero-digit`). The strips are beside the number, not in it: each digit
 * has its own width and is kerned with its neighbours, so a strip in between
 * would move them, then move them back as it went.
 * `last` is the whole figure's (`lastToRest`): these columns may be its
 * euros or its cents only.
 */
export function RollingDigits({
  columns,
  last,
  handoff,
  wide = false,
}: {
  columns: readonly RollColumn[];
  /** Its thousands separator is widened at rest (`wideSeparators`). */
  wide?: boolean;
  handoff?: (node: HTMLSpanElement | null) => void;
  last: number;
}) {
  const number = useRef<HTMLSpanElement>(null);
  // Before the paint, and once only: the number is fixed for the roll.
  useLayoutEffect(() => {
    const run = number.current;
    const start = run?.getBoundingClientRect().left;
    if (!run || start === undefined) return;
    for (const strip of run.parentElement?.querySelectorAll<HTMLElement>(
      "[data-over]",
    ) ?? []) {
      const at = run.children[Number(strip.dataset.over)];
      const digit = at?.getBoundingClientRect();
      if (!digit) continue;
      strip.style.left = `${digit.left - start}px`;
      strip.style.width = `${digit.width}px`;
    }
  }, []);
  // The row of columns is fixed for the length of one roll.
  const keyOf = (column: RollColumn, index: number) =>
    `${index}-${column.char}`;
  return (
    <span className="relative inline-block">
      <span ref={number}>
        {columns.map((column, index) => (
          <span
            key={keyOf(column, index)}
            className={
              column.from !== null
                ? "opacity-0"
                : wide && column.char === "\u202f"
                  ? "money-sep"
                  : undefined
            }
          >
            {column.char}
          </span>
        ))}
      </span>
      {columns.map((column, index) =>
        column.from === null ? null : (
          <span
            key={keyOf(column, index)}
            aria-hidden
            data-over={index}
            className="pointer-events-none absolute inset-y-0 overflow-y-clip select-none"
          >
            <span
              ref={handoff}
              data-place={column.i}
              data-last={column.i === last || undefined}
              className="m-hero-digit absolute inset-x-0 top-0 flex flex-col items-center"
              style={
                {
                  "--from": column.from,
                  "--to": Number(column.char),
                  "--i": column.i,
                } as CSSProperties
              }
            >
              {[...DIGITS].map((d) => (
                <span
                  key={d}
                  data-digit={d}
                  className="before:content-[attr(data-digit)]"
                />
              ))}
            </span>
          </span>
        ),
      )}
    </span>
  );
}
