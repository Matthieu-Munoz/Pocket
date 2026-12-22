// Compose selections use UTC midnight. Expo UI reads selectableDates in
// the device time zone before converting those bounds to Compose days.
import {
  dayOrdinal,
  type IsoDate,
  monthName,
  parseIsoDate,
} from "@pocket/shared";

/** The picker's selection (UTC midnight) as a civil date. */
export function isoFromPicker(date: Date): IsoDate {
  return date.toISOString().slice(0, 10) as IsoDate;
}

/** Local noon keeps the intended day even across a midnight DST change. */
export function pickerBound(iso: IsoDate): Date {
  const [y, m, d] = parseIsoDate(iso);
  return new Date(y, m - 1, d, 12);
}

/**
 * The field's value: dd/mm/yyyy (_07/12/2026_) on both platforms; the long
 * form shows only in the picker's headline (03-typography § Dates and time).
 */
export function dateFieldText(iso: IsoDate): string {
  const [y, m, d] = parseIsoDate(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(d)}/${two(m)}/${y}`;
}

/** The value for TalkBack: _7 décembre 2026_, _1er janvier 2027_. */
export function dateFieldSpoken(iso: IsoDate): string {
  const [y, m, d] = parseIsoDate(iso);
  return `${dayOrdinal(d)} ${monthName(m, "long")} ${y}`;
}
