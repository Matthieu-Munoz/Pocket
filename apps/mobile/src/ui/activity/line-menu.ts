// The overflow of Activity filtered by a line (activity.md § Filtered by a
// line): _Modifier la ligne_, _Changer pour ce mois seulement_ and, when over
// plan, _Prendre sur une autre ligne_. "This month only" is the month
// override sheet with the month fixed on the month shown (plan.md § Month
// overrides: from anywhere but Plan it "opens the same sheet with the month
// fixed"), so it always writes an override for that month. It is not the
// plain editor, whose scope defaults to every month in the current month. A
// closed month's amounts don't change, and a month the line doesn't plan
// (`plannedIn`: a yearly bill not due, a line not started or ended) has no
// amount to change, so it isn't offered there. Pure.
import { HOME_COPY, type MonthKey } from "@pocket/shared";
import { PLAN_COPY } from "../plan/copy";

export type LineMenuAction =
  | { kind: "edit" }
  | { kind: "overrideMonth"; month: MonthKey }
  | { kind: "move" };

export function lineMenu(args: {
  month: MonthKey;
  closed: boolean;
  /** `plannedIn(line, month, rules)`. */
  planned: boolean;
  canMove: boolean;
}): { label: string; action: LineMenuAction }[] {
  return [
    { label: HOME_COPY.editLine, action: { kind: "edit" } },
    ...(args.closed || !args.planned
      ? []
      : [
          {
            label: PLAN_COPY.thisMonthOnly,
            action: { kind: "overrideMonth", month: args.month } as const,
          },
        ]),
    ...(args.canMove
      ? [{ label: HOME_COPY.move, action: { kind: "move" } as const }]
      : []),
  ];
}
