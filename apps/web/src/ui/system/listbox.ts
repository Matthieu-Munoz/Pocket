// Keys for lists of rows (R32; system-components § Menus and selects,
// Accessibility): the month list's aria-activedescendant listbox, and the
// list-detail lists (Plan, Activity) that are a listbox with roving focus:
// ↑/↓ move, one tab stop.
import { type KeyboardEvent, useRef, useState } from "react";

const PAGE = 10;

/**
 * The next active row for `key` (arrows, Home, End, PageUp, PageDown; no
 * wrapping), or null when the key isn't a move.
 */
export function listboxMove(
  key: string,
  index: number,
  count: number,
): number | null {
  const last = count - 1;
  const clamp = (i: number) => Math.max(0, Math.min(last, i));
  switch (key) {
    case "ArrowDown":
      return clamp(index + 1);
    case "ArrowUp":
      return clamp(index - 1);
    case "Home":
      return 0;
    case "End":
      return last;
    case "PageDown":
      return clamp(index + PAGE);
    case "PageUp":
      return clamp(index - PAGE);
    default:
      return null;
  }
}

/** Row `i`'s tabIndex: 0 for the active row (the last one if it's gone), -1 for the rest. */
export function rovingTabIndex(
  i: number,
  active: number,
  count: number,
): 0 | -1 {
  return i === Math.min(active, count - 1) ? 0 : -1;
}

/**
 * Roving focus over `count` rows. Spread `itemProps(i)` on each row's
 * focusable element (the option) and `onKeyDown` on the list.
 */
export function useRovingList<T extends HTMLElement>(
  count: number,
  initial = 0,
) {
  const [active, setActive] = useState(initial);
  const items = useRef<(T | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent) => {
    const next = listboxMove(event.key, Math.min(active, count - 1), count);
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    items.current[next]?.focus();
  };
  const itemProps = (i: number) => ({
    ref: (el: T | null) => {
      items.current[i] = el;
    },
    tabIndex: rovingTabIndex(i, active, count),
    onFocus: () => setActive(i),
  });
  return { active, setActive, itemProps, onKeyDown };
}
