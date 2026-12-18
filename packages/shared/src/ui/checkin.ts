// The weekly check-in's words, once for web and Android (Phase 6, lane
// engine-checkin). Every string comes from docs/design/09-content.md
// (§ Weekly check-in, § Screen copy) and weekly-check-in.md § Accessibility,
// in French typography. Pure: no clock, no React. The figures come from the
// engine's `weekReview`; which week and Home's banner from `checkInWeek` and
// `checkInBanner` (engine/checkin.ts); the banner's own words from `bannerFor`.
//
// Rules the book leaves implicit, settled here:
// - Amounts in sentences drop `,00` (_33 € par jour_), as Home's do; the
//   week's total itself is a Money figure the apps draw (_189,00 €_).
// - A day in running text is _lundi 7_, _1er_ for the first; the month follows
//   the last day of a range, and the first too when the range spans two.
import type { WeekReview } from "../api/checkin";
import {
  type Cents,
  type IsoDate,
  isoWeekday,
  type MonthKey,
  POCKET_TIME_ZONE,
  parseIsoDate,
  parseMonthKey,
  todayIn,
} from "../domain/primitives";
import type { DateRange } from "../engine/calendar";
import {
  capitalize,
  formatDayMonth,
  monthName,
  weekDayName,
} from "../format/dates";
import { formatMoney, NBSP, spokenMoney } from "../format/money";
import { dayOrdinal } from "../format/words";
import { accountPhrase } from "./accounts";

/** The check-in's fixed strings (09-content § Weekly check-in, § Screen copy). */
export const CHECKIN_COPY = {
  /** Title (top app bar, h1), notification and banner headline. */
  title: "Le point de la semaine",
  /** _Point de la semaine_: the Réglages row and the screen's short name. */
  shortTitle: "Point de la semaine",
  /** The banner's action, Activité's menu item and the web page header button. */
  open: "Faire le point",
  /** The four section titles (h2); the balance one is `checkInBalanceTitle`. */
  sections: {
    week: "Cette semaine",
    unplanned: "Hors plan à ranger",
    nextWeek: "La semaine prochaine",
  },
  unplannedHint: "Donne-leur une ligne si tu veux.",
  nothingSpent: "Rien dépensé cette semaine.",
  nothingToTidy: "Rien à ranger cette semaine.",
  nothingDue: "Rien de prévu la semaine prochaine.",
  /** The last chip, opening the line picker. */
  other: "Autre…",
  tidyIn: "Ranger dans",
  undo: "Annuler",
  balanceInPocket: "Solde dans Pocket",
  /** The balance field's label. */
  bankBalance: "Solde affiché par ta banque",
  correct: "Corriger",
  sameBalance: "C’est le bon",
  /** The balance section once checked. */
  balanceChecked: "Solde vérifié",
  /** The balance step offline on Android. */
  onlineOnly: "Disponible en ligne",
  finish: "Terminer",
  /** _Terminer_ once the week is done. */
  close: "Fermer",
} as const;

/** _7 décembre_, _1er février_. */
function dayMonth(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${dayNumber(day)} ${monthName(month, "long")}`;
}

function dayNumber(day: number): string {
  return dayOrdinal(day);
}

/** _lundi 7_, _lundi 1er_. */
function weekDayAndNumber(date: IsoDate): string {
  const [, , day] = parseIsoDate(date);
  return `${weekDayName(isoWeekday(date))} ${dayNumber(day)}`;
}

function monthOnly(month: MonthKey): string {
  const [, m] = parseMonthKey(month);
  return monthName(m, "long");
}

function sameCalendarMonth(a: IsoDate, b: IsoDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/** _du lundi 7 au dimanche 13 décembre_; _du lundi 28 décembre au dimanche 3 janvier_. */
function weekDays(week: DateRange): string {
  const [, endMonth] = parseIsoDate(week.end);
  const from = sameCalendarMonth(week.start, week.end)
    ? weekDayAndNumber(week.start)
    : `${weekDayAndNumber(week.start)} ${monthName(parseIsoDate(week.start)[1], "long")}`;
  return `du ${from} au ${weekDayAndNumber(week.end)} ${monthName(endMonth, "long")}`;
}

/** _Semaine du 7 déc._: the title's second line. */
export function checkInWeekTitle(week: DateRange): string {
  return `Semaine du ${formatDayMonth(week.start)}`;
}

/** _dépensés du lundi 7 au dimanche 13 décembre_: under the week's total. */
export function checkInRangeText(week: DateRange): string {
  return `dépensés ${weekDays(week)}`;
}

/** _Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre._ */
export function checkInTotalSpoken(spent: Cents, week: DateRange): string {
  return `Cette semaine, ${spokenMoney(spent)} dépensés, ${weekDays(week)}.`;
}

/** _Reste à dépenser en décembre_: the month in one line, its label. */
export function checkInMonthTitle(month: MonthKey): string {
  return `Reste à dépenser en ${monthOnly(month)}`;
}

/** _Il manque 52,15 € en décembre_: that line when `monthReminder.forecast` is below zero, alone. */
export function checkInShortText(forecast: Cents, month: MonthKey): string {
  return `Il manque ${formatMoney(Math.abs(forecast))} en ${monthOnly(month)}`;
}

/** _21,75 € par jour jusqu’au 4 janvier_ (`monthReminder.perDay`, `monthEnd`). */
export function checkInPerDayText(perDay: Cents, monthEnd: IsoDate): string {
  return `${formatMoney(perDay)} par jour jusqu’au ${dayMonth(monthEnd)}`;
}

/**
 * A week straddling two budget months (`WeekReview.straddle`): each part in
 * its budget month, joined by a comma. _Du 1er au 4 janvier en décembre, du 5
 * au 7 en janvier._, _Le 4 janvier en décembre, du 5 au 10 en janvier._ Null
 * for a week in one month.
 */
export function checkInStraddleText(
  straddle: WeekReview["straddle"],
): string | null {
  if (!straddle || straddle.length < 2) return null;
  let previousEnd: IsoDate | null = null;
  const parts = straddle.map((part) => {
    const [, endMonth, endDay] = parseIsoDate(part.end);
    const [, startMonth, startDay] = parseIsoDate(part.start);
    // The calendar month after the last day, unless the part before ended in it.
    const showMonth =
      previousEnd === null || !sameCalendarMonth(previousEnd, part.end);
    const tail = showMonth ? ` ${monthName(endMonth, "long")}` : "";
    previousEnd = part.end;
    const where = ` en ${monthOnly(part.month)}`;
    if (part.start === part.end) {
      return `le ${dayNumber(endDay)}${tail}${where}`;
    }
    const from = sameCalendarMonth(part.start, part.end)
      ? dayNumber(startDay)
      : `${dayNumber(startDay)} ${monthName(startMonth, "long")}`;
    return `du ${from} au ${dayNumber(endDay)}${tail}${where}`;
  });
  return `${capitalize(parts.join(", "))}.`;
}

/** _Depuis tes premiers pas, mercredi 9._ (`WeekReview.firstWeek`); null otherwise. */
export function checkInFirstWeekText(firstWeek: IsoDate | null): string | null {
  if (firstWeek === null) return null;
  return `Depuis tes premiers pas, ${weekDayAndNumber(firstWeek)}.`;
}

/** _19:05_ in Paris. */
function parisTime(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("hour")}:${get("minute")}`;
}

