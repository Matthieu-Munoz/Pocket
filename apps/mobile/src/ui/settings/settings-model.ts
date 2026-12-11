// _Réglages_' pure parts (settings.md § Android layout, § Start day,
// § Default account; 09-content § Settings): the rows' values, the start-day
// sheet's live sentence and its dialog, the account select's choices and the
// footer's lines.
import {
  type AccountWithBalance,
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  capitalize,
  changeStartDay,
  type DateRange,
  formatRange,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthName,
  POCKET_TIME_ZONE,
  parseIsoDate,
  parseMonthKey,
  spokenRange,
} from "@pocket/shared";
import { SETTINGS_COPY as C } from "./copy";

/** _1er_ for the first, the number otherwise (R23). */
function dayWord(day: number): string {
  return day === 1 ? "1er" : String(day);
}

/** The rule set last: the day the owner chose, maybe not in force yet. */
function latestRule(rules: readonly MonthStartRule[]): MonthStartRule | null {
  let found: MonthStartRule | null = null;
  for (const r of rules) if (!found || r.fromMonth > found.fromMonth) found = r;
  return found;
}

function monthWord(month: MonthKey): string {
  return capitalize(monthName(parseMonthKey(month)[1], "long"));
}

/**
 * The month the chosen day is read on: the current budget month, or the
 * first month a pending change sets.
 */
function shownMonth(rules: MonthStartRule[], today: IsoDate): MonthKey {
  const current = budgetMonthOf(today, rules);
  const latest = latestRule(rules);
  return latest && latest.fromMonth > current ? latest.fromMonth : current;
}

/**
 * _Début du mois_'s value: _Le 5 (5 déc. → 4 janv.)_, the current budget
 * month's range. A change made this month (in force from the month after
 * next) shows from the first month it sets: what was chosen, and when.
 */
export function startDayRow(
  rules: MonthStartRule[],
  today: IsoDate,
): { day: number; value: string; spoken: string } {
  const day = latestRule(rules)?.startDay ?? 1;
  const range = budgetMonthRange(shownMonth(rules, today), rules);
  return {
    day,
    value: `Le ${dayWord(day)} (${formatRange(range)})`,
    spoken: `${C.startDay}, le ${dayWord(day)}.`,
  };
}

/** _du 5 au 31 janvier_ within one month, else _du 5 janvier au 26 février_. */
function shortSpokenRange(range: DateRange): string {
  const [ys, ms, ds] = parseIsoDate(range.start);
  const [ye, me] = parseIsoDate(range.end);
  if (ys !== ye || ms !== me) return spokenRange(range);
  const end = spokenRange(range).replace(/^du .+? au /, "");
  return `du ${dayWord(ds)} au ${end}`;
}

/**
 * The start-day sheet's live sentence and the dialog's body for a picked
 * day. The current month keeps its dates; the next one is the transition
 * month (engine `changeStartDay`): _Janvier ira du 5 janvier au 31 janvier._
 * and _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque
 * mois commencera le 1er._ `changes` is false when the day is the one
 * already chosen: nothing to save, and the sentence reads the month the
 * row shows (_Décembre ira du 5 décembre au 4 janvier._, settings.md
 * § Start day).
 */
export function startDayPreview(
  rules: MonthStartRule[],
  today: IsoDate,
  day: number,
): { changes: boolean; sentence: string; dialogBody: string } {
  const current = budgetMonthOf(today, rules);
  const next = changeStartDay(rules, today, day);
  const transition = addMonths(current, 1);
  const range = budgetMonthRange(transition, next);
  const changes = latestRule(rules)?.startDay !== day;
  const shown = shownMonth(rules, today);
  const sentence = changes
    ? `${monthWord(transition)} ira ${spokenRange(range)}.`
    : `${monthWord(shown)} ira ${spokenRange(budgetMonthRange(shown, rules))}.`;
  return {
    changes,
    sentence,
    dialogBody: `${monthWord(current)} garde ses dates. ${monthWord(transition)} ira ${shortSpokenRange(range)}, puis chaque mois commencera le ${dayWord(day)}.`,
  };
}

export type StartDayChoice = "1" | "5" | "other";

/** A stored day on the sheet's choices: _Le 1er du mois_, _Le 5_, or _Un autre jour_ with its day (27 until one is picked, as in setup). */
export function startDayChoice(day: number): {
  choice: StartDayChoice;
  other: number;
} {
  if (day === 1) return { choice: "1", other: 27 };
  if (day === 5) return { choice: "5", other: 27 };
  return { choice: "other", other: day };
}

/** The account select: active accounts that pay (archived ones and loans left out). */
export function defaultAccountChoices(
  accounts: readonly AccountWithBalance[],
): { value: Id; label: string }[] {
  return accounts
    .filter((a) => a.archivedAt === null && a.kind !== "loan")
    .map((a) => ({ value: a.id, label: a.name }));
}

/** _Compte par défaut_'s value: the account's name (empty without one). */
export function defaultAccountName(
  accounts: readonly AccountWithBalance[],
  id: Id | null,
): string {
  if (id === null) return "";
  return accounts.find((a) => a.id === id)?.name ?? "";
}

/** _Serveur : pocket.exemple.fr_, the configured server's host. */
export function serverText(apiUrl: string): string {
  let host: string;
  try {
    host = new URL(apiUrl).host;
  } catch {
    host = apiUrl;
  }
  return `${C.serverPrefix}${host}`;
}

/** _Synchronisé à 14:32_, the last bootstrap's server time in Paris. */
export function syncedAtText(serverTime: string): string {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(serverTime));
  return `${C.syncedPrefix}${time}`;
}
