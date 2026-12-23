// The board Plan draws, and whose change brought it (06-motion, principles 1
// and 2). A write made under a pushed screen (an editor, a group's sheet)
// shows when Plan does again, with its saved outline, long after
// `ownChangeNow` has closed: what the board waits with is noted here as each
// change lands, for `RowMotion` and `CrossFade` to be told. A sync that lands
// in the same wait comes with the person's own; alone, it only fades.
import type { MonthKey } from "@pocket/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ownChangeNow } from "../own-change";
import { savedWaits, takeSaved } from "./board-data";

export type Saved = { id: string } | null;

type Shown<B> = {
  board: B;
  month: MonthKey;
  /** The line just saved here: its outline, and the margin's count. */
  saved: Saved;
  /** How many saves were shown: a counted margin doesn't fade too. */
  saves: number;
  /** The change is the person's own: it may move. */
  own: boolean;
};

export function useShownBoard<B>(
  board: B,
  month: MonthKey,
  { focused, chosen }: { focused: boolean; chosen: boolean },
): Omit<Shown<B>, "month"> {
  const [shown, setShown] = useState<Shown<B>>({
    board,
    month,
    saved: null,
    saves: 0,
    own: false,
  });
  const own = useRef(false);
  // In the commit that brings the change, so while it is still "now". One
  // made while another tab is chosen is simply there when Plan is again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on a new board
  useLayoutEffect(() => {
    if (chosen && ownChangeNow()) own.current = true;
  }, [board]);
  useEffect(() => {
    if (!focused && (chosen || savedWaits())) return;
    const id = focused ? takeSaved() : null;
    const moves = own.current;
    own.current = false;
    setShown((s) => ({
      board,
      month,
      saved: id ? { id } : null,
      saves: s.saves + (id ? 1 : 0),
      own: moves,
    }));
  }, [board, focused, chosen, month]);
  // Another month is drawn at once: its rows are others, not a change.
  if (shown.month !== month)
    return { board, saved: null, saves: shown.saves, own: false };
  return shown;
}