/** _Fait dimanche à 19:05_ under the title (`WeekReview.doneAt`, Paris time); null when not done. */
export function checkInDoneText(doneAt: string | null): string | null {
  if (doneAt === null) return null;
  const at = new Date(doneAt);
  const day = todayIn(POCKET_TIME_ZONE, at);
  return `Fait ${weekDayName(isoWeekday(day))} à ${parisTime(at)}`;
}

/** A chip tapped: _Rangée dans Courses_ inline (with _Annuler_), announced politely with its period. */
export function checkInAssigned(lineName: string): {
  text: string;
  announcement: string;
} {
  const text = `Rangée dans ${lineName}`;
  return { text, announcement: `${text}.` };
}

/** _Novembre modifié après clôture : −12 € reportés sur décembre._ (one of `WeekReview.lateChanges`). */
export function checkInLateChangeText(
  change: WeekReview["lateChanges"][number],
): string {
  return `${capitalize(monthOnly(change.fromMonth))} modifié après clôture${NBSP}: ${formatMoney(change.amount)} reportés sur ${monthOnly(change.intoMonth)}.`;
}

/** _Solde du compte courant_: the balance step's title, from the account's name. */
export function checkInBalanceTitle(accountName: string): string {
  return `Solde ${accountPhrase(accountName).from}`;
}

/** A month that ended during the week: _Décembre est terminé._ with _Clôturer décembre_. */
export function checkInMonthEnded(month: MonthKey): {
  text: string;
  action: string;
} {
  const name = monthOnly(month);
  return {
    text: `${capitalize(name)} est terminé.`,
    action: `Clôturer ${name}`,
  };
}

/**
 * A hors plan row's meta: _Mercredi 9 décembre_, plus _, Espèces_ when the
 * expense isn't on the default account (pass that account's name, else null).
 */
export function checkInUnplannedMeta(
  date: IsoDate,
  otherAccountName: string | null,
): string {
  const day = capitalize(`${weekDayName(isoWeekday(date))} ${dayMonth(date)}`);
  return otherAccountName === null ? day : `${day}, ${otherAccountName}`;
}

/** The chips, spoken: _Ranger dans : Courses, Animaux, Autre._ */
export function checkInChipsSpoken(lineNames: string[]): string {
  return `${CHECKIN_COPY.tidyIn}${NBSP}: ${[...lineNames, "Autre"].join(", ")}.`;
}

/**
 * A hors plan row, spoken: _Pharmacie, 7 euros 40, mercredi 9 décembre, hors
 * plan. Ranger dans : Courses, Animaux, Autre._ `name` is the row's title
 * (`rowName`), `chips` the suggested lines' names.
 */
export function checkInUnplannedSpoken(row: {
  name: string;
  amount: Cents;
  date: IsoDate;
  chips: string[];
}): string {
  const day = `${weekDayName(isoWeekday(row.date))} ${dayMonth(row.date)}`;
  return `${row.name}, ${spokenMoney(row.amount)}, ${day}, hors plan. ${checkInChipsSpoken(row.chips)}`;
}
