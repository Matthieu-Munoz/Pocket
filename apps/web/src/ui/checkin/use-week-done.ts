"use client";

// When Point's week is written done (weekly-check-in.md § As locked). A done
// week asks nothing (`pointView`): written while its last answer can still be
// undone, _Annuler_ would take the answer back and its question would never
// return. So it waits for that _Annuler_ to be gone, or for the page to be
// left. The snackbar outlives the page (it is the app's): then it goes too.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { useSnackbar } from "@/ui/system/snackbar";

/** How often the last answer's _Annuler_ is looked for while it shows. */
const UNDO_POLL = 300;

/** A snackbar still offers its action (_Annuler_): not leaving, with a button. */
const undoOffered = () =>
  document.querySelector(".pocket-snackbar:not([data-leaving]) button") !==
  null;

/**
 * An _Annuler_ pressed and not in the store yet, whoever offered it: a
 * purchase can be filed from its menu or on its own page, and their
 * _Annuler_ is theirs. It is a write made here, as every screen's
 * (`ownChange`), from the press until the screens have drawn it.
 */
const undoComing = () => !undoOffered() && ownChangeNow();

/**
 * `pending`: everything is answered here and the week isn't written done.
 * `undoing`: Point's own _Annuler_ on their way, until their questions are
 * back.
 * Answers `settled` (the last answer can't be undone any more), and
 * `lastAnswered`, for an answer that lands once the page is left.
 */
export function useWeekDone(
  pending: boolean,
  undoing: { readonly current: number },
  write: () => Promise<unknown>,
  failed: (error: unknown) => void,
): { settled: boolean; lastAnswered: () => void } {
  const snackbar = useSnackbar();
  const [settled, setSettled] = useState(false);
  // Written, or on its way.
  const written = useRef(false);
  // Refused: it said so once. Only leaving, or another answer, tries again.
  const refused = useRef(false);
  const gone = useRef(false);
  const latest = useRef({ pending, write, failed, snackbar });
  useLayoutEffect(() => {
    latest.current = { pending, write, failed, snackbar };
  });
  const save = useCallback(() => {
    if (written.current || undoing.current > 0) return;
    written.current = true;
    const { write, failed } = latest.current;
    write().catch((error: unknown) => {
      written.current = false;
      refused.current = true;
      failed(error);
    });
  }, [undoing]);

  useEffect(() => {
    if (!pending) {
      setSettled(false);
      written.current = false;
      refused.current = false;
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(
        () =>
          undoOffered() || undoing.current > 0 || undoComing()
            ? wait()
            : setSettled(true),
        UNDO_POLL,
      );
    };
    wait();
    return () => clearTimeout(timer);
  }, [pending, undoing]);
  useEffect(() => {
    if (pending && settled && !refused.current) save();
  }, [pending, settled, save]);

  const saveLeft = useCallback(() => {
    if (written.current || undoing.current > 0) return;
    latest.current.snackbar.dismiss();
    save();
  }, [save, undoing]);
  useEffect(() => {
    gone.current = false;
    const left = () => {
      if (latest.current.pending && !undoComing()) saveLeft();
    };
    window.addEventListener("pagehide", left);
    return () => {
      window.removeEventListener("pagehide", left);
      left();
      gone.current = true;
    };
  }, [saveLeft]);
  const lastAnswered = useCallback(() => {
    if (gone.current) saveLeft();
  }, [saveLeft]);
  return { settled, lastAnswered };
}
