// _Toutes les lignes_ opens on the line chosen now, in view (patterns §
// Pickers; add.md). The list is sent there as it is laid out, before it is
// seen: no travel. After that it stays where the person left it.
import type { Id } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { type RefObject, useRef } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import { SHEET_HANDLE } from "../system/keyboard";

type Around = { above: number; below: number };

/** The rows over and under it, _Hors plan_ and the groups' names included. */
export function rowsAround(
  sections: { rows: { line: { id: Id } }[] }[],
  chosen: Id | null,
): Around | null {
  const rows = sections.flatMap((s) => [null, ...s.rows.map((r) => r.line.id)]);
  const at = chosen === null ? -1 : rows.indexOf(chosen);
  return at < 0 ? null : { above: at + 1, below: rows.length - 1 - at };
}

/**
 * Whether the sheet opens whole, not at half height: the list can't bring a
 * line near its end up into the half that shows. From the rows' least
 * height, before anything is laid out: a sheet can't change its mind while
 * it slides in.
 */
export function opensWhole(p: {
  around: Around | null;
  window: number;
  fontScale: number;
}): boolean {
  if (p.around === null) return false;
  const row = size.listOneLine * Math.max(1, p.fontScale);
  // The handle, the title and the search are over the list.
  const half = p.window / 2 - SHEET_HANDLE - 2 * row;
  if (half < size.listTwoLine + row) return true;
  if ((p.around.above + 1) * row <= half) return false;
  return p.around.below * size.listOneLine < p.window;
}

/** Where the list goes for a row at `y`: what is over it still shows. */
export const topOf = (y: number) => Math.max(0, y - size.listTwoLine);

/** `row` for the chosen row's box, `list` for its scroll view. */
export function useChosenInView(list: RefObject<ScrollViewInstance | null>) {
  const row = useRef<HostInstance>(null);
  const left = useRef(false);
  const place = () => {
    const content = list.current?.getInnerViewRef();
    if (left.current || !content) return;
    row.current?.measureLayout(content as HostInstance, (_x, y) => {
      if (!left.current)
        list.current?.scrollTo({ y: topOf(y), animated: false });
    });
  };
  /** A finger on the list, a letter typed: it isn't moved again. */
  const leave = () => {
    left.current = true;
  };
  return {
    row: { ref: row, onLayout: place },
    // Shorter once the title is measured, or over the keyboard.
    list: { onLayout: place, onScrollBeginDrag: leave },
    leave,
  };
}
