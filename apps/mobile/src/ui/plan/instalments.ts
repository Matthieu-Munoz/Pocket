// A _paiement en plusieurs fois_ on the phone (pocket-components §
// Instalment progress): the compact view for Plan's row meta (_2 paiements
// sur 4_), the full one for the line editor. The progress reads every live
// row on the line (the bootstrap carries all of an instalment line's rows,
// whatever their month), the month on screen doesn't matter, and the view
// places the due outline and the years by the current budget month.
import {
  budgetMonthOf,
  type InstalmentView,
  type IsoDate,
  instalmentProgress,
  instalmentView,
  type Line,
} from "@pocket/shared";
import type { LocalData } from "@/data/local";
import { monthInputFor } from "@/data/month-input";
import { rulesOrDefault } from "./plan-data";

/** Whether a line is an instalment purchase. */
export function isInstalment(line: Pick<Line, "instalmentCount">): boolean {
  return line.instalmentCount !== null;
}

/** The line's instalment view, or null when it isn't one (or the cache can't answer). */
export function instalmentViewOf(
  line: Line,
  data: LocalData,
  today: IsoDate,
  mode: "full" | "compact",
): InstalmentView | null {
  if (!isInstalment(line)) return null;
  const current = budgetMonthOf(today, rulesOrDefault(data.rules, today));
  const input = monthInputFor(data, current, today);
  if (!input) return null;
  return instalmentView(instalmentProgress(line, input), line.name, mode, {
    current,
  });
}
