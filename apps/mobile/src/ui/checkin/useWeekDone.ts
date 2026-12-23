// When the week is written done (weekly-check-in.md § Finishing). Its last
// answer can be undone for as long as the page is there, and a done week
// asks nothing (`pointBundle`): written at once, _Annuler_ would take the
// answer back and its question would never return. So it is written as the
// page is left, or as the app is put away. The snackbar outlives the page
// (its host is the app's), so its _Annuler_ goes at that moment too, and one
// pressed while it fades does nothing.
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { AppState } from "react-native";
import { settle } from "../settle";
import { useSnackbar } from "../system/snackbar";

/**
 * `pending`: everything was answered here and the week isn't written done.
 * `undoing`: an _Annuler_ on its way, whose question is coming back.
 * `write` saves it; rejected, the week is still open and can be written again.
 * Answers `settleWeek`, "write it now", for the page's own way out, and
 * `written`, true from then on.
 */
export function useWeekDone(
  pending: boolean,
  undoing: { readonly current: number },
  write: () => Promise<unknown>,
  failed: (error: unknown) => void,
): {
  settleWeek: () => void;
  written: { readonly current: boolean };
  lastAnswered: () => void;
} {
  const snackbar = useSnackbar();
  const written = useRef(false);
  const gone = useRef(false);
  const latest = useRef({ pending, write, failed, snackbar });
  useLayoutEffect(() => {
    latest.current = { pending, write, failed, snackbar };
  });
  const save = useCallback(() => {
    const { write, failed, snackbar } = latest.current;
    written.current = true;
    snackbar.dismiss();
    settle(write(), {
      failed: (e) => {
        written.current = false;
        failed(e);
      },
    });
  }, []);
  const settleWeek = useCallback(() => {
    if (!latest.current.pending || written.current || undoing.current > 0)
      return;
    save();
  }, [undoing, save]);
  /** The last answer is saved: the page left meanwhile can't say so itself. */
  const lastAnswered = useCallback(() => {
    if (gone.current && !written.current) save();
  }, [save]);
  useEffect(() => {
    gone.current = false;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") settleWeek();
    });
    return () => {
      sub.remove();
      settleWeek();
      gone.current = true;
    };
  }, [settleWeek]);
  return { settleWeek, written, lastAnswered };
}
