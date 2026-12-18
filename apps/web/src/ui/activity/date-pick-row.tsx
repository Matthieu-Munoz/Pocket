"use client";

import {
  addDays,
  capitalize,
  type IsoDate,
  monthName,
  parseIsoDate,
} from "@pocket/shared";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

/** _Aujourd’hui_, _Hier_, _8 déc._: a day as the row's value (Android's words). */
export function shortDay(date: IsoDate, today: IsoDate): string {
  if (date === today) return "Aujourd’hui";
  if (date === addDays(today, -1)) return "Hier";
  const [year, month, day] = parseIsoDate(date);
  const base = `${day} ${monthName(month, "short")}`;
  return year === parseIsoDate(today)[0] ? base : `${base} ${year}`;
}

/**
 * The expense's date as a row of the list: its name in pencil, the day in
 * the app's words, the chevron. Pressing it opens the browser's date picker
 * (`showPicker()`); the native field itself is drawn transparent over the
 * row, so it never shows (D16.8). `className` is the editor's row layout.
 */
export function DatePickRow({
  value,
  max,
  today,
  onChange,
  className,
}: {
  value: IsoDate;
  max: IsoDate;
  today: IsoDate;
  onChange: (day: IsoDate) => void;
  className?: string;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the date input is inside
    <label className={cx("obj-pick text-body-large", className)}>
      <span>Date</span>
      <span aria-hidden className="col-start-2 row-start-1 font-medium">
        {shortDay(value, today)}
      </span>
      <Icon name="expand_more" size={20} className="obj-pick-icon" />
      <input
        type="date"
        max={max}
        value={value}
        aria-label={`Date, ${capitalize(shortDay(value, today))}`}
        className="absolute! inset-0 h-full! w-full! cursor-pointer opacity-0"
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            // No showPicker (or no user activation): the native field answers.
          }
        }}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value as IsoDate);
        }}
      />
    </label>
  );
}
