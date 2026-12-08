// The schedule summary: one line of French restating a line's schedule
// (pocket-components § Schedule summary), and the editor's live sentence
// with the amount (plan.md § Fields by kind). Pure: no React, no clock.
import {
  budgetMonthRange,
  type Cents,
  type Frequency,
  formatMoney,
  type Line,
  type LineKind,
  type MonthKey,
  type MonthStartRule,
  monthName,
  parseMonthKey,
  spokenMoney,
} from "@pocket/shared";

/** The schedule fields the sentence reads (a saved line or the editor's draft). */
export type ScheduleLine = Pick<
  Line,
  | "kind"
  | "amount"
  | "frequency"
  | "anchorMonth"
  | "dueDay"
  | "startMonth"
  | "endMonth"
  | "automatic"
  | "paidFromPotId"
  | "instalmentCount"
>;

/** 09-content § Glossary, _Fréquence_ options. */
export const FREQUENCY_LABELS: Record<Frequency, string> = {
  monthly: "Tous les mois",
  weekly: "Chaque semaine",
  every2: "Tous les 2 mois",
  every3: "Tous les 3 mois",
  every6: "Tous les 6 mois",
  yearly: "Tous les ans",
  once: "Une seule fois",
};

const EVERY: Partial<Record<Frequency, number>> = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

/** The verb before a due day, by kind (_prélevé le 5_, _reçu le 5_, _versé le 28_). */
const DAY_VERB: Partial<Record<LineKind, string>> = {
  bill: "prélevé",
  income: "reçu",
  savings: "versé",
};

const VOWEL = /^[aeiouyàâéèêëîïôûù]/i;

/** _de mars_, _d’avril_. */
function de(word: string): string {
  return VOWEL.test(word) ? `d’${word}` : `de ${word}`;
}

/** French list: _janvier, avril, juillet et octobre_. */
function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

/** _mars_ in the current year, _mars 2028_ otherwise. */
function monthLabel(
  month: MonthKey,
  current: MonthKey,
  withYear = false,
): string {
  const [year, m] = parseMonthKey(month);
  const [currentYear] = parseMonthKey(current);
  const name = monthName(m, "long");
  return withYear || year !== currentYear ? `${name} ${year}` : name;
}

/** _le 5_, _le 1er_. */
export function dayLabel(day: number): string {
  return day === 1 ? "le 1er" : `le ${day}`;
}

/** Segment 2: which months (yearly, once, every N months). */
function monthsSegment(line: ScheduleLine, current: MonthKey): string | null {
  const anchor = line.anchorMonth ?? line.startMonth;
  if (line.frequency === "once") {
    return line.anchorMonth
      ? `en ${monthLabel(line.anchorMonth, current)}`
      : null;
  }
  const every = EVERY[line.frequency];
  if (!every) return null;
  const [, first] = parseMonthKey(anchor);
  const months: number[] = [];
  for (let m = first; months.length < 12 / every; m += every) {
    months.push(((m - 1) % 12) + 1);
  }
  months.sort((a, b) => a - b);
  return `en ${joinAnd(months.map((m) => monthName(m, "long")))}`;
}

/** Segment 3: the day, dated lines only. */
function daySegment(line: ScheduleLine): string | null {
  const verb = DAY_VERB[line.kind];
  if (!verb || line.dueDay === null) return null;
  return `${verb} ${dayLabel(line.dueDay)}`;
}

/** Segment 4: the mode, dated lines only. */
function modeSegment(line: ScheduleLine): string | null {
  if (!DAY_VERB[line.kind]) return null;
  return line.automatic ? "automatique" : "à valider";
}

/**
 * Segment 5: the bounds. The start is named when it lies ahead (or always,
 * in the editor), the end when there is one; an instalment purchase names
 * both (_de novembre 2026 à février 2027_).
 */
