// The date field's conversions: Compose's date picker works in UTC midnight
// milliseconds, Pocket in civil dates (`IsoDate`).
import { type IsoDate, monthName, parseIsoDate } from "@pocket/shared";

/** The picker's selection (UTC midnight) as a civil date. */
export function isoFromPicker(date: Date): IsoDate {
  return date.toISOString().slice(0, 10) as IsoDate;
}

/** A civil date as the picker's UTC-midnight bound. */
export function pickerBound(iso: IsoDate): Date {
  const [y, m, d] = parseIsoDate(iso);
  return new Date(Date.UTC(y, m - 1, d));
}

/** _10 décembre_, or _1er décembre 2026_ outside the current year (03-typography § Dates). */
export function dateFieldText(iso: IsoDate, currentYear: number): string {
  const [y, m, d] = parseIsoDate(iso);
  const day = `${d === 1 ? "1er" : d} ${monthName(m, "long")}`;
  return y === currentYear ? day : `${day} ${y}`;
}
