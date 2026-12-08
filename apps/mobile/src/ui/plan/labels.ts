// What TalkBack says on Plan (plan.md § Accessibility, Group header and Month
// switcher § Accessibility), and the month switcher's visible text. Amounts
// are spoken from their cents (`spokenMoney`), never read from the visible
// text.
import {
  addMonths,
  budgetMonthRange,
  type Cents,
  capitalize,
  formatRange,
  lastDayOfMonth,
  type MonthKey,
  type MonthStartRule,
  monthName,
  type PlannedLine,
  parseIsoDate,
  parseMonthKey,
  spokenMoney,
  spokenRange,
} from "@pocket/shared";
import { de, overIncome, PLAN_COPY, planOf } from "./copy";
import type { GroupSection } from "./plan-data";
import { monthWords, type ScheduleOptions, scheduleSegments } from "./schedule";

/** _Logement, 2 lignes, 848 euros prévus._ (the expanded state is the control's own). */
export function groupLabel(section: GroupSection): string {
  const n = section.lines.length;
  const count = `${n} ligne${n > 1 ? "s" : ""}`;
  return `${section.group.name}, ${count}, ${spokenMoney(section.total, { planned: true })}.`;
}

/**
 * _Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique._
 * Rollover: _Cadeaux, 150 euros prévus en décembre, dont 30 reportés de
 * novembre._ Override: _[ligne], [montant] prévus en [mois], [montant]
 * d’habitude._
 */
export function lineLabel(p: PlannedLine, opts: ScheduleOptions): string {
  const { line } = p;
  const total = p.planned + p.carried;
  const amount = spokenMoney(total, { planned: true });
  const inMonth = `${amount} en ${monthWords(p.month, opts.currentMonth)}`;
  if (p.carried > 0) {
    const from = monthName(parseMonthKey(addMonths(p.month, -1))[1], "long");
    const carried = spokenMoney(p.carried).replace(/ euros?$/, "");
    return `${line.name}, ${inMonth}, dont ${carried} reportés ${de(from)}.`;
  }
  if (line.frequency === "weekly") {
    return `${line.name}, ${amount}, ${spokenMoney(line.amount)} par semaine.`;
  }
  if (p.override !== null) {
    return `${line.name}, ${inMonth}, ${spokenMoney(line.amount)} d’habitude.`;
  }
  // Mid-sentence: the frequency loses its capital (no proper noun in it).
  const schedule = scheduleSegments(line, opts)
    .map((s) =>
      s.kind === "frequency"
        ? s.text.charAt(0).toLowerCase() + s.text.slice(1)
        : s.text,
    )
    .join(", ");
  return `${line.name}, ${amount}, ${schedule}.`;
}

/** _Décembre_; _Janvier 2027_ another year. */
export function monthTitle(month: MonthKey, currentMonth: MonthKey): string {
  return capitalize(monthWords(month, currentMonth));
}

/** _5 déc. → 4 janv._, or null for a month that is the calendar month. */
export function monthDates(
  month: MonthKey,
  rules: MonthStartRule[],
): string | null {
  const range = budgetMonthRange(month, rules);
  const [, , startDay] = parseIsoDate(range.start);
  const [y, m] = parseMonthKey(month);
  const calendar = startDay === 1 && range.days === lastDayOfMonth(y, m);
  return calendar ? null : formatRange(range);
}

/** _Décembre, du 5 décembre au 4 janvier, en cours._ */
export function monthLabel(
  month: MonthKey,
  currentMonth: MonthKey,
  rules: MonthStartRule[],
): string {
  const parts = [monthTitle(month, currentMonth)];
  if (monthDates(month, rules) !== null)
    parts.push(spokenRange(budgetMonthRange(month, rules)));
  if (month === currentMonth) parts.push(PLAN_COPY.current);
  return `${parts.join(", ")}.`;
}

/** _Plan de décembre_: the summary figures' region. */
export function summaryRegionLabel(
  month: MonthKey,
  currentMonth: MonthKey,
): string {
  return planOf(monthWords(month, currentMonth));
}

/** _Le plan dépasse les revenus de 120 €._ under a negative margin, else null. */
export function negativeMargin(margin: Cents): string | null {
  return margin < 0 ? overIncome(-margin) : null;
}
