// What Activity filtered by a line shows under the line's progress
// (activity.md § Filtered by a line): its schedule in the Plan editor's
// words, the text buttons' links, and the overflow menu: _Modifier la ligne_,
// _Changer pour ce mois seulement_ and, when the line is over plan, _Prendre
// sur une autre ligne_. "This month only" is Plan's month override with the
// month fixed on the month shown (plan.md § Month overrides); a closed
// month's amounts don't change, so it isn't offered there, nor in a month the
// line isn't planned in (`plannedIn`: the engine plans 0 there before it
// looks at an override). Pure.
import {
  editorSummary,
  HOME_COPY,
  type Id,
  type Line,
  type MonthKey,
  type MonthStartRule,
} from "@pocket/shared";

/** 09-content: the Activity screen's _Ajouter_ and the glossary's month-override action. */
export const LINE_HEADER_COPY = {
  add: "Ajouter",
  thisMonthOnly: "Changer pour ce mois seulement",
} as const;

export type LineHeaderAction = "edit" | "overrideMonth" | "move";

export type LineHeaderMenuItem = {
  label: string;
  action: LineHeaderAction;
  /** A write: the menu disables it offline. */
  writes: boolean;
};

export function lineHeaderMenu(args: {
  closed: boolean;
  /** The line is over plan in a month that can still change. */
  canMove: boolean;
  /** The line is planned in the month shown (`plannedIn`). */
  planned: boolean;
}): LineHeaderMenuItem[] {
  return [
    { label: HOME_COPY.editLine, action: "edit", writes: false },
    ...(args.closed || !args.planned
      ? []
      : [
          {
            label: LINE_HEADER_COPY.thisMonthOnly,
            action: "overrideMonth" as const,
            writes: true,
          },
        ]),
    ...(args.canMove
      ? [{ label: HOME_COPY.move, action: "move" as const, writes: true }]
      : []),
  ];
}

/** _35 € chaque semaine, soit 155 € en décembre_: the Plan editor's sentence for the month shown. */
export function lineHeaderSchedule(
  line: Line,
  ctx: { month: MonthKey; current: MonthKey; rules: MonthStartRule[] },
): string {
  return editorSummary(line, ctx);
}

/** _Ajouter_: Add with the line chosen. */
export function addHref(lineId: Id): string {
  return `/add?line=${lineId}`;
}
