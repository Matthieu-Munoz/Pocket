// What TalkBack says on Plan beyond the shared row label (Group header
// § Accessibility, plan.md § Accessibility), and the negative-margin
// sentence. The row label, the month switcher's text and the schedule
// summary come from `@pocket/shared` (`spokenLineLabel`, `monthSwitcherText`,
// `lineMeta`), so web and Android say the same thing. Amounts are spoken from
// their cents (`spokenMoney`), never read from the visible text.
import {
  type Cents,
  type MonthKey,
  monthWords,
  spokenMoney,
} from "@pocket/shared";
import { overIncome, planOf } from "./copy";
import type { GroupSection } from "./plan-data";

/**
 * _Logement, 2 lignes, 848 euros prévus._ (the expanded state is the
 * control's own). The count is the rows shown, a yearly line not due this
 * month included (_Transport, 2 lignes, 80 euros prévus._).
 */
export function groupLabel(
  section: Pick<GroupSection, "group" | "total" | "rows">,
): string {
  const n = section.rows.length;
  const count = `${n} ligne${n > 1 ? "s" : ""}`;
  return `${section.group.name}, ${count}, ${spokenMoney(section.total, { planned: true })}.`;
}

/** _Plan de décembre_: the summary figures' region. */
export function summaryRegionLabel(month: MonthKey, current: MonthKey): string {
  return planOf(monthWords(month, current));
}

/** _Le plan dépasse les revenus de 120 €._ under a negative margin, else null. */
export function negativeMargin(margin: Cents): string | null {
  return margin < 0 ? overIncome(-margin) : null;
}
