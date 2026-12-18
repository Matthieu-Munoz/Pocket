// French month and date formats (docs/design/03-typography.md § Dates and
// time). Lowercase, as in running text: a caller capitalises at the start of
// a title or label (_Juillet 2026_) and drops the year when it is the current
// one. Built from tables, not Intl, so every runtime prints the same.
import {
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import type { DateRange } from "../engine/calendar";
import { dayOrdinal } from "./words";

const MONTHS_LONG = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

const MONTHS_SHORT = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
] as const;

const WEEK_DAYS = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
] as const;

/** `lundi` … `dimanche` for an ISO weekday 1 (Monday) … 7 (Sunday). */
export function weekDayName(weekDay: number): string {
  const name = WEEK_DAYS[weekDay - 1];
  if (!name) throw new RangeError(`No week day ${weekDay}`);
  return name;
}

/** `janvier` … `décembre` for a calendar month number 1–12. */
export function monthName(month: number, style: "long" | "short"): string {
  const names = style === "long" ? MONTHS_LONG : MONTHS_SHORT;
  const name = names[month - 1];
  if (!name) throw new RangeError(`No month ${month}`);
  return name;
}

/** _décembre 2026_ (long) or _déc. 2026_ (short). */
export function formatMonth(m: MonthKey, style: "long" | "short"): string {
  const [year, month] = parseMonthKey(m);
  return `${monthName(month, style)} ${year}`;
}

/** _5 déc._, _1er déc._: compact date in a row (R23: day 1 is _1er_). */
export function formatDayMonth(d: IsoDate): string {
  const [, month, day] = parseIsoDate(d);
  return `${dayOrdinal(day)} ${monthName(month, "short")}`;
}

/** _5 déc. → 4 janv._: a budget month range. */
export function formatRange(r: DateRange): string {
  return `${formatDayMonth(r.start)} → ${formatDayMonth(r.end)}`;
}

function spokenDay(d: IsoDate): string {
  const [, month, day] = parseIsoDate(d);
  return `${dayOrdinal(day)} ${monthName(month, "long")}`;
}

/** _du 5 décembre au 4 janvier_: a range as a screen reader says it. */
export function spokenRange(r: DateRange): string {
  return `du ${spokenDay(r.start)} au ${spokenDay(r.end)}`;
}

/** First letter upper case: _décembre 2026_ → _Décembre 2026_ (titles and labels). */
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("fr-FR") + text.slice(1);
}
