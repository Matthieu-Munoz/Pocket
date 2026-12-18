// What the month switcher shows and says (pocket-components § Month
// switcher), once for both apps: the title, the dates when the budget month
// isn't the calendar month, the spoken label of the title button, and the
// note under it (a future month; a closed month changed after closing).
import {
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import {
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import {
  capitalize,
  formatDayMonth,
  formatRange,
  spokenRange,
} from "../format/dates";
import { formatMoney, NBSP, spokenMoney } from "../format/money";
import { plural } from "../format/words";
import type { Cents } from "../money";
import { monthWords } from "./schedule";

export type MonthSwitcherText = {
  /** _Décembre_; _Janvier 2027_ outside the current year. */
  title: string;
  /** _5 déc. → 4 janv._, or null when the budget month is the calendar month. */
  range: string | null;
  /** The title button's label: _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._ */
  spoken: string;
  isCurrent: boolean;
  isFuture: boolean;
  /**
   * The line under the switcher: _Mois à venir : seulement le plan._ for a
   * future month, _Modifié après clôture : −12 €_ for a closed month changed
   * since; otherwise null.
   */
  note: string | null;
};

export type MonthSwitcherOptions = {
  /** The month is closed (filled dot, _clôturé_). */
  closed?: boolean;
  /** Net change to a closed month since its close (`lateChange`), when not 0. */
  lateChange?: Cents | null;
  /** The title opens the month list (default); false for the static variant in the month close flow. */
  menu?: boolean;
  /**
   * The range line's sync segment (`rangeSyncText`), spoken after the state:
   * _…, en cours, hors ligne. Choisir un mois._ (bars spec § Sync status in
   * the range line).
   */
  status?: string | null;
};

/** Pocket copy (pocket-components § Month switcher; 09-content § Component copy). */
const COPY = {
  current: "en cours",
  closed: "clôturé",
  upcoming: "à venir",
  choose: "Choisir un mois.",
  future: `Mois à venir${NBSP}: seulement le plan.`,
  lateChange: `Modifié après clôture${NBSP}:`,
  lateChangeSpoken: `modifié après clôture${NBSP}:`,
} as const;

/**
 * `month` as the switcher shows it, `today` (Europe/Paris civil date) placing
 * the current budget month through `rules`.
 */
export function monthSwitcherText(
  month: MonthKey,
  today: IsoDate,
  rules: MonthStartRule[],
  opts: MonthSwitcherOptions = {},
): MonthSwitcherText {
  const {
    closed = false,
    lateChange = null,
    menu = true,
    status = null,
  } = opts;
  const current = budgetMonthOf(today, rules);
  const title = capitalize(monthWords(month, current));
  const budget = budgetMonthRange(month, rules);
  const [, , startDay] = parseIsoDate(budget.start);
  const [year, m] = parseMonthKey(month);
  const calendar = startDay === 1 && budget.days === lastDayOfMonth(year, m);
  const range = calendar ? null : formatRange(budget);
  const isCurrent = month === current;
  const isFuture = month > current;
  const changed = closed && lateChange !== null && lateChange !== 0;

  const parts = [title];
  if (range !== null) parts.push(spokenRange(budget));
  if (closed) parts.push(COPY.closed);
  else if (isCurrent) parts.push(COPY.current);
  else if (isFuture) parts.push(COPY.upcoming);
  if (changed)
    parts.push(
      `${COPY.lateChangeSpoken} ${spokenMoney(lateChange, { sign: "ledger" })}`,
    );
  if (status) parts.push(status);
  const spoken = `${parts.join(", ")}.${menu ? ` ${COPY.choose}` : ""}`;

  const note = isFuture
    ? COPY.future
    : changed
      ? `${COPY.lateChange} ${formatMoney(lateChange, { sign: "ledger" })}`
      : null;

  return { title, range, spoken, isCurrent, isFuture, note };
}

/**
 * _Revenir à décembre_: the back-to-now accessory above the dock, and the
 * web's text button at medium and up (bars spec § Back-to-now accessory).
 */
export function backToNowLabel(
  today: IsoDate,
  rules: MonthStartRule[],
): string {
  const current = budgetMonthOf(today, rules);
  return `Revenir à ${monthWords(current, current)}`;
}

/** _Soldes au 10 déc._: Comptes' subtitle (bars spec § Header, Comptes). */
export function balancesAsOf(today: IsoDate): string {
  return `Soldes au ${formatDayMonth(today)}`;
}

/** The sync state as the range line shows it (bars spec § Sync status in the range line). */
export type RangeSyncState =
  | { state: "offline"; queued: number }
  | { state: "sending" }
  | { state: "failed"; failed: number };

/**
 * The words after the range's ` · `: _hors ligne_, _hors ligne · 2 en
 * attente_, _envoi…_, _3 pas envoyées_. The same words are spoken in the
 * heading's label.
 */
export function rangeSyncText(s: RangeSyncState): string {
  switch (s.state) {
    case "offline":
      return s.queued > 0
        ? `hors ligne · ${s.queued} pas encore ${plural(s.queued, "envoyée")}`
        : "hors ligne";
    case "sending":
      return "envoi…";
    case "failed":
      return `${s.failed} ${plural(s.failed, "pas envoyée", "pas envoyées")}`;
  }
}