function boundsSegment(
  line: ScheduleLine,
  current: MonthKey,
  alwaysStart: boolean,
): string | null {
  if (line.frequency === "once") return null;
  const showStart =
    alwaysStart ||
    line.startMonth > current ||
    (line.instalmentCount !== null && line.endMonth !== null);
  if (showStart && line.endMonth) {
    const [startYear] = parseMonthKey(line.startMonth);
    const [endYear] = parseMonthKey(line.endMonth);
    const [currentYear] = parseMonthKey(current);
    const withYear = startYear !== currentYear || endYear !== currentYear;
    return `${de(monthLabel(line.startMonth, current, withYear))} à ${monthLabel(line.endMonth, current, withYear)}`;
  }
  if (showStart) return `à partir ${de(monthLabel(line.startMonth, current))}`;
  if (line.endMonth)
    return `jusqu’à ${monthLabel(line.endMonth, current, true)}`;
  return null;
}

function segments(
  line: ScheduleLine,
  current: MonthKey,
  alwaysStart: boolean,
): string[] {
  return [
    monthsSegment(line, current),
    daySegment(line),
    modeSegment(line),
    boundsSegment(line, current, alwaysStart),
  ].filter((s): s is string => s !== null);
}

/** _Tous les mois, prélevé le 5, automatique_: the row's sentence. */
export function scheduleSummary(line: ScheduleLine, current: MonthKey): string {
  return [
    FREQUENCY_LABELS[line.frequency],
    ...segments(line, current, false),
  ].join(", ");
}

/**
 * The editor's live sentence: _780 € tous les mois, prélevé le 5,
 * automatique, à partir de janvier_; weekly lines convert to the month shown
 * in Plan (_35 € chaque semaine, soit 155 € en décembre_).
 */
export function editorSummary(
  line: ScheduleLine,
  opts: { month: MonthKey; current: MonthKey; rules: MonthStartRule[] },
): string {
  const amount = formatMoney(line.amount);
  const frequency = FREQUENCY_LABELS[line.frequency].toLowerCase();
  if (line.frequency === "weekly") {
    const { days } = budgetMonthRange(opts.month, opts.rules);
    const monthly = Math.round((line.amount * days) / 7);
    return `${amount} ${frequency}, soit ${formatMoney(monthly)} en ${monthLabel(opts.month, opts.current)}`;
  }
  if (line.kind === "bill" && line.paidFromPotId !== null) {
    const months = monthsSegment(line, opts.current);
    return `${amount} ${frequency}${months ? ` ${months}` : ""}, payé par la provision`;
  }
  return [`${amount} ${frequency}`, ...segments(line, opts.current, true)].join(
    ", ",
  );
}

/** _35 € par semaine_: a weekly line's meta in Plan. */
export function weeklyMeta(line: Pick<Line, "amount">): string {
  return `${formatMoney(line.amount)} par semaine`;
}

/** _780 € d’habitude_: a month with an override. */
export function usualMeta(line: Pick<Line, "amount">): string {
  return `${formatMoney(line.amount)} d’habitude`;
}

/**
 * The row's spoken label (plan.md § Accessibility): _Loyer, 780 euros
 * prévus, tous les mois, prélevé le 5, automatique._ With an override:
 * _Loyer, 0 euro prévu en janvier, 780 euros d’habitude._
 */
export function spokenLineLabel({
  line,
  amount,
  override,
  month,
  current,
}: {
  line: ScheduleLine & Pick<Line, "name">;
  amount: Cents;
  override: Cents | null;
  month: MonthKey;
  current: MonthKey;
}): string {
  const planned = spokenMoney(amount, { planned: true });
  if (override !== null && line.frequency !== "weekly") {
    return `${line.name}, ${planned} en ${monthLabel(month, current)}, ${spokenMoney(line.amount)} d’habitude.`;
  }
  const summary = scheduleSummary(line, current);
  return `${line.name}, ${planned}, ${summary.charAt(0).toLowerCase()}${summary.slice(1)}.`;
}
