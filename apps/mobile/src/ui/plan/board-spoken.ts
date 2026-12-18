// What TalkBack says on Plan's board (D9, AS-05): amounts in words from the
// cents, never the shown text, whose narrow spaces split a number in two.
import {
  monthName,
  type PlanChange,
  type PlanSection,
  spokenMoney,
} from "@pocket/shared";
import { spokenSentence } from "../pocket/spoken";

/** A band's header: _Revenus, 2580 euros_; the title alone with no lines. */
export function bandSpoken(
  section: Pick<PlanSection, "title" | "total"> & {
    clusters: readonly unknown[];
  },
): string {
  return section.clusters.length
    ? `${section.title}, ${spokenMoney(section.total)}`
    : section.title;
}

/**
 * A row of _Ce qui change_: _janvier, Salaire, commence, plus 2580 euros
 * prévus_. The shared change carries only its shown amount, so its words
 * come from the exact cents printed there, sign kept (contract request: the
 * change's cents).
 */
export function changeSpoken(
  change: Pick<PlanChange, "month" | "hint" | "amountLabel"> & {
    line: { name: string };
  },
): string {
  return [
    monthName(Number(change.month.slice(5)), "long"),
    change.line.name,
    change.hint,
    spokenSentence(change.amountLabel, { planned: true }),
  ]
    .filter(Boolean)
    .join(", ");
}
