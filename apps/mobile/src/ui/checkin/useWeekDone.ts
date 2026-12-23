// When the week is written done (weekly-check-in.md § Finishing). Its last
// answer can be undone for as long as the page is there, and a done week
// asks nothing (`pointBundle`): written at once, _Annuler_ would take the
// answer back and its question would never return. So it is written as the
// page is left, or as the app is put away. The web waits the same way.
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { AppState } from "react-native";

/**
 * `pending`: everything was answered here and the week isn't written done.
 * `undoing`: an _Annuler_ on its way, whose question is coming back.
 * Answers "write it now", for the page's own way out.
 */
export function useWeekDone(
  pending: boolean,
  undoing: { readonly current: number },
  write: () => void,
): () => void {
  const latest = useRef({ pending, write });
  useLayoutEffect(() => {
    latest.current = { pending, write };
  });
  const settleWeek = useCallback(() => {
    const { pending, write } = latest.current;
    if (!pending || undoing.current > 0) return;
    latest.current = { pending: false, write };
    write();
  }, [undoing]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") settleWeek();
    });
    return () => {
      sub.remove();
      settleWeek();
    };
  }, [settleWeek]);
  return settleWeek;
}
