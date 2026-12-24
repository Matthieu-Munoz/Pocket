// _Créer la ligne « … »_ over a form (LG-17, LG-60): `show` opens the
// new-line sheet, and the line it made comes back as `answer`'s, once the
// form's own lines hold it (the store tells the screens after the write).
// Cancelled, nothing is said and the draft is as it was.
import type { Id, MonthKey, NewLineStart } from "@pocket/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { LocalData } from "@/data/view";
import { NewLineSheet, type PlanAhead } from "./NewLineSheet";

export function useNewLine<T>(
  data: LocalData | null,
  current: MonthKey,
  answer: (asked: T, lineId: Id) => void,
): {
  show: (what: { asked: T; start: NewLineStart | PlanAhead }) => void;
  sheet: ReactNode;
} {
  const [open, setOpen] = useState<{
    asked: T;
    start: NewLineStart | PlanAhead;
  } | null>(null);
  const [made, setMade] = useState<{ asked: T; lineId: Id } | null>(null);
  const latest = useRef(answer);
  latest.current = answer;
  const there =
    made !== null && (data?.lines.some((l) => l.id === made.lineId) ?? false);
  useEffect(() => {
    if (!there || made === null) return;
    setMade(null);
    latest.current(made.asked, made.lineId);
  }, [there, made]);
  return {
    show: setOpen,
    sheet:
      open && data ? (
        <NewLineSheet
          start={open.start}
          data={data}
          current={current}
          onMade={(lineId) => setMade({ asked: open.asked, lineId })}
          onClose={() => setOpen(null)}
        />
      ) : null,
  };
}
