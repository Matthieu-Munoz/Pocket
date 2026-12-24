"use client";
import type { Id, Line, NewLineStart, PlanAheadStart } from "@pocket/shared";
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

type Shown<T> = { asked: T; start: NewLineStart | PlanAheadStart };

/**
 * _Créer la ligne « … »_ over a form: `show` opens Plan's editor, and the
 * line it makes comes back as `answer`'s, once the form's own lines hold it
 * (the store tells the screens after the save). Cancelled, nothing is said.
 */
export function useNewLine<T>(
  lines: readonly { id: Id }[],
  answer: (asked: T, lineId: Id, line: Line) => void,
): {
  show: (what: Shown<T>) => void;
  dialog: ReactNode;
} {
  const sheet = useSheet<Shown<T>>();
  const [made, setMade] = useState<{ asked: T; line: Line } | null>(null);
  const latest = useRef(answer);
  latest.current = answer;
  // After the page has painted, so it opens without the network too.
  useEffect(() => {
    void loadNewLine().catch(() => {});
  }, []);
  const there = made !== null && lines.some((l) => l.id === made.line.id);
  useEffect(() => {
    if (!there || made === null) return;
    setMade(null);
    latest.current(made.asked, made.line.id, made.line);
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
            setMade({ asked: shown.asked, line });
          }}
        />
      </Suspense>
    ) : null,
  };
}
