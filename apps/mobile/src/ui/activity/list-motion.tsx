// Activité's list in motion: a month's days or the search's results, in a
// scroll view that pins its day headers. `useMovingRows` is `RowMotion`'s
// rows themselves: a scroll view pins only its own children, so the list
// can't sit in a component of its own. Another filter's list is
// `useListFade`'s (system/list-fade).
import type { ReactElement } from "react";
import { useRowMotion } from "../system/RowMotion";

/** A day's (`h-`) or a month's (`m-`) header, by its key in `pushDays`. */
const HEADER = /^\.\$[hm]-/;

/** The list's rows, those on their way out included, and which are headers. */
export function useMovingRows(
  scope: string,
  items: readonly ReactElement[],
): { rows: ReactElement[]; headers: number[] } {
  const rows = useRowMotion({
    scope,
    children: items,
    stays: (key) => !HEADER.test(key),
  });
  const headers = rows.flatMap((row, i) =>
    HEADER.test(String(row.key).slice(scope.length + 1)) ? [i] : [],
  );
  return { rows, headers };
}
