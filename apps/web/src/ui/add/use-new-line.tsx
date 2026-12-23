"use client";
import type { Id, NewLineStart } from "@pocket/shared";
import {
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSheet } from "@/ui/system/use-sheet";

// Render and prefetch through the same import (as Activité's editor).
const loadNewLine = () => import("./new-line");
const NewLineDialog = lazy(loadNewLine);

/**
 * _Créer la ligne « … »_ over a form: `show` opens Plan's editor, and the
 * line it makes comes back as `answer`'s, once the form's own lines hold it
 * (the store tells the screens after the save). Cancelled, nothing is said.
 */
export function useNewLine<T>(
  lines: readonly { id: Id }[],
  answer: (asked: T, lineId: Id) => void,
): {
  show: (what: { asked: T; start: NewLineStart }) => void;
  dialog: ReactNode;
} {
  const sheet = useSheet<{ asked: T; start: NewLineStart }>();
  const [made, setMade] = useState<{ asked: T; lineId: Id } | null>(null);
  const latest = useRef(answer);
  latest.current = answer;
  // After the page has painted, so it opens without the network too.
  useEffect(() => {
    void loadNewLine().catch(() => {});
  }, []);
  const there = made !== null && lines.some((l) => l.id === made.lineId);
  useEffect(() => {
    if (!there || made === null) return;
    setMade(null);
    latest.current(made.asked, made.lineId);
  }, [there, made]);
  const shown = sheet.shown;
  return {
    show: sheet.show,
    dialog: shown ? (
      <Suspense fallback={null}>
        <NewLineDialog
          open={sheet.open}
          start={shown.start}
          round={sheet.round}
          onClose={sheet.close}
          onSaved={(line) => {
            sheet.close();
            setMade({ asked: shown.asked, lineId: line.id });
          }}
        />
      </Suspense>
    ) : null,
  };
}
