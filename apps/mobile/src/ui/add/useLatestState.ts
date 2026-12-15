// State whose newest value is there at once, not at the next render. Two
// presses can reach the JS thread before React renders the first one: a
// handler that reads the render's value then works on the one before, and
// the first press is lost (G-6: `4321,20` saved `421,20`). Here every change
// applies to the newest value, and a handler reads it with `latest()`.
import { useCallback, useRef, useState } from "react";

export type Change<T> = (before: T) => T;

export function useLatestState<T extends object | string>(
  initial: () => T,
): [T, (change: T | Change<T>) => void, () => T] {
  const [value, render] = useState<T>(initial);
  const newest = useRef<T>(value);
  const set = useCallback((change: T | Change<T>) => {
    newest.current =
      typeof change === "function" ? change(newest.current) : change;
    render(newest.current);
  }, []);
  const latest = useCallback(() => newest.current, []);
  return [value, set, latest];
}
