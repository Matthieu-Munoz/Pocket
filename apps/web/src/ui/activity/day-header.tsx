import { cx } from "@/ui/system/cx";
import { type DayGroup, dayTotalText } from "./days";

/**
 * A day header (pocket-components § Day header): the label in `titleSmall`,
 * the money that left that day in `amount.small` ink, then the income
 * (_780,00 € · 2 580,00 € entrés_), which moves to a second line, end-aligned, only
 * when it doesn't fit. Sticky under the top app bar; an h3 that reads
 * _Samedi 5 décembre, 780 euros dépensés, 2580 euros entrés._
 */
export function DayHeader({
  day,
  id,
  className,
}: {
  day: DayGroup;
  id?: string;
  className?: string;
}) {
  const { spent, income } = dayTotalText(day);
  return (
    <h3
      id={id}
      className={cx(
        "sticky top-top-app-bar-small z-10 mt-6 mb-1 flex min-h-day-header flex-wrap items-center justify-end gap-x-3 bg-surface ps-4 pe-12 medium:top-0",
        className,
      )}
    >
      <span aria-hidden className="me-auto text-title-small text-on-surface">
        {day.label}
      </span>
      {spent || income ? (
        <span
          aria-hidden
          className="flex flex-wrap items-center justify-end gap-x-1 text-amount-small text-ink num-ink"
        >
          {spent ? <span>{income ? `${spent} ·` : spent}</span> : null}
          {income ? <span>{income}</span> : null}
        </span>
      ) : null}
      <span className="sr-only">{day.spoken}</span>
    </h3>
  );
}

/**
 * A month header in search results (pocket-components § Day header):
 * `titleMedium`, 48px, one level above the days (h2).
 */
export function MonthHeader({ title, id }: { title: string; id?: string }) {
  return (
    <h2
      id={id}
      className="sticky top-top-app-bar-small z-10 mt-4 flex h-touch-target items-center bg-surface px-4 text-title-medium text-on-surface medium:top-0"
    >
      {title}
    </h2>
  );
}
