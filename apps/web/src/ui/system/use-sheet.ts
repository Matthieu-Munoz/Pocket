"use client";
import { useCallback, useRef, useState } from "react";

/**
 * A sheet opened on something: `shown` stays after it closes, so an owner
 * that mounts the sheet with `shown` lets it leave (`open` is what closes
 * it). `Dialog` and `ObjectSheet` keep their content by themselves
 * (useKept): an owner that always mounts them needs only `open`.
 */
export function useSheet<T>() {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<{ what: T; round: number } | null>(null);
  // The round open now, or null. Read in handlers: a second tap while it
  // leaves finds it closed.
  const live = useRef<number | null>(null);
  const rounds = useRef(0);
  const show = useCallback((what: T) => {
    rounds.current += 1;
    live.current = rounds.current;
    setShown({ what, round: rounds.current });
    setOpen(true);
  }, []);
  /** Whether it was open. */
  const close = useCallback(() => {
    const was = live.current !== null;
    live.current = null;
    setOpen(false);
    return was;
  }, []);
  /** Whether that opening is still the one on screen. */
  const isOpen = useCallback((round: number) => live.current === round, []);
  return {
    open,
    shown: shown?.what ?? null,
    /** New at each opening: a form starts again. */
    round: shown?.round ?? 0,
    show,
    close,
    isOpen,
  };
}
export type Sheet<T> = ReturnType<typeof useSheet<T>>;
