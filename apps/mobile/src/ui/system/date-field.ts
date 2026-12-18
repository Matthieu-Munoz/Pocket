// The date field's conversions: Compose's date picker works in UTC midnight
// milliseconds, Pocket in civil dates (`IsoDate`).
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

/** A civil date as the picker's UTC-midnight bound. */
export function pickerBound(iso: IsoDate): Date {
  const [y, m, d] = parseIsoDate(iso);
  return new Date(Date.UTC(y, m - 1, d));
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
