// Where Home and the check-in open a line, on the month the thing pressed is
// for. The editor reads the month Activité and Plan share, which another
// screen may have left elsewhere: a change for one month only would go there.
import type { Id, LineKind, MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import { sharedMonth } from "../shared-month";

/** _Modifier_: the line's editor. */
export function openLineIn(month: MonthKey, id: Id): void {
  sharedMonth.set(month);
  router.push({ pathname: "/plan/line/[id]", params: { id } });
}

/** A new line that starts in `month`. */
export function openNewLine(month: MonthKey, kind?: LineKind): void {
  sharedMonth.set(month);
  router.push({
    pathname: "/plan/line/[id]",
    params: { id: "new", ...(kind && { kind }) },
  });
}

/** _Opérations_: what the line, or _Hors plan_, counts in `month`. */
export function openOperations(id: Id | "unplanned", month: MonthKey): void {
  router.push({ pathname: "/line/[id]", params: { id, month } });
}
